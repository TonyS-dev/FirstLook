// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FindingCard } from './FindingCard';
import type { AnalysisResult, ColumnLabel, FindingNarrative } from '../types';

const analysisResult: AnalysisResult = {
  nulls: {
    totalRows: 100,
    columns: [{ column: 'cust_email', nullCount: 40, affectedRowIndices: [0, 1] }],
  },
  duplicates: { exactDuplicates: [], identityDuplicates: [] },
  formats: { dateFindings: [], categoricalFindings: [] },
};

const columnLabels: ColumnLabel[] = [{ column: 'cust_email', label: 'Customer Email', resolved: true }];

describe('FindingCard', () => {
  it('renders the three-part structure: what we found, why it matters, what to ask', () => {
    const narrative: FindingNarrative = {
      kind: 'null',
      column: 'cust_email',
      whyItMatters: "We won't be able to reach these customers for follow-up.",
      whatToAsk: 'Is contact info collected consistently at every point of sale?',
    };

    render(
      <FindingCard
        narrative={narrative}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set()}
      />,
    );

    expect(screen.getByText('40 of 100 rows are missing a value in Customer Email.')).toBeInTheDocument();
    expect(screen.getByText("We won't be able to reach these customers for follow-up.")).toBeInTheDocument();
    expect(
      screen.getByText('Is contact info collected consistently at every point of sale?'),
    ).toBeInTheDocument();
  });

  it('renders the Where caption with translated column and row numbers', () => {
    const narrative: FindingNarrative = {
      kind: 'null',
      column: 'cust_email',
      whyItMatters: 'x',
      whatToAsk: 'y',
    };

    render(
      <FindingCard
        narrative={narrative}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set()}
      />,
    );

    expect(screen.getByText('Affects rows 2, 3 · column: Customer Email')).toBeInTheDocument();
  });

  it('shows Critical as a visible label when the affected column is numeric', () => {
    const narrative: FindingNarrative = {
      kind: 'null',
      column: 'cust_email',
      whyItMatters: 'x',
      whatToAsk: 'y',
    };

    render(
      <FindingCard
        narrative={narrative}
        analysisResult={analysisResult}
        columnLabels={columnLabels}
        numericColumns={new Set(['cust_email'])}
      />,
    );

    expect(screen.getByText('Critical')).toBeInTheDocument();
  });
});
