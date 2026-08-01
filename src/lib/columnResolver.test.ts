import { describe, expect, it } from 'vitest';
import {
  classifyDateFormat,
  resolveCategoricalColumns,
  resolveCustomerIdColumn,
  resolveDateColumns,
  resolveNameColumn,
  resolveNumericColumns,
} from './columnResolver';
import type { ParsedRow } from '../types';

function rowsOf(headers: string[], values: string[][]): ParsedRow[] {
  return values.map((rowValues) =>
    Object.fromEntries(headers.map((header, i) => [header, rowValues[i]])),
  );
}

describe('resolveNameColumn', () => {
  it('resolves Lakeside-style headers', () => {
    expect(resolveNameColumn(['order_id', 'cust_name', 'cust_id'])).toBe('cust_name');
  });

  it('resolves a differently-named customer name column', () => {
    expect(resolveNameColumn(['customer_name', 'client-id'])).toBe('customer_name');
  });

  it('falls back to a generic "name" column with no customer/client prefix', () => {
    expect(resolveNameColumn(['full_name', 'age'])).toBe('full_name');
  });

  it('returns null when no column looks like a name', () => {
    expect(resolveNameColumn(['sku', 'warehouse', 'units_on_hand'])).toBeNull();
  });
});

describe('resolveCustomerIdColumn', () => {
  it('resolves Lakeside-style headers', () => {
    expect(resolveCustomerIdColumn(['order_id', 'cust_name', 'cust_id'])).toBe('cust_id');
  });

  it('resolves a differently-named customer ID column', () => {
    expect(resolveCustomerIdColumn(['customer_name', 'client-id'])).toBe('client-id');
  });

  it('does not fall back to an unrelated id-like column (order_id)', () => {
    expect(resolveCustomerIdColumn(['order_id', 'prod_id', 'full_name'])).toBeNull();
  });
});

describe('classifyDateFormat', () => {
  it('recognizes the formats real order_dt values use', () => {
    expect(classifyDateFormat('2024-03-22')).toBe('YYYY-MM-DD');
    expect(classifyDateFormat('2024-07-22 08:23:00')).toBe('YYYY-MM-DD HH:MM:SS');
    expect(classifyDateFormat('12/18/2024')).toBe('MM/DD/YYYY');
    expect(classifyDateFormat('30-09-2024')).toBe('DD-MM-YYYY');
    expect(classifyDateFormat('Mar 24, 2024')).toBe('Mon D, YYYY');
    expect(classifyDateFormat('1741735020')).toBe('Unix timestamp');
  });

  it('returns null for a value that is not a recognized date shape', () => {
    expect(classifyDateFormat('SKU-1751')).toBeNull();
  });
});

describe('resolveDateColumns', () => {
  it('resolves a column whose values are all recognized date shapes', () => {
    const rows = rowsOf(
      ['order_dt', 'prod_sku'],
      [
        ['2024-03-22', 'SKU-1751'],
        ['Mar 24, 2024', 'SKU-1216'],
      ],
    );

    expect(resolveDateColumns(rows)).toEqual(['order_dt']);
  });

  it('does not resolve a column of non-date values', () => {
    const rows = rowsOf(['prod_sku'], [['SKU-1751'], ['SKU-1216']]);

    expect(resolveDateColumns(rows)).toEqual([]);
  });
});

describe('resolveCategoricalColumns', () => {
  it('resolves a low-cardinality column', () => {
    const rows = rowsOf(
      ['chnl', 'order_id'],
      [
        ['web', 'ORD-1'],
        ['store', 'ORD-2'],
        ['web', 'ORD-3'],
      ],
    );

    expect(resolveCategoricalColumns(rows)).toContain('chnl');
  });

  it('does not resolve a high-cardinality column (order_id, every value unique)', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({
      chnl: i % 2 === 0 ? 'web' : 'store',
      order_id: `ORD-${i}`,
    }));

    expect(resolveCategoricalColumns(rows)).toEqual(['chnl']);
  });
});

describe('resolveNumericColumns', () => {
  it('resolves a plain numeric column', () => {
    const rows = rowsOf(['unit_price', 'prod_sku'], [
      ['46.6', 'SKU-1751'],
      ['12', 'SKU-1216'],
    ]);

    expect(resolveNumericColumns(rows)).toEqual(['unit_price']);
  });

  it('resolves a numeric column with a trailing percent sign (disc_pct)', () => {
    const rows = rowsOf(['disc_pct'], [['5%'], ['0%'], ['12.5%']]);

    expect(resolveNumericColumns(rows)).toEqual(['disc_pct']);
  });

  it('does not resolve a mixed alphanumeric column (postal codes, some purely numeric)', () => {
    const rows = rowsOf(['ship_postal'], [['V9A 3E2'], ['90210'], ['M4B 1B3'], ['K1A 0B1']]);

    expect(resolveNumericColumns(rows)).toEqual([]);
  });

  it('does not resolve a free-text column', () => {
    const rows = rowsOf(['svc_notes'], [['Order placed in store'], ['Tracking confusion']]);

    expect(resolveNumericColumns(rows)).toEqual([]);
  });
});
