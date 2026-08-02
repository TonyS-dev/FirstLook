import { z } from 'zod';
import { getColumnLabel } from './columnLabels';
import type { AnalysisResult, ColumnHypothesis, ColumnLabel, FindingKey, FindingNarrative, LlmResult } from '../types';

/**
 * One structured call, one job: given the already-computed AnalysisResult
 * plus only the columns the heuristic labeler couldn't resolve, get the
 * plain-language narrative layer back. Never crashes; any network/HTTP
 * failure or a response that doesn't match the expected schema both
 * degrade to the same `{ status: 'fallback' }`, since a 200 status is not
 * proof the shape is correct. Implemented per-provider (anthropicProvider.ts,
 * geminiProvider.ts); this file holds only what both share.
 */
export type LlmProvider = {
  getInsights(
    apiKey: string,
    analysisResult: AnalysisResult,
    unresolvedColumns: ColumnLabel[],
    criticalFindingKeys: FindingKey[],
  ): Promise<LlmResult>;
};

const findingNarrativeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('null'), column: z.string(), whyItMatters: z.string(), whatToAsk: z.string() }),
  z.object({ kind: z.literal('exactDuplicate'), whyItMatters: z.string(), whatToAsk: z.string() }),
  z.object({ kind: z.literal('identityDuplicate'), whyItMatters: z.string(), whatToAsk: z.string() }),
  z.object({ kind: z.literal('dateFormat'), column: z.string(), whyItMatters: z.string(), whatToAsk: z.string() }),
  z.object({
    kind: z.literal('categoricalVariant'),
    column: z.string(),
    whyItMatters: z.string(),
    whatToAsk: z.string(),
  }),
]);

export const llmInsightsSchema = z.object({
  verdict: z.string(),
  columnHypotheses: z.array(
    z.object({ column: z.string(), label: z.string(), confident: z.boolean() }),
  ),
  findingNarratives: z.array(findingNarrativeSchema),
  kickoffQuestionGroups: z.array(z.object({ theme: z.string(), questions: z.array(z.string()) })),
  // .nullable(), not .optional(): the key must be present, the value may
  // be null (matches LlmInsights.consultantTakeaway: string | null, and
  // the JSON Schema's type: ["string", "null"] below).
  consultantTakeaway: z.string().nullable(),
});

// Plain JSON Schema, reused as-is by both providers: Anthropic's forced
// tool_choice takes it as a Tool's input_schema, Gemini's Interactions API
// takes it as response_format.schema. Same contract, two wrappers.
// `column` only applies to null/dateFormat/categoricalVariant -- it's not
// in `required` because exactDuplicate/identityDuplicate never carry it.
export const REPORT_INSIGHTS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    columnHypotheses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          column: { type: 'string' },
          label: { type: 'string' },
          confident: { type: 'boolean' },
        },
        required: ['column', 'label', 'confident'],
      },
    },
    findingNarratives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['null', 'exactDuplicate', 'identityDuplicate', 'dateFormat', 'categoricalVariant'],
          },
          column: { type: 'string' },
          whyItMatters: { type: 'string' },
          whatToAsk: { type: 'string' },
        },
        required: ['kind', 'whyItMatters', 'whatToAsk'],
      },
    },
    kickoffQuestionGroups: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          theme: { type: 'string' },
          questions: { type: 'array', items: { type: 'string' } },
        },
        required: ['theme', 'questions'],
      },
    },
    // type: ["string", "null"], not an omittable field: the key must
    // always be present (required below), matching llmInsightsSchema's
    // .nullable() (not .optional()) and LlmInsights.consultantTakeaway's
    // string | null.
    consultantTakeaway: { type: ['string', 'null'] },
  },
  required: ['verdict', 'columnHypotheses', 'findingNarratives', 'kickoffQuestionGroups', 'consultantTakeaway'],
};

/**
 * Enumerates exactly which findings need a narrative. "How many
 * narratives exist" is decided here, in code, never by the LLM. Every
 * null/dateFormat/categoricalVariant column is its own key (each is
 * genuinely a distinct problem worth its own explanation); exactDuplicate
 * and identityDuplicate get at most one key each regardless of how many
 * groups/conflicts exist -- 20 duplicate-row groups is one problem
 * ("exact duplicates exist"), not 20 (proposal.md explicitly rules out a
 * raw table dump dressed as prose). Omitted entirely when that report is
 * empty, so an empty array never demands a narrative for something that
 * isn't a problem.
 */
export function listRequiredFindingKeys(analysisResult: AnalysisResult): FindingKey[] {
  const keys: FindingKey[] = analysisResult.nulls.columns.map((c) => ({ kind: 'null', column: c.column }));

  if (analysisResult.duplicates.exactDuplicates.length > 0) {
    keys.push({ kind: 'exactDuplicate' });
  }
  if (analysisResult.duplicates.identityDuplicates.length > 0) {
    keys.push({ kind: 'identityDuplicate' });
  }

  keys.push(
    ...analysisResult.formats.dateFindings.map((f): FindingKey => ({ kind: 'dateFormat', column: f.column })),
    ...analysisResult.formats.categoricalFindings.map(
      (f): FindingKey => ({ kind: 'categoricalVariant', column: f.column }),
    ),
  );

  return keys;
}

function findingKeySignature(key: FindingKey): string {
  switch (key.kind) {
    case 'null':
    case 'dateFormat':
    case 'categoricalVariant':
      return `${key.kind}:${key.column}`;
    case 'exactDuplicate':
    case 'identityDuplicate':
      return key.kind;
  }
}

/**
 * True only if findingNarratives has EXACTLY one entry per required
 * finding key: nothing missing, nothing duplicated, nothing the LLM
 * invented that analysis.ts never computed. A schema-valid response that
 * merges two findings into one narrative, or skips one, fails this check
 * and should be treated the same as a malformed response (fallback) --
 * passing zod proves the shape is right, not that the content is
 * complete.
 */
export function hasCompleteFindingCoverage(
  analysisResult: AnalysisResult,
  findingNarratives: FindingNarrative[],
): boolean {
  const required = listRequiredFindingKeys(analysisResult).map(findingKeySignature);
  const returnedCounts = new Map<string, number>();
  for (const narrative of findingNarratives) {
    const sig = findingKeySignature(narrative);
    returnedCounts.set(sig, (returnedCounts.get(sig) ?? 0) + 1);
  }

  if (returnedCounts.size !== new Set(required).size) {
    return false;
  }

  return required.every((sig) => returnedCounts.get(sig) === 1);
}

/**
 * True only if columnHypotheses covers EXACTLY the unresolved columns
 * handed to the LLM: nothing missing, nothing duplicated, and no
 * hypothesis for a column columnLabels.ts already resolved with zero
 * inference. proposal.md is explicit ("only for the unresolved columns
 * handed to it"): the two-tier column-labeling design only works if the
 * LLM never touches a column the heuristic already labeled confidently.
 * Mirrors the scope discipline hasCompleteFindingCoverage enforces on the
 * finding side, applied to the column-hypothesis input instead.
 */
export function hasExactColumnHypothesisCoverage(
  unresolvedColumns: ColumnLabel[],
  columnHypotheses: ColumnHypothesis[],
): boolean {
  const required = unresolvedColumns.filter((c) => !c.resolved).map((c) => c.column);
  const returnedCounts = new Map<string, number>();
  for (const hypothesis of columnHypotheses) {
    returnedCounts.set(hypothesis.column, (returnedCounts.get(hypothesis.column) ?? 0) + 1);
  }

  if (returnedCounts.size !== new Set(required).size) {
    return false;
  }

  return required.every((column) => returnedCounts.get(column) === 1);
}

// Calibrated from a real Claude Sonnet 5 response (see anthropicProvider.ts's
// MAX_TOKENS comment): a 22-column CSV (1 column hypothesis, 22 finding
// narratives, 4 kickoff groups, a verdict and a consultantTakeaway) measured
// at 3485 output tokens. Backing out per-item costs from that data point:
// ~800 tokens of fixed overhead (verdict, consultantTakeaway,
// kickoffQuestionGroups) plus ~150 tokens per finding narrative and ~40 per
// column hypothesis, rounded up for margin. This is a heuristic guard against
// paying for a response we already expect to get truncated -- not a
// guarantee, since actual narrative length varies.
const ESTIMATED_FIXED_OVERHEAD_TOKENS = 800;
const ESTIMATED_TOKENS_PER_FINDING = 150;
const ESTIMATED_TOKENS_PER_HYPOTHESIS = 40;

/**
 * Estimates the LLM response size in tokens from counts we already have
 * before ever calling the LLM (required finding keys, unresolved columns) --
 * lets a provider skip the call entirely, and the cost of it, when the
 * estimate already exceeds its max_tokens limit.
 */
export function estimateResponseTokens(
  analysisResult: AnalysisResult,
  unresolvedColumns: ColumnLabel[],
): number {
  const findingCount = listRequiredFindingKeys(analysisResult).length;
  const hypothesisCount = unresolvedColumns.filter((c) => !c.resolved).length;

  return (
    ESTIMATED_FIXED_OVERHEAD_TOKENS +
    findingCount * ESTIMATED_TOKENS_PER_FINDING +
    hypothesisCount * ESTIMATED_TOKENS_PER_HYPOTHESIS
  );
}

const EXAMPLE_LIMIT = 3;

// Pre-aggregated in code, not left for the LLM to summarize from a raw
// per-group/per-name list: same reasoning as listRequiredFindingKeys, one
// level earlier. Sending 20 raw exact-duplicate groups and asking the
// model to notice "these are all one problem" is the same mistake as
// asking it to decide how many narratives to write -- it's still the
// model doing a count/aggregation that code can do exactly. `null` here
// means "no such report to aggregate", so buildPromptText can tell the
// LLM there's nothing to write a narrative for.
function summarizeDuplicateGroup(groups: { rowIndices: number[] }[]) {
  if (groups.length === 0) {
    return null;
  }
  return {
    groupCount: groups.length,
    totalRowsAffected: groups.reduce((sum, g) => sum + g.rowIndices.length, 0),
    exampleFirstRowIndices: groups.slice(0, EXAMPLE_LIMIT).map((g) => g.rowIndices[0]),
  };
}

function summarizeIdentityConflicts(conflicts: { name: string; rowIndices: number[] }[]) {
  if (conflicts.length === 0) {
    return null;
  }
  return {
    conflictCount: conflicts.length,
    totalOccurrences: conflicts.reduce((sum, c) => sum + c.rowIndices.length, 0),
    exampleNames: conflicts.slice(0, EXAMPLE_LIMIT).map((c) => c.name),
  };
}

// Only counts, aggregates, and example values, never the full
// affectedRowIndices arrays: the LLM's job is narrative and column
// hypotheses, not re-deriving facts we already computed deterministically.
// The "Where" caption on each FindingCard reads straight from AnalysisResult.
export function summarizeForPrompt(
  analysisResult: AnalysisResult,
  unresolvedColumns: ColumnLabel[],
  criticalFindingKeys: FindingKey[],
) {
  return {
    totalRows: analysisResult.nulls.totalRows,
    nullFindings: analysisResult.nulls.columns.map((c) => ({
      column: c.column,
      nullCount: c.nullCount,
    })),
    exactDuplicates: summarizeDuplicateGroup(analysisResult.duplicates.exactDuplicates),
    identityConflicts: summarizeIdentityConflicts(analysisResult.duplicates.identityDuplicates),
    dateFormatFindings: analysisResult.formats.dateFindings.map((f) => ({
      column: f.column,
      formats: f.formatsSeen.map((fs) => ({ format: fs.format, count: fs.rowIndices.length })),
    })),
    categoricalVariantFindings: analysisResult.formats.categoricalFindings.map((f) => ({
      column: f.column,
      variantGroups: f.variantGroups.map((vg) => ({
        rawValues: vg.rawValues,
        count: vg.rowIndices.length,
      })),
    })),
    unresolvedColumns: unresolvedColumns
      .filter((c) => !c.resolved)
      .map((c) => ({ column: c.column, bestGuessLabel: c.label })),
    // The exact, code-decided list of narratives required. See the
    // instruction in buildPromptText: one narrative per key, no merging,
    // no skipping, no extras. hasCompleteFindingCoverage() enforces this
    // regardless of whether the model actually follows the instruction.
    requiredFindingKeys: listRequiredFindingKeys(analysisResult),
    // Severity is computed client-side (findingPresentation.ts's
    // getFindingSeverity, using resolveNumericColumns), never by the LLM.
    // Handed over here so consultantTakeaway can ground a "start here"
    // suggestion in the real severity the UI already shows, instead of
    // inventing its own notion of which finding matters most.
    criticalFindingKeys,
  };
}

// Used when getInsights returns { status: 'fallback' } (network/HTTP
// failure, or a response that didn't pass schema/coverage validation): the
// computed findings still need to render, just without the LLM's
// plain-language layer, per proposal.md's fallback design. Reuses
// listRequiredFindingKeys so the fallback covers exactly the same findings
// a successful call would have. Templated per kind (and per column, where
// one applies) instead of one fixed sentence repeated for every finding:
// the column name and problem type are already known deterministically,
// so there's no reason the fallback text has to read as more generic than
// the information actually available.
export function buildFallbackNarratives(
  analysisResult: AnalysisResult,
  columnLabels: ColumnLabel[],
): FindingNarrative[] {
  return listRequiredFindingKeys(analysisResult).map((key): FindingNarrative => {
    switch (key.kind) {
      case 'null': {
        const label = getColumnLabel(key.column, columnLabels);
        return {
          kind: 'null',
          column: key.column,
          whyItMatters: `Missing values in ${label} can break any analysis, report, or calculation that depends on this field being present for every row.`,
          whatToAsk: `Can you confirm why ${label} is sometimes missing, and how these gaps should be handled?`,
        };
      }
      case 'exactDuplicate':
        return {
          kind: 'exactDuplicate',
          whyItMatters:
            'Duplicate rows inflate any count or total computed from this data, such as order counts or revenue.',
          whatToAsk: 'Are these duplicate rows expected (e.g. resubmissions), or should they be removed before analysis?',
        };
      case 'identityDuplicate':
        return {
          kind: 'identityDuplicate',
          whyItMatters:
            'The same person appearing under more than one ID risks splitting their history across separate records, which affects billing, contact, and reporting.',
          whatToAsk: 'Are these the same person under different IDs, and if so, which ID should be treated as authoritative?',
        };
      case 'dateFormat': {
        const label = getColumnLabel(key.column, columnLabels);
        return {
          kind: 'dateFormat',
          column: key.column,
          whyItMatters: `Multiple date formats in ${label} usually means the export was assembled from more than one system or entry method, which can break sorting or filtering on this field.`,
          whatToAsk: `Which system(s) produced the values in ${label}, and is there more than one point of data entry?`,
        };
      }
      case 'categoricalVariant': {
        const label = getColumnLabel(key.column, columnLabels);
        return {
          kind: 'categoricalVariant',
          column: key.column,
          whyItMatters: `Inconsistent spelling or casing in ${label} causes the same category to be counted separately, understating true totals per group.`,
          whatToAsk: `Can you confirm the standard spelling for each value in ${label}, so it can be normalized before analysis?`,
        };
      }
    }
  });
}

// Builds the full LLM prompt. The coverage/scope instructions embedded in
// the string below are load-bearing, not filler prose: they're what
// hasCompleteFindingCoverage and hasExactColumnHypothesisCoverage check
// the response against.
export function buildPromptText(
  analysisResult: AnalysisResult,
  unresolvedColumns: ColumnLabel[],
  criticalFindingKeys: FindingKey[],
): string {
  const summary = summarizeForPrompt(analysisResult, unresolvedColumns, criticalFindingKeys);
  return (
    'Here is the computed data-quality summary for a CSV. Ground every narrative only in these facts, never invent a number.\n\n' +
    'findingNarratives is a fill-in-the-blanks task, not a free choice: it must contain EXACTLY one entry per item in requiredFindingKeys below, matching that item\'s kind and, when present, its column. Never merge two keys into one narrative. Never omit one. Never add a narrative for anything not listed in requiredFindingKeys.\n\n' +
    'For "null", "dateFormat", and "categoricalVariant" keys, use the matching entry in nullFindings/dateFormatFindings/categoricalVariantFindings for the facts. For "exactDuplicate" and "identityDuplicate" (at most one of each), write ONE narrative that summarizes the whole exactDuplicates/identityConflicts aggregate below (already computed: total count, rows/occurrences affected, a few examples) -- never one narrative per individual group or per individual name, that produces dozens of near-identical entries instead of one clear finding.\n\n' +
    'When writing a categoricalVariant narrative, the column represents multiple legitimate, distinct business categories (e.g. Home & Kitchen, Electronics, Grocery) -- do not describe that count as "redundant" or "duplicate sets", those categories are real and different from each other. The actual problem is narrower: within each category, casing/spacing varies (e.g. "HOME & KITCHEN" vs "Home & Kitchen" vs "home & kitchen" are the same category, spelled inconsistently). Describe the inconsistent spelling within categories, not the number of categories.\n\n' +
    'columnHypotheses is the same fill-in-the-blanks discipline: it must contain EXACTLY one entry per column in unresolvedColumns below, never a hypothesis for any other column. Every column not in unresolvedColumns already has a confident, human-readable label from a heuristic and needs no LLM involvement at all.\n\n' +
    'consultantTakeaway is optional: only write one if connecting two or more of the findings above reveals a genuine pattern, never for a single isolated finding. Use plain, direct language, as simple as whyItMatters and whatToAsk elsewhere in this response -- no academic or clinical phrasing (never words like "co-occurrence", "strongly indicates", or similar). Write EXACTLY two sentences, each with one job: the first names the pattern connecting the findings and what it suggests together; the second starts with something like "If kickoff time is short," and names which finding to raise first, grounded in criticalFindingKeys below -- never invent your own notion of which finding matters most. This is reasoning about facts already given, not a new finding and not a new number. If no real pattern connects the findings, return consultantTakeaway as null instead of forcing one.\n\n' +
    JSON.stringify(summary, null, 2)
  );
}
