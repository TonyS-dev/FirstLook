import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisResult, ColumnLabel } from '../types';

const createMock = vi.fn();

vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(function AnthropicMock() {
    return { messages: { create: createMock } };
  }),
}));

const { anthropicProvider } = await import('./anthropicProvider');

const emptyAnalysisResult: AnalysisResult = {
  nulls: { totalRows: 0, columns: [] },
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
  formats: { dateFindings: [], categoricalFindings: [] },
};

const twoNullColumnsAnalysisResult: AnalysisResult = {
  nulls: {
    totalRows: 100,
    columns: [
      { column: 'csat_score', nullCount: 10, affectedRowIndices: [1] },
      { column: 'cust_seg_cd', nullCount: 5, affectedRowIndices: [2] },
    ],
  },
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
  formats: { dateFindings: [], categoricalFindings: [] },
};

function validToolUseResponse(input: unknown) {
  return {
    content: [{ type: 'tool_use', id: 'tool_1', name: 'report_insights', input }],
  };
}

const validInsights = {
  verdict: 'Your data is usable, but there are a few things to confirm.',
  columnHypotheses: [],
  findingNarratives: [],
  kickoffQuestionGroups: [],
  consultantTakeaway: null,
};

beforeEach(() => {
  createMock.mockReset();
});

describe('anthropicProvider.getInsights', () => {
  it('skips the API call when the estimated response size exceeds max_tokens', async () => {
    // 800 (overhead) + findingCount * 150 -- 100 null columns alone estimates
    // to 15800, past the 15000 max_tokens limit, without ever calling the API.
    const manyNullColumns: AnalysisResult = {
      nulls: {
        totalRows: 100,
        columns: Array.from({ length: 100 }, (_, i) => ({
          column: `col_${i}`,
          nullCount: 1,
          affectedRowIndices: [0],
        })),
      },
      duplicates: { exactDuplicates: [], identityDuplicates: [] },
      formats: { dateFindings: [], categoricalFindings: [] },
    };

    const result = await anthropicProvider.getInsights('sk-test', manyNullColumns, [], []);

    expect(result.status).toBe('fallback');
    expect(result).toMatchObject({ reason: expect.stringContaining('truncated') });
    expect(createMock).not.toHaveBeenCalled();
  });

  it('falls back on a network timeout', async () => {
    createMock.mockRejectedValue(new Error('Request timed out.'));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back on an HTTP 500', async () => {
    createMock.mockRejectedValue(Object.assign(new Error('Internal server error'), { status: 500 }));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back on insufficient quota', async () => {
    createMock.mockRejectedValue(Object.assign(new Error('Your credit balance is too low'), { status: 429 }));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back on an inactive API key', async () => {
    createMock.mockRejectedValue(Object.assign(new Error('Invalid API key'), { status: 401 }));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back when the model is not found', async () => {
    createMock.mockRejectedValue(Object.assign(new Error('model: not-a-real-model not found'), { status: 404 }));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back with a specific reason when the response was truncated by max_tokens', async () => {
    createMock.mockResolvedValue({
      ...validToolUseResponse({ verdict: 'Cut off mid' }),
      stop_reason: 'max_tokens',
    });

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result).toEqual({ status: 'fallback', reason: 'Response was truncated by the max_tokens limit.' });
  });

  it('falls back on a 200 response with malformed/incomplete JSON (a 200 status is not proof the shape is correct)', async () => {
    createMock.mockResolvedValue(validToolUseResponse({ verdict: 'Missing every other required field' }));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('returns the parsed insights on a valid structured response', async () => {
    createMock.mockResolvedValue(validToolUseResponse(validInsights));

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, [], []);

    expect(result).toEqual({ status: 'ok', insights: validInsights });
  });

  it('falls back when a schema-valid response merges two findings into one narrative', async () => {
    // twoNullColumnsAnalysisResult requires two narratives, one per null
    // column; the mocked response is schema-valid but returns only one,
    // which hasCompleteFindingCoverage must catch even though zod alone
    // would accept it.
    createMock.mockResolvedValue(
      validToolUseResponse({
        ...validInsights,
        findingNarratives: [
          { kind: 'null', column: 'csat_score', whyItMatters: 'mentions both columns', whatToAsk: 'ask' },
        ],
      }),
    );

    const result = await anthropicProvider.getInsights('sk-test', twoNullColumnsAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back when the response includes a hypothesis for an already-resolved column', async () => {
    // oneUnresolvedColumn has exactly one column needing a hypothesis
    // (cust_seg_cd); the mocked response also includes one for cust_id,
    // which columnLabels.ts already resolved with zero inference, and
    // hasExactColumnHypothesisCoverage must reject it.
    const oneUnresolvedColumn: ColumnLabel[] = [
      { column: 'cust_id', label: 'Customer ID', resolved: true },
      { column: 'cust_seg_cd', label: 'Customer Seg Code', resolved: false },
    ];
    createMock.mockResolvedValue(
      validToolUseResponse({
        ...validInsights,
        columnHypotheses: [
          { column: 'cust_seg_cd', label: 'Customer tier code', confident: false },
          { column: 'cust_id', label: 'Customer Identifier', confident: true },
        ],
      }),
    );

    const result = await anthropicProvider.getInsights('sk-test', emptyAnalysisResult, oneUnresolvedColumn, []);

    expect(result.status).toBe('fallback');
  });
});
