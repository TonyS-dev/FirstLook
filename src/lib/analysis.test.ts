import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { parseCSV } from './csvParser';
import { detectDuplicateIdentities, detectNulls } from './analysis';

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

describe('detectDuplicateIdentities', () => {
  it('finds an exact-row duplicate (real rows 5 and 116)', () => {
    const report = detectDuplicateIdentities(sampleRows, 'cust_name', 'cust_id');

    expect(report.exactDuplicates).toContainEqual({ rowIndices: [5, 116] });
  });

  it('finds a same-name-different-ID identity conflict (real "Sofia Johnson")', () => {
    const report = detectDuplicateIdentities(sampleRows, 'cust_name', 'cust_id');
    const sofia = report.identityDuplicates.find((g) => g.name === 'Sofia Johnson');

    expect(sofia?.customerIds).toEqual(expect.arrayContaining(['CUST-10307', 'CUST-10270']));
    expect(sofia?.rowIndices).toEqual(expect.arrayContaining([5, 12]));
  });

  it('degrades to no identity findings when a name or ID column cannot be resolved', () => {
    const noName = detectDuplicateIdentities(sampleRows, null, 'cust_id');
    const noId = detectDuplicateIdentities(sampleRows, 'cust_name', null);

    expect(noName.identityDuplicates).toEqual([]);
    expect(noId.identityDuplicates).toEqual([]);
    // Exact-row duplicates don't depend on name/ID columns, so they're unaffected.
    expect(noName.exactDuplicates.length).toBeGreaterThan(0);
  });
});
