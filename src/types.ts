// Shared types, grows across tasks 2-5 (ParsedRow, NullReport,
// DuplicateReport, FormatReport, AnalysisResult). See openspec/tasks.md.

/** One CSV row, keyed by raw header text. No schema assumed. */
export type ParsedRow = Record<string, string>;

/** Null stats for one column. Only columns with at least one null appear in a NullReport. */
export type ColumnNullStats = {
  column: string;
  nullCount: number;
  /** 0-based indices into the ParsedRow[] passed to detectNulls, not CSV line numbers. */
  affectedRowIndices: number[];
};

export type NullReport = {
  totalRows: number;
  columns: ColumnNullStats[];
};

/** Two or more rows identical across every column. */
export type ExactDuplicateGroup = {
  rowIndices: number[];
};

/**
 * The same customer name mapped to more than one distinct customer ID.
 * `name` is the first raw (non-normalized) spelling seen for the group;
 * grouping itself uses a trim+lowercase key. This is a possible identity
 * conflict, not a certainty: two unrelated customers can share a name.
 */
export type IdentityDuplicateGroup = {
  name: string;
  customerIds: string[];
  rowIndices: number[];
};

export type DuplicateReport = {
  exactDuplicates: ExactDuplicateGroup[];
  identityDuplicates: IdentityDuplicateGroup[];
};

/** One column, and every distinct date format found in it (2+ means an inconsistency). */
export type DateFormatFinding = {
  column: string;
  formatsSeen: { format: string; rowIndices: number[] }[];
};

/**
 * One normalized group of raw spellings that only differ by casing or
 * separator (space/hyphen/underscore) within a low-cardinality column.
 * Spelling/abbreviation variants (e.g. "cancelled"/"canceled",
 * "CA"/"Canada") are a different, out-of-scope problem, not covered here.
 */
export type CategoricalVariantFinding = {
  column: string;
  variantGroups: { rawValues: string[]; rowIndices: number[] }[];
};

export type FormatReport = {
  dateFindings: DateFormatFinding[];
  categoricalFindings: CategoricalVariantFinding[];
};

export type AnalysisResult = {
  nulls: NullReport;
  duplicates: DuplicateReport;
  formats: FormatReport;
};

/** A column's best-effort label, always safe to show even without the LLM. */
export type ColumnLabel = {
  column: string;
  label: string;
  /** false = an unrecognized token, worth an LLM hypothesis instead of trusting the label as-is. */
  resolved: boolean;
};

/**
 * Ties an LLM-written narrative back to one specific finding. Mirrors the
 * report shapes in AnalysisResult rather than a separate unified Finding
 * type (that flattening is presentation-layer glue, not this module's job).
 *
 * exactDuplicate/identityDuplicate carry no identifying field, unlike the
 * other three kinds: there is at most one narrative for each (an
 * aggregate, "20 groups of exact duplicates" rather than one narrative
 * per group), so it corresponds to the entire
 * `duplicates.exactDuplicates` / `duplicates.identityDuplicates` array,
 * not one item in it. The per-group/per-name counts, examples, and
 * "Where" caption are computed straight from AnalysisResult by the UI,
 * same as every other kind -- never carried in the narrative itself, so
 * the LLM has no number to invent or misalign here either.
 */
export type FindingNarrative =
  | { kind: 'null'; column: string; whyItMatters: string; whatToAsk: string }
  | { kind: 'exactDuplicate'; whyItMatters: string; whatToAsk: string }
  | { kind: 'identityDuplicate'; whyItMatters: string; whatToAsk: string }
  | { kind: 'dateFormat'; column: string; whyItMatters: string; whatToAsk: string }
  | { kind: 'categoricalVariant'; column: string; whyItMatters: string; whatToAsk: string };

/**
 * The identity of one finding that needs a narrative, without the text
 * itself: same discriminant/identifying fields as FindingNarrative, minus
 * whyItMatters/whatToAsk. Computed deterministically from AnalysisResult
 * (how many findings exist, and which ones) so the LLM only fills in the
 * human text for a fixed, code-decided list instead of choosing how many
 * narratives to produce or which findings to cover.
 */
export type FindingKey =
  | { kind: 'null'; column: string }
  | { kind: 'exactDuplicate' }
  | { kind: 'identityDuplicate' }
  | { kind: 'dateFormat'; column: string }
  | { kind: 'categoricalVariant'; column: string };

export type ColumnHypothesis = {
  column: string;
  label: string;
  confident: boolean;
};

export type KickoffQuestionGroup = {
  theme: string;
  questions: string[];
};

export type LlmInsights = {
  verdict: string;
  columnHypotheses: ColumnHypothesis[];
  findingNarratives: FindingNarrative[];
  kickoffQuestionGroups: KickoffQuestionGroup[];
  /**
   * Optional cross-finding read (2-3 sentences): a pattern connecting two
   * or more findings, plus a suggestion of which to raise first at
   * kickoff, grounded in the already-computed severity (criticalFindingKeys
   * in llmClient.ts), never a new severity judgment of the model's own.
   * null when no genuine pattern connects the findings, not forced.
   */
  consultantTakeaway: string | null;
};

export type LlmResult = { status: 'ok'; insights: LlmInsights } | { status: 'fallback'; reason: string };
