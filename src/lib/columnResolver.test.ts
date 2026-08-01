import { describe, expect, it } from 'vitest';
import { resolveCustomerIdColumn, resolveNameColumn } from './columnResolver';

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
