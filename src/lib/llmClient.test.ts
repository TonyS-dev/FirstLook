import { describe, expect, it } from 'vitest';
import {
  buildFallbackNarratives,
  estimateResponseTokens,
  hasCompleteFindingCoverage,
  hasExactColumnHypothesisCoverage,
  listRequiredFindingKeys,
} from './llmClient';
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
    // csat_score and cust_seg_cd each require their own narrative;
    // collapsing both into one entry that only names csat_score must fail
    // coverage even though the shape is otherwise schema-valid.
    const merged = completeNarratives.filter((n) => !(n.kind === 'null' && n.column === 'cust_seg_cd'));

    expect(hasCompleteFindingCoverage(analysisResult, merged)).toBe(false);
  });

  it('rejects one narrative per individual group instead of one aggregate narrative', () => {
    // exactDuplicate must collapse to exactly one aggregate narrative
    // regardless of group count; one narrative per group produces 2
    // entries here where exactly 1 is required.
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

  it('rejects a hypothesis for a column columnLabels.ts already resolved (the LLM must only touch unresolvedColumns)', () => {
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

describe('estimateResponseTokens', () => {
  it('combines fixed overhead with per-finding and per-hypothesis costs', () => {
    // analysisResult has 7 required finding keys (2 null, exactDuplicate,
    // identityDuplicate, dateFormat, 2 categoricalVariant).
    const unresolvedColumns: ColumnLabel[] = [
      { column: 'cust_id', label: 'Customer ID', resolved: true },
      { column: 'cust_seg_cd', label: 'Customer Seg Code', resolved: false },
      { column: 'chnl', label: 'Channel', resolved: false },
    ];

    expect(estimateResponseTokens(analysisResult, unresolvedColumns)).toBe(800 + 7 * 150 + 2 * 40);
  });

  it('returns just the fixed overhead when there are no findings or unresolved columns', () => {
    const noFindings: AnalysisResult = {
      nulls: { totalRows: 0, columns: [] },
      duplicates: { exactDuplicates: [], identityDuplicates: [] },
      formats: { dateFindings: [], categoricalFindings: [] },
    };

    expect(estimateResponseTokens(noFindings, [])).toBe(800);
  });
});

describe('buildFallbackNarratives', () => {
  const columnLabels: ColumnLabel[] = [
    { column: 'csat_score', label: 'CSAT Score', resolved: true },
    { column: 'cust_seg_cd', label: 'Customer Seg Code', resolved: false },
    { column: 'order_dt', label: 'Order Date', resolved: true },
    { column: 'prod_cat', label: 'Product Category', resolved: true },
    { column: 'currency', label: 'Currency', resolved: true },
  ];

  it('covers exactly the same keys listRequiredFindingKeys does', () => {
    const narratives = buildFallbackNarratives(analysisResult, columnLabels);

    expect(hasCompleteFindingCoverage(analysisResult, narratives)).toBe(true);
  });

  it('mentions the translated column label in null/dateFormat/categoricalVariant text, not the raw header', () => {
    const narratives = buildFallbackNarratives(analysisResult, columnLabels);

    const csatNarrative = narratives.find((n) => n.kind === 'null' && n.column === 'csat_score');
    expect(csatNarrative?.whyItMatters).toContain('CSAT Score');
    expect(csatNarrative?.whyItMatters).not.toContain('csat_score');

    const dateNarrative = narratives.find((n) => n.kind === 'dateFormat');
    expect(dateNarrative?.whatToAsk).toContain('Order Date');

    const categoricalNarrative = narratives.find((n) => n.kind === 'categoricalVariant' && n.column === 'prod_cat');
    expect(categoricalNarrative?.whyItMatters).toContain('Product Category');
  });

  it('gives exactDuplicate and identityDuplicate distinct, non-generic text', () => {
    const narratives = buildFallbackNarratives(analysisResult, columnLabels);

    const exactDuplicate = narratives.find((n) => n.kind === 'exactDuplicate');
    const identityDuplicate = narratives.find((n) => n.kind === 'identityDuplicate');

    expect(exactDuplicate?.whyItMatters).toContain('Duplicate rows');
    expect(identityDuplicate?.whyItMatters).toContain('more than one ID');
    expect(exactDuplicate?.whyItMatters).not.toBe(identityDuplicate?.whyItMatters);
  });
});
