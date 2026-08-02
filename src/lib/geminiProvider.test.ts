import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisResult, ColumnLabel } from '../types';

const createMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(function GoogleGenAIMock() {
    return { interactions: { create: createMock } };
  }),
}));

const { geminiProvider } = await import('./geminiProvider');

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

describe('geminiProvider.getInsights', () => {
  it('falls back on a network/HTTP failure', async () => {
    createMock.mockRejectedValue(new Error('Request timed out.'));

    const result = await geminiProvider.getInsights('gm-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back when the interaction does not complete', async () => {
    createMock.mockResolvedValue({ status: 'incomplete', output_text: undefined });

    const result = await geminiProvider.getInsights('gm-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('falls back on a completed interaction with malformed/incomplete JSON', async () => {
    createMock.mockResolvedValue({
      status: 'completed',
      output_text: JSON.stringify({ verdict: 'Missing every other required field' }),
    });

    const result = await geminiProvider.getInsights('gm-test', emptyAnalysisResult, [], []);

    expect(result.status).toBe('fallback');
  });

  it('returns the parsed insights on a valid completed interaction', async () => {
    createMock.mockResolvedValue({ status: 'completed', output_text: JSON.stringify(validInsights) });

    const result = await geminiProvider.getInsights('gm-test', emptyAnalysisResult, [], []);

    expect(result).toEqual({ status: 'ok', insights: validInsights });
  });

  it('falls back when a schema-valid response merges two findings into one narrative', async () => {
    // twoNullColumnsAnalysisResult requires two narratives, one per null
    // column; the mocked response is schema-valid but returns only one,
    // which hasCompleteFindingCoverage must catch even though zod alone
    // would accept it.
    createMock.mockResolvedValue({
      status: 'completed',
      output_text: JSON.stringify({
        ...validInsights,
        findingNarratives: [
          { kind: 'null', column: 'csat_score', whyItMatters: 'mentions both columns', whatToAsk: 'ask' },
        ],
      }),
    });

    const result = await geminiProvider.getInsights('gm-test', twoNullColumnsAnalysisResult, [], []);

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
    createMock.mockResolvedValue({
      status: 'completed',
      output_text: JSON.stringify({
        ...validInsights,
        columnHypotheses: [
          { column: 'cust_seg_cd', label: 'Customer tier code', confident: false },
          { column: 'cust_id', label: 'Customer Identifier', confident: true },
        ],
      }),
    });

    const result = await geminiProvider.getInsights('gm-test', emptyAnalysisResult, oneUnresolvedColumn, []);

    expect(result.status).toBe('fallback');
  });
});
