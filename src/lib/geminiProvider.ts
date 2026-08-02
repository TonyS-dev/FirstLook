import { GoogleGenAI } from '@google/genai';
import {
  buildPromptText,
  hasCompleteFindingCoverage,
  hasExactColumnHypothesisCoverage,
  llmInsightsSchema,
  REPORT_INSIGHTS_JSON_SCHEMA,
  type LlmProvider,
} from './llmClient';

// Flash tier: what Google AI Studio's free tier is built
// around (per the brief's own list of free-tier options). Uses the
// Interactions API (client.interactions.create), not the older
// generateContent + responseSchema surface -- generateContent is the
// legacy endpoint the Interactions API replaces.
const MODEL = 'gemini-3.6-flash';

// Gemini's LlmProvider implementation, using the Interactions API with a
// JSON response_format instead of Anthropic's tool-use. Normalizes every
// failure mode to the same `{ status: 'fallback' }` contract as
// anthropicProvider.ts.
export const geminiProvider: LlmProvider = {
  async getInsights(apiKey, analysisResult, unresolvedColumns, criticalFindingKeys) {
    const client = new GoogleGenAI({ apiKey });

    let interaction: Awaited<ReturnType<typeof client.interactions.create>>;
    try {
      interaction = await client.interactions.create({
        model: MODEL,
        input: buildPromptText(analysisResult, unresolvedColumns, criticalFindingKeys),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: REPORT_INSIGHTS_JSON_SCHEMA,
        },
      });
    } catch (error) {
      return {
        status: 'fallback',
        reason: error instanceof Error ? error.message : 'Unknown network/HTTP error.',
      };
    }

    if (interaction.status !== 'completed' || !interaction.output_text) {
      return {
        status: 'fallback',
        reason: `Gemini interaction did not complete (status: ${interaction.status}).`,
      };
    }

    let rawOutput: unknown;
    try {
      rawOutput = JSON.parse(interaction.output_text);
    } catch {
      return { status: 'fallback', reason: 'Response was not valid JSON.' };
    }

    const parsed = llmInsightsSchema.safeParse(rawOutput);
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
