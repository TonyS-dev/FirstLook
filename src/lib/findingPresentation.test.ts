import { describe, expect, it } from 'vitest';
import { describeFinding, getFindingSeverity, getOverallSeverity, whereCaption } from './findingPresentation';
import type { AnalysisResult, ColumnLabel, FindingNarrative } from '../types';

const emptyAnalysisResult: AnalysisResult = {
  nulls: { totalRows: 0, columns: [] },
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
  formats: { dateFindings: [], categoricalFindings: [] },
};

const columnLabels: ColumnLabel[] = [
  { column: 'cust_email', label: 'Customer Email', resolved: true },
  { column: 'unit_price', label: 'Unit Price', resolved: true },
  { column: 'csat_score', label: 'CSAT Score', resolved: true },
  { column: 'order_dt', label: 'Order Date', resolved: true },
  { column: 'prod_cat', label: 'Product Category', resolved: true },
];

const numericColumns = new Set(['unit_price', 'csat_score']);

describe('getFindingSeverity', () => {
  it('marks identityDuplicate as critical', () => {
    const finding: FindingNarrative = { kind: 'identityDuplicate', whyItMatters: '', whatToAsk: '' };
    expect(getFindingSeverity(finding, numericColumns)).toBe('critical');
  });

  it('marks exactDuplicate as critical', () => {
    const finding: FindingNarrative = { kind: 'exactDuplicate', whyItMatters: '', whatToAsk: '' };
    expect(getFindingSeverity(finding, numericColumns)).toBe('critical');
  });

  it('marks a null in a numeric column as critical', () => {
    const finding: FindingNarrative = { kind: 'null', column: 'unit_price', whyItMatters: '', whatToAsk: '' };
    expect(getFindingSeverity(finding, numericColumns)).toBe('critical');
  });

  it('marks a null in a non-numeric column as warning', () => {
    const finding: FindingNarrative = { kind: 'null', column: 'cust_email', whyItMatters: '', whatToAsk: '' };
    expect(getFindingSeverity(finding, numericColumns)).toBe('warning');
  });

  it('marks dateFormat and categoricalVariant as warning', () => {
    expect(getFindingSeverity({ kind: 'dateFormat', column: 'order_dt' }, numericColumns)).toBe('warning');
    expect(getFindingSeverity({ kind: 'categoricalVariant', column: 'prod_cat' }, numericColumns)).toBe('warning');
  });
});

describe('getOverallSeverity', () => {
  it('returns ok when there are no findings', () => {
    expect(getOverallSeverity(emptyAnalysisResult, numericColumns)).toBe('ok');
  });

  it('returns critical when an identityDuplicate exists', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      duplicates: {
        exactDuplicates: [],
        identityDuplicates: [{ name: 'Ines Laurent', customerIds: ['CUST-1', 'CUST-2'], rowIndices: [0, 1] }],
      },
    };
    expect(getOverallSeverity(analysisResult, numericColumns)).toBe('critical');
  });

  it('returns critical when a null affects a numeric column', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      nulls: { totalRows: 10, columns: [{ column: 'unit_price', nullCount: 2, affectedRowIndices: [0, 1] }] },
    };
    expect(getOverallSeverity(analysisResult, numericColumns)).toBe('critical');
  });

  it('returns warning when only a null in a non-numeric column exists', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      nulls: { totalRows: 10, columns: [{ column: 'cust_email', nullCount: 2, affectedRowIndices: [0, 1] }] },
    };
    expect(getOverallSeverity(analysisResult, numericColumns)).toBe('warning');
  });
});

describe('describeFinding', () => {
  it('describes a null finding with the real counts', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      nulls: { totalRows: 100, columns: [{ column: 'cust_email', nullCount: 40, affectedRowIndices: [0] }] },
    };
    const finding: FindingNarrative = { kind: 'null', column: 'cust_email', whyItMatters: '', whatToAsk: '' };

    expect(describeFinding(finding, analysisResult, columnLabels)).toBe(
      '40 of 100 rows are missing a value in Customer Email.',
    );
  });

  it('describes an exactDuplicate finding aggregated across all groups', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      duplicates: {
        exactDuplicates: [{ rowIndices: [0, 1] }, { rowIndices: [5, 6, 7] }],
        identityDuplicates: [],
      },
    };
    const finding: FindingNarrative = { kind: 'exactDuplicate', whyItMatters: '', whatToAsk: '' };

    expect(describeFinding(finding, analysisResult, columnLabels)).toBe(
      '2 groups of exact duplicate rows were found, 5 rows in total.',
    );
  });

  it('uses singular grammar when there is exactly one group/customer/variant group', () => {
    const oneExactDuplicate: AnalysisResult = {
      ...emptyAnalysisResult,
      duplicates: { exactDuplicates: [{ rowIndices: [0, 1] }], identityDuplicates: [] },
    };
    expect(
      describeFinding({ kind: 'exactDuplicate', whyItMatters: '', whatToAsk: '' }, oneExactDuplicate, columnLabels),
    ).toBe('1 group of exact duplicate rows was found, 2 rows in total.');

    const oneIdentityDuplicate: AnalysisResult = {
      ...emptyAnalysisResult,
      duplicates: {
        exactDuplicates: [],
        identityDuplicates: [{ name: 'Ines Laurent', customerIds: ['CUST-1', 'CUST-2'], rowIndices: [0, 1] }],
      },
    };
    expect(
      describeFinding(
        { kind: 'identityDuplicate', whyItMatters: '', whatToAsk: '' },
        oneIdentityDuplicate,
        columnLabels,
      ),
    ).toBe('1 customer appears under more than one customer ID.');

    const oneCategoricalGroup: AnalysisResult = {
      ...emptyAnalysisResult,
      formats: {
        dateFindings: [],
        categoricalFindings: [
          { column: 'prod_cat', variantGroups: [{ rawValues: ['A', 'a'], rowIndices: [0] }] },
        ],
      },
    };
    expect(
      describeFinding(
        { kind: 'categoricalVariant', column: 'prod_cat', whyItMatters: '', whatToAsk: '' },
        oneCategoricalGroup,
        columnLabels,
      ),
    ).toBe('Product Category has 1 group of inconsistent spelling or casing.');
  });

  it('describes a dateFormat finding with the translated column label', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      formats: {
        dateFindings: [
          {
            column: 'order_dt',
            formatsSeen: [
              { format: 'YYYY-MM-DD', rowIndices: [0] },
              { format: 'MM/DD/YYYY', rowIndices: [1] },
            ],
          },
        ],
        categoricalFindings: [],
      },
    };
    const finding: FindingNarrative = { kind: 'dateFormat', column: 'order_dt', whyItMatters: '', whatToAsk: '' };

    expect(describeFinding(finding, analysisResult, columnLabels)).toBe(
      'Order Date has values recorded in 2 different date formats.',
    );
  });
});

describe('whereCaption', () => {
  it('converts 0-based row indices to 1-based CSV line numbers (+2 for the header)', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      nulls: { totalRows: 10, columns: [{ column: 'cust_email', nullCount: 1, affectedRowIndices: [0] }] },
    };
    const finding: FindingNarrative = { kind: 'null', column: 'cust_email', whyItMatters: '', whatToAsk: '' };

    expect(whereCaption(finding, analysisResult, columnLabels)).toBe('Affects rows 2 · column: Customer Email');
  });

  it('shows the first 3 rows plus a remaining count when there are more', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      nulls: {
        totalRows: 50,
        columns: [{ column: 'cust_email', nullCount: 5, affectedRowIndices: [10, 45, 201, 5, 300] }],
      },
    };
    const finding: FindingNarrative = { kind: 'null', column: 'cust_email', whyItMatters: '', whatToAsk: '' };

    expect(whereCaption(finding, analysisResult, columnLabels)).toBe(
      'Affects rows 7, 12, 47 (+2 more) · column: Customer Email',
    );
  });

  it('omits the column suffix for exactDuplicate (no single column)', () => {
    const analysisResult: AnalysisResult = {
      ...emptyAnalysisResult,
      duplicates: { exactDuplicates: [{ rowIndices: [0, 1] }], identityDuplicates: [] },
    };
    const finding: FindingNarrative = { kind: 'exactDuplicate', whyItMatters: '', whatToAsk: '' };

    expect(whereCaption(finding, analysisResult, columnLabels)).toBe('Affects rows 2, 3');
  });
});
