import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { parseCSV } from './csvParser';
import { detectDuplicateIdentities, detectFormatInconsistencies, detectNulls } from './analysis';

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

describe('detectFormatInconsistencies', () => {
  it('finds a multi-format date column (real order_dt, 6 distinct formats)', () => {
    const report = detectFormatInconsistencies(sampleRows);
    const orderDt = report.dateFindings.find((f) => f.column === 'order_dt');

    expect(orderDt).toBeDefined();
    const formats = orderDt?.formatsSeen.map((f) => f.format).sort();
    expect(formats).toEqual(
      [
        'DD-MM-YYYY',
        'MM/DD/YYYY',
        'Mon D, YYYY',
        'Unix timestamp',
        'YYYY-MM-DD',
        'YYYY-MM-DD HH:MM:SS',
      ].sort(),
    );
  });

  it('excludes a clean date column as contrast (real ship_dt, single format)', () => {
    const report = detectFormatInconsistencies(sampleRows);

    expect(report.dateFindings.some((f) => f.column === 'ship_dt')).toBe(false);
  });

  it('finds a categorical column with casing/separator variants (real chnl)', () => {
    const report = detectFormatInconsistencies(sampleRows);
    const chnl = report.categoricalFindings.find((f) => f.column === 'chnl');

    expect(chnl).toBeDefined();
    const mobileAppGroup = chnl?.variantGroups.find((g) =>
      g.rawValues.includes('mobile_app'),
    );
    expect(mobileAppGroup?.rawValues).toEqual(
      expect.arrayContaining(['Mobile App', 'mobile_app', 'mobile app']),
    );
    const inStoreGroup = chnl?.variantGroups.find((g) => g.rawValues.includes('In-Store'));
    expect(inStoreGroup?.rawValues).toEqual(expect.arrayContaining(['In-Store', 'in store']));
  });
});
