import { describe, expect, it } from 'vitest';
import { labelColumns } from './columnLabels';

describe('labelColumns', () => {
  it('resolves a known abbreviation with zero inference (unit_price)', () => {
    const [result] = labelColumns(['unit_price']);

    expect(result).toEqual({ column: 'unit_price', label: 'Unit Price', resolved: true });
  });

  it('falls back sensibly for an unresolved token (cust_seg_cd, real Lakeside case)', () => {
    const [result] = labelColumns(['cust_seg_cd']);

    expect(result.label).toBe('Customer Seg Code');
    expect(result.resolved).toBe(false);
  });

  it('handles a column with no separator (single token, real Lakeside "qty")', () => {
    const [result] = labelColumns(['qty']);

    expect(result).toEqual({ column: 'qty', label: 'Quantity', resolved: true });
  });
});
