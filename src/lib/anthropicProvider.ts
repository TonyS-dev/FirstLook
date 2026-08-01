import Anthropic from '@anthropic-ai/sdk';
import {
  buildPromptText,
  hasCompleteFindingCoverage,
  hasExactColumnHypothesisCoverage,
  llmInsightsSchema,
  REPORT_INSIGHTS_JSON_SCHEMA,
  type LlmProvider,
} from './llmClient';

// Client-side by design: the project has no backend, whoever runs the
// app supplies their own key via ApiKeyInput.tsx, never committed.
// Haiku 4.5 for now (cheapest, this task doesn't need thinking or a large
// context window). Task 7b's ApiKeyInput.tsx will let the user pick the
// model instead of hardcoding one.
const MODEL = 'claude-haiku-4-5';

const REPORT_INSIGHTS_TOOL_NAME = 'report_insights';

const REPORT_INSIGHTS_TOOL: Anthropic.Tool = {
  name: REPORT_INSIGHTS_TOOL_NAME,
  description:
    'Report the plain-language verdict, column hypotheses, finding narratives, and kickoff questions for this CSV data quality assessment.',
  // REPORT_INSIGHTS_JSON_SCHEMA is a valid JSON Schema (also used as-is by
  // Gemini's response_format.schema), but Anthropic's InputSchema type
  // wants a literal "object" and mutable arrays; a plain object literal
  // widens both, so this cast just tells TS what's already true at runtime.
  input_schema: REPORT_INSIGHTS_JSON_SCHEMA as Anthropic.Tool.InputSchema,
};

export const anthropicProvider: LlmProvider = {
  async getInsights(apiKey, analysisResult, unresolvedColumns) {
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

    let response: Anthropic.Message;
    try {
      response = await client.messages.create({
        model: MODEL,
        max_tokens: 2048,
        tools: [REPORT_INSIGHTS_TOOL],
        tool_choice: { type: 'tool', name: REPORT_INSIGHTS_TOOL_NAME },
        messages: [{ role: 'user', content: buildPromptText(analysisResult, unresolvedColumns) }],
      });
    } catch (error) {
      return {
        status: 'fallback',
        reason: error instanceof Error ? error.message : 'Unknown network/HTTP error.',
      };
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
