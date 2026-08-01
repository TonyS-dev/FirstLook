import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { parseCSV } from './csvParser';
import { detectNulls } from './analysis';

const sampleCsv = readFileSync(
  new URL('../../data/lakeside_orders_sample.csv', import.meta.url),
  'utf-8',
);
const sampleRows = parseCSV(sampleCsv);

describe('detectNulls', () => {
  it('counts a blank value as null (cust_name, real row 6)', () => {
    const report = detectNulls(sampleRows);
    const custName = report.columns.find((c) => c.column === 'cust_name');

    expect(custName?.nullCount).toBe(53);
    expect(custName?.affectedRowIndices).toContain(6);
  });

  it('counts a sentinel value as null (csat_score "n/a", real row 42)', () => {
    const report = detectNulls(sampleRows);
    const csatScore = report.columns.find((c) => c.column === 'csat_score');

    expect(csatScore?.nullCount).toBe(161);
    expect(csatScore?.affectedRowIndices).toContain(42);
  });

  it('excludes a column with zero nulls (order_id)', () => {
    const report = detectNulls(sampleRows);

    expect(report.columns.some((c) => c.column === 'order_id')).toBe(false);
  });

  it('reports the total row count', () => {
    const report = detectNulls(sampleRows);

    expect(report.totalRows).toBe(1182);
  });
});
