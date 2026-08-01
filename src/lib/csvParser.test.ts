import { describe, expect, it } from 'vitest';
import { parseCSV } from './csvParser';

describe('parseCSV', () => {
  it('keeps a comma inside a quoted field as part of the value', () => {
    const csv =
      'order_id,order_dt,cust_name\n' +
      'ORD-50276,"Mar 24, 2024",Ines Laurent\n';

    const rows = parseCSV(csv);

    expect(rows).toEqual([
      { order_id: 'ORD-50276', order_dt: 'Mar 24, 2024', cust_name: 'Ines Laurent' },
    ]);
  });

  it('pads a row with a missing trailing column', () => {
    const csv = 'order_id,cust_name,ord_status\nORD-1,Hugo Novak\n';

    const rows = parseCSV(csv);

    expect(rows).toEqual([
      { order_id: 'ORD-1', cust_name: 'Hugo Novak', ord_status: '' },
    ]);
  });

  it('parses a CSV with a completely different column set than Lakeside\'s', () => {
    const csv = 'sku,warehouse,units_on_hand\nWH-1,East,120\nWH-2,West,45\n';

    const rows = parseCSV(csv);

    expect(rows).toEqual([
      { sku: 'WH-1', warehouse: 'East', units_on_hand: '120' },
      { sku: 'WH-2', warehouse: 'West', units_on_hand: '45' },
    ]);
  });

  it('rejects an empty file', () => {
    expect(() => parseCSV('')).toThrow(/empty/i);
    expect(() => parseCSV('   \n  \n')).toThrow(/empty/i);
  });

  it('rejects a file with no header row', () => {
    expect(() => parseCSV(',,,\nORD-1,Hugo Novak,,\n')).toThrow(/header/i);
  });

  it('rejects a file with only one column (not actually tabular, e.g. a text/JSON/Markdown file)', () => {
    const text = 'This is just a random text file.\nWith multiple lines.\nNo commas here.\n';

    expect(() => parseCSV(text)).toThrow(/one column/i);
  });

  it('rejects a file with an unterminated quoted field', () => {
    const csv = 'order_id,cust_name\nORD-1,"Hugo Novak\n';

    expect(() => parseCSV(csv)).toThrow(/quote/i);
  });

  it('strips a leading UTF-8 BOM from the header row', () => {
    const csv = '﻿order_id,cust_name\nORD-1,Hugo Novak\n';

    const rows = parseCSV(csv);

    expect(Object.keys(rows[0])).toEqual(['order_id', 'cust_name']);
  });

  it('suffixes a repeated header instead of overwriting the earlier column', () => {
    const csv = 'order_id,notes,notes\nORD-1,shipped late,called client\n';

    const rows = parseCSV(csv);

    expect(rows).toEqual([
      { order_id: 'ORD-1', notes: 'shipped late', notes_1: 'called client' },
    ]);
  });
});
