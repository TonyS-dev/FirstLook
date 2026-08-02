import Anthropic from '@anthropic-ai/sdk';
import {
  buildPromptText,
  estimateResponseTokens,
  hasCompleteFindingCoverage,
  hasExactColumnHypothesisCoverage,
  llmInsightsSchema,
  REPORT_INSIGHTS_JSON_SCHEMA,
  type LlmProvider,
} from './llmClient';

// Client-side by design: the project has no backend, whoever runs the
// app supplies their own key via ApiKeyInput.tsx, never committed.
// Sonnet 5 for now (more capable than Haiku 4.5).
const MODEL = 'claude-sonnet-5';

// Worst-case realistic estimate is ~4000 tokens (a ~20-column CSV where every
// column is unresolved AND has a finding) -- see estimateResponseTokens's
// comment in llmClient.ts for the token math. 15000 gives extra headroom.
const MAX_TOKENS = 15000;

const REPORT_INSIGHTS_TOOL_NAME = 'report_insights';

const REPORT_INSIGHTS_TOOL: Anthropic.Tool = {
  name: REPORT_INSIGHTS_TOOL_NAME,
  description:
    'Report the plain-language verdict, column hypotheses, finding narratives, kickoff questions, and optional consultant takeaway for this CSV data quality assessment.',
  // REPORT_INSIGHTS_JSON_SCHEMA is a valid JSON Schema (also used as-is by
  // Gemini's response_format.schema), but Anthropic's InputSchema type
  // wants a literal "object" and mutable arrays; a plain object literal
  // widens both, so this cast just tells TS what's already true at runtime.
  input_schema: REPORT_INSIGHTS_JSON_SCHEMA as Anthropic.Tool.InputSchema,
};

// Anthropic's LlmProvider implementation: forces structured output via
// tool_choice (never free-text), and normalizes every failure mode --
// oversized estimate, network/HTTP error, max_tokens truncation, schema
// mismatch, incomplete coverage -- to the same `{ status: 'fallback' }`.
export const anthropicProvider: LlmProvider = {
  async getInsights(apiKey, analysisResult, unresolvedColumns, criticalFindingKeys) {
    // Skip the call entirely -- and the cost of it -- when the deterministic
    // counts already say the response won't fit in MAX_TOKENS, rather than
    // paying for a response that's just going to get cut off anyway.
    const estimatedTokens = estimateResponseTokens(analysisResult, unresolvedColumns);
    if (estimatedTokens > MAX_TOKENS) {
      return {
        status: 'fallback',
        reason: `Estimated response size (${estimatedTokens} tokens) would be truncated by the max_tokens limit.`,
      };
    }

    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

    let response: Anthropic.Message;
    try {
      response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        tools: [REPORT_INSIGHTS_TOOL],
        tool_choice: { type: 'tool', name: REPORT_INSIGHTS_TOOL_NAME },
        messages: [
          { role: 'user', content: buildPromptText(analysisResult, unresolvedColumns, criticalFindingKeys) },
        ],
      });
    } catch (error) {
      return {
        status: 'fallback',
        reason: error instanceof Error ? error.message : 'Unknown network/HTTP error.',
      };
    }

    // Must be checked before parsing: a max_tokens cutoff truncates the
    // tool_use input mid-JSON, which would otherwise surface as an opaque
    // "did not match the expected schema" fallback instead of the real cause.
    if (response.stop_reason === 'max_tokens') {
      return { status: 'fallback', reason: 'Response was truncated by the max_tokens limit.' };
    }

    const toolUseBlock = response.content.find((block) => block.type === 'tool_use');
    if (!toolUseBlock) {
      return { status: 'fallback', reason: 'Model did not return structured tool output.' };
    }

    const parsed = llmInsightsSchema.safeParse(toolUseBlock.input);
    if (!parsed.success) {
      return { status: 'fallback', reason: 'Response did not match the expected schema.' };
    }

    if (!hasCompleteFindingCoverage(analysisResult, parsed.data.findingNarratives)) {
      return {
        status: 'fallback',
        reason: 'Response did not have exactly one narrative per computed finding.',
      };
    }

    if (!hasExactColumnHypothesisCoverage(unresolvedColumns, parsed.data.columnHypotheses)) {
      return {
        status: 'fallback',
        reason: 'Response did not have exactly one hypothesis per unresolved column.',
      };
    }

    return { status: 'ok', insights: parsed.data };
  },
};
