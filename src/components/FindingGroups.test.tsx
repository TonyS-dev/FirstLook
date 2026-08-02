// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FindingGroups } from './FindingGroups';
import type { AnalysisResult, ColumnLabel, FindingNarrative } from '../types';

const analysisResult: AnalysisResult = {
  nulls: {
    totalRows: 100,
    columns: [
      { column: 'cust_email', nullCount: 40, affectedRowIndices: [0] },
      { column: 'unit_price', nullCount: 5, affectedRowIndices: [1] },
    ],
  },
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
  formats: {
    dateFindings: [],
    categoricalFindings: [
      { column: 'prod_cat', variantGroups: [{ rawValues: ['A', 'a'], rowIndices: [2] }] },
    ],
  },
};

const columnLabels: ColumnLabel[] = [
  { column: 'cust_email', label: 'Customer Email', resolved: true },
  { column: 'unit_price', label: 'Unit Price', resolved: true },
  { column: 'prod_cat', label: 'Product Category', resolved: true },
];

const narratives: FindingNarrative[] = [
  { kind: 'null', column: 'cust_email', whyItMatters: 'why-email', whatToAsk: 'ask-email' },
  { kind: 'null', column: 'unit_price', whyItMatters: 'why-price', whatToAsk: 'ask-price' },
  { kind: 'categoricalVariant', column: 'prod_cat', whyItMatters: 'why-cat', whatToAsk: 'ask-cat' },
];

describe('FindingGroups', () => {
  it('groups findings by kind with a count, collapsed by default', () => {
    render(
      <FindingGroups
        narratives={narratives}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['unit_price'])}
        isPrinting={false}
      />,
    );

    expect(screen.getByText('Missing values')).toBeInTheDocument();
    expect(screen.getByText('Inconsistent categories')).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
    expect(screen.queryByText('why-email')).not.toBeInTheDocument();
  });

  it('breaks down a mixed-severity group\'s count instead of showing a bare total', () => {
    // unit_price is numeric (critical), cust_email is not (warning): the
    // "Missing values" group is a real mix, so its collapsed count should
    // say so rather than reading as "2 equally severe issues".
    render(
      <FindingGroups
        narratives={narratives}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['unit_price'])}
        isPrinting={false}
      />,
    );

    expect(screen.getByText('(1 critical, 1 warning)')).toBeInTheDocument();
  });

  it('shows a plain count for a uniform-severity group', () => {
    const allWarningNarratives: FindingNarrative[] = [
      { kind: 'null', column: 'cust_email', whyItMatters: 'why-email', whatToAsk: 'ask-email' },
    ];
    const allWarningAnalysisResult: AnalysisResult = {
      ...analysisResult,
      nulls: { totalRows: 100, columns: [{ column: 'cust_email', nullCount: 40, affectedRowIndices: [0] }] },
    };

    render(
      <FindingGroups
        narratives={allWarningNarratives}
        analysisResult={allWarningAnalysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set()}
        isPrinting={false}
      />,
    );

    expect(screen.getByText('(1)')).toBeInTheDocument();
  });

  it('reveals a group\'s findings when its trigger is expanded', async () => {
    const user = userEvent.setup();
    render(
      <FindingGroups
        narratives={narratives}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['unit_price'])}
        isPrinting={false}
      />,
    );

    await user.click(screen.getByText('Missing values'));

    expect(screen.getByText('why-email')).toBeInTheDocument();
    expect(screen.getByText('why-price')).toBeInTheDocument();
  });

  it('orders the group containing a critical finding before warning-only groups', () => {
    const { container } = render(
      <FindingGroups
        narratives={narratives}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['unit_price'])}
        isPrinting={false}
      />,
    );

    const html = container.innerHTML;
    expect(html.indexOf('Missing values')).toBeLessThan(html.indexOf('Inconsistent categories'));
  });

  it('renders nothing when there are no findings', () => {
    const { container } = render(
      <FindingGroups
        narratives={[]}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set()}
        isPrinting={false}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders every group already expanded, with no accordion, while printing', () => {
    render(
      <FindingGroups
        narratives={narratives}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['unit_price'])}
        isPrinting
      />,
    );

    expect(screen.getByText('why-email')).toBeVisible();
    expect(screen.getByText('why-price')).toBeVisible();
    expect(screen.getByText('why-cat')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
