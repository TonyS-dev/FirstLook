import { describe, expect, it } from 'vitest';
import { hasCompleteFindingCoverage, hasExactColumnHypothesisCoverage, listRequiredFindingKeys } from './llmClient';
import type { AnalysisResult, ColumnHypothesis, ColumnLabel, FindingNarrative } from '../types';

const analysisResult: AnalysisResult = {
  nulls: {
    totalRows: 100,
    columns: [
      { column: 'csat_score', nullCount: 10, affectedRowIndices: [1] },
      { column: 'cust_seg_cd', nullCount: 5, affectedRowIndices: [2] },
    ],
  },
  duplicates: {
    // Two groups/conflicts each, specifically to prove the aggregate key
    // stays singular regardless of count.
    exactDuplicates: [{ rowIndices: [5, 20] }, { rowIndices: [15, 30] }],
    identityDuplicates: [
      { name: 'Sofia Johnson', customerIds: ['CUST-1', 'CUST-2'], rowIndices: [5, 12] },
      { name: 'Ethan Weber', customerIds: ['CUST-3', 'CUST-4'], rowIndices: [8, 21] },
    ],
  },
  formats: {
    dateFindings: [{ column: 'order_dt', formatsSeen: [{ format: 'YYYY-MM-DD', rowIndices: [1] }] }],
    categoricalFindings: [
      { column: 'prod_cat', variantGroups: [{ rawValues: ['Beauty', 'beauty'], rowIndices: [1] }] },
      { column: 'currency', variantGroups: [{ rawValues: ['USD', 'usd'], rowIndices: [1] }] },
    ],
  },
};

const noDuplicatesAnalysisResult: AnalysisResult = {
  ...analysisResult,
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
};

function narrative(partial: FindingNarrative): FindingNarrative {
  return { ...partial, whyItMatters: 'why', whatToAsk: 'what' };
}

const completeNarratives: FindingNarrative[] = [
  narrative({ kind: 'null', column: 'csat_score', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'null', column: 'cust_seg_cd', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'exactDuplicate', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'identityDuplicate', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'dateFormat', column: 'order_dt', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'categoricalVariant', column: 'prod_cat', whyItMatters: '', whatToAsk: '' }),
  narrative({ kind: 'categoricalVariant', column: 'currency', whyItMatters: '', whatToAsk: '' }),
];

describe('listRequiredFindingKeys', () => {
  it('produces one key per column, and one aggregate key each for exactDuplicate/identityDuplicate regardless of group count', () => {
    const keys = listRequiredFindingKeys(analysisResult);

    expect(keys).toEqual([
      { kind: 'null', column: 'csat_score' },
      { kind: 'null', column: 'cust_seg_cd' },
      { kind: 'exactDuplicate' },
      { kind: 'identityDuplicate' },
      { kind: 'dateFormat', column: 'order_dt' },
      { kind: 'categoricalVariant', column: 'prod_cat' },
      { kind: 'categoricalVariant', column: 'currency' },
    ]);
  });

  it('omits exactDuplicate/identityDuplicate keys entirely when there are none', () => {
    const keys = listRequiredFindingKeys(noDuplicatesAnalysisResult);

    expect(keys.some((k) => k.kind === 'exactDuplicate' || k.kind === 'identityDuplicate')).toBe(false);
  });
});

describe('hasCompleteFindingCoverage', () => {
  it('accepts an exact 1:1 match (one aggregate narrative per duplicate kind, one per column otherwise)', () => {
    expect(hasCompleteFindingCoverage(analysisResult, completeNarratives)).toBe(true);
  });

  it('rejects a response that merges two column findings into one narrative', () => {
    // csat_score and cust_seg_cd collapsed into a single narrative that
    // only names csat_score -- exactly what an LLM did in manual testing.
    const merged = completeNarratives.filter((n) => !(n.kind === 'null' && n.column === 'cust_seg_cd'));

    expect(hasCompleteFindingCoverage(analysisResult, merged)).toBe(false);
  });

  it('rejects one narrative per individual group instead of one aggregate narrative', () => {
    // The earlier (wrong) granularity: one exactDuplicate narrative per
    // group produces 2 entries here where exactly 1 is required.
    const perGroup = [
      ...completeNarratives.filter((n) => n.kind !== 'exactDuplicate'),
      narrative({ kind: 'exactDuplicate', whyItMatters: 'group 1', whatToAsk: '' }),
      narrative({ kind: 'exactDuplicate', whyItMatters: 'group 2', whatToAsk: '' }),
    ];

    expect(hasCompleteFindingCoverage(analysisResult, perGroup)).toBe(false);
  });

  it('rejects a duplicated narrative for the same finding', () => {
    const duplicated = [...completeNarratives, completeNarratives[0]];

    expect(hasCompleteFindingCoverage(analysisResult, duplicated)).toBe(false);
  });

  it('rejects a narrative for a finding analysis.ts never computed', () => {
    const invented = [
      ...completeNarratives,
      narrative({ kind: 'dateFormat', column: 'ship_dt', whyItMatters: '', whatToAsk: '' }),
    ];

    expect(hasCompleteFindingCoverage(analysisResult, invented)).toBe(false);
  });

  it('rejects an exactDuplicate/identityDuplicate narrative when there are no duplicates at all', () => {
    const withoutDuplicateNarratives = completeNarratives.filter(
      (n) => n.kind !== 'exactDuplicate' && n.kind !== 'identityDuplicate',
    );

    expect(hasCompleteFindingCoverage(noDuplicatesAnalysisResult, completeNarratives)).toBe(false);
    expect(hasCompleteFindingCoverage(noDuplicatesAnalysisResult, withoutDuplicateNarratives)).toBe(true);
  });
});

describe('hasExactColumnHypothesisCoverage', () => {
  const oneUnresolvedColumn: ColumnLabel[] = [
    { column: 'cust_id', label: 'Customer ID', resolved: true },
    { column: 'cust_seg_cd', label: 'Customer Seg Code', resolved: false },
  ];

  it('accepts exactly one hypothesis for the one unresolved column', () => {
    const hypotheses: ColumnHypothesis[] = [
      { column: 'cust_seg_cd', label: 'Customer tier code', confident: false },
    ];

    expect(hasExactColumnHypothesisCoverage(oneUnresolvedColumn, hypotheses)).toBe(true);
  });

  it('rejects a hypothesis for an already-resolved column (the real bug: relabeling columns nobody asked about)', () => {
    const hypotheses: ColumnHypothesis[] = [
      { column: 'cust_seg_cd', label: 'Customer tier code', confident: false },
      { column: 'cust_id', label: 'Customer Identifier', confident: true },
    ];

    expect(hasExactColumnHypothesisCoverage(oneUnresolvedColumn, hypotheses)).toBe(false);
  });

  it('rejects a missing hypothesis for the unresolved column', () => {
    expect(hasExactColumnHypothesisCoverage(oneUnresolvedColumn, [])).toBe(false);
  });

  it('rejects a duplicated hypothesis for the same column', () => {
    const hypotheses: ColumnHypothesis[] = [
      { column: 'cust_seg_cd', label: 'Customer tier code', confident: false },
      { column: 'cust_seg_cd', label: 'Segment code', confident: false },
    ];

    expect(hasExactColumnHypothesisCoverage(oneUnresolvedColumn, hypotheses)).toBe(false);
  });

  it('accepts an empty array when every column is already resolved', () => {
    const allResolved: ColumnLabel[] = [{ column: 'cust_id', label: 'Customer ID', resolved: true }];

    expect(hasExactColumnHypothesisCoverage(allResolved, [])).toBe(true);
  });
});
