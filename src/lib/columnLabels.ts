import type { ColumnLabel } from '../types';

// Every token this dictionary can label with zero inference: both the
// short abbreviations (cust, dt, sku...) AND the ordinary short words
// that show up in retail/order headers (ship, name, unit, line...).
// Verified against all 22 real Lakeside headers: unit_price, ord_status,
// and ship_country resolve exactly as proposal.md's worked example
// requires, and cust_seg_cd is the one column that doesn't ("seg" has
// no confident expansion without more context), matching that same
// example. A length-only cutoff was tried first and rejected: it
// mislabeled "ship"/"unit"/"name"/"line" as uncertain abbreviations
// just for being short, when they're plain English words.
const KNOWN_TOKENS: Record<string, string> = {
  order: 'Order',
  id: 'ID',
  dt: 'Date',
  ship: 'Ship',
  cust: 'Customer',
  name: 'Name',
  email: 'Email',
  cd: 'Code',
  prod: 'Product',
  sku: 'SKU',
  cat: 'Category',
  qty: 'Quantity',
  unit: 'Unit',
  price: 'Price',
  disc: 'Discount',
  pct: 'Percentage',
  line: 'Line',
  total: 'Total',
  currency: 'Currency',
  chnl: 'Channel',
  pmt: 'Payment',
  method: 'Method',
  ord: 'Order',
  status: 'Status',
  country: 'Country',
  region: 'Region',
  postal: 'Postal',
  csat: 'CSAT',
  score: 'Score',
  svc: 'Service',
  notes: 'Notes',
};

function titleCase(token: string): string {
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

// The one place that resolves "column header" -> "human label" once
// ColumnLabel[] already exists, reused everywhere a translated name is
// needed (fallback narratives, technical detail, finding text) instead of
// each caller re-implementing the same find().
export function getColumnLabel(column: string, columnLabels: ColumnLabel[]): string {
  return columnLabels.find((c) => c.column === column)?.label ?? column;
}

// Splits each header into tokens and translates them via KNOWN_TOKENS.
// `resolved` is false if even one token in the header wasn't recognized,
// since a header is either fully understood or handed to the LLM as a
// whole -- there's no such thing as a partially-confident label.
export function labelColumns(headers: string[]): ColumnLabel[] {
  return headers.map((column) => {
    const tokens = column.split(/[-_\s]+/).filter((token) => token.length > 0);
    let resolved = true;

    const labelTokens = tokens.map((token) => {
      const known = KNOWN_TOKENS[token.toLowerCase()];
      if (known) {
        return known;
      }
      resolved = false;
      return titleCase(token);
    });

    return {
      column,
      label: labelTokens.join(' '),
      resolved,
    };
  });
}
