import type { ParsedRow } from '../types';

// Finds which header in an arbitrary CSV plays a given semantic role
// (customer name, customer ID, ...), so analysis functions never assume
// Lakeside's exact column names. A strict pattern is tried first (scoped
// to "customer"/"client"); name resolution falls back to any column
// that merely mentions "name" if no customer-scoped one exists. ID
// resolution has no such fallback: a generic "id" column (order_id,
// prod_id) is not a customer identifier and using it would produce
// meaningless identity conflicts.
const CUSTOMER_NAME_PATTERN = /(cust(omer)?|client)[-_ ]?name/i;
const NAME_PATTERN = /name/i;
const CUSTOMER_ID_PATTERN = /(cust(omer)?|client)[-_ ]?id/i;

export function resolveNameColumn(headers: string[]): string | null {
  return (
    headers.find((header) => CUSTOMER_NAME_PATTERN.test(header)) ??
    headers.find((header) => NAME_PATTERN.test(header)) ??
    null
  );
}

export function resolveCustomerIdColumn(headers: string[]): string | null {
  return headers.find((header) => CUSTOMER_ID_PATTERN.test(header)) ?? null;
}

// Date and categorical columns are identified by the SHAPE of their
// values, not the header name. A header can be named anything
// ("order_dt", "date", "fecha_pedido"); the shape of what's actually in
// the column is a far more reliable signal across arbitrary CSVs.
const DATE_FORMAT_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: 'YYYY-MM-DD', pattern: /^\d{4}-\d{2}-\d{2}$/ },
  { label: 'YYYY-MM-DD HH:MM:SS', pattern: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/ },
  { label: 'MM/DD/YYYY', pattern: /^\d{1,2}\/\d{1,2}\/\d{4}$/ },
  { label: 'DD-MM-YYYY', pattern: /^\d{2}-\d{2}-\d{4}$/ },
  { label: 'Mon D, YYYY', pattern: /^[A-Za-z]{3} \d{1,2}, \d{4}$/ },
  { label: 'Unix timestamp', pattern: /^\d{10}$/ },
];

export function classifyDateFormat(value: string): string | null {
  const trimmed = value.trim();
  return DATE_FORMAT_PATTERNS.find(({ pattern }) => pattern.test(trimmed))?.label ?? null;
}

// Verified against all 22 columns of the real sample CSV: order_dt and
// ship_dt match at 100%, every other column matches at 0%, so this
// threshold has wide margin, not a borderline cutoff.
const DATE_COLUMN_MATCH_RATIO = 0.8;

export function resolveDateColumns(rows: ParsedRow[]): string[] {
  if (rows.length === 0) {
    return [];
  }

  return Object.keys(rows[0]).filter((header) => {
    const values = rows.map((row) => row[header]).filter((value) => value.trim() !== '');
    if (values.length === 0) {
      return false;
    }
    const matches = values.filter((value) => classifyDateFormat(value) !== null).length;
    return matches / values.length >= DATE_COLUMN_MATCH_RATIO;
  });
}

// Verified against the real sample CSV: every genuinely categorical
// column tops out at 30 unique values (prod_cat); every free-text,
// numeric, or identifier column runs into the hundreds or more.
const CATEGORICAL_MAX_UNIQUE_VALUES = 30;

export function resolveCategoricalColumns(rows: ParsedRow[]): string[] {
  if (rows.length === 0) {
    return [];
  }

  return Object.keys(rows[0]).filter((header) => {
    const values = rows.map((row) => row[header]).filter((value) => value.trim() !== '');
    if (values.length === 0) {
      return false;
    }
    const uniqueValues = new Set(values.map((value) => value.trim().toLowerCase()));
    return uniqueValues.size <= CATEGORICAL_MAX_UNIQUE_VALUES;
  });
}

// A trailing '%' is allowed (disc_pct's "5%") without treating alphanumeric
// identifiers as numeric. Verified against the real sample CSV: qty/
// unit_price/disc_pct/line_total/csat_score cluster at 0.95-1.00, the
// closest non-numeric column (ship_postal, mixed US/Canada postal codes)
// only reaches 0.73, a wide enough gap for a 0.8 threshold.
const NUMERIC_VALUE_PATTERN = /^-?\d+(\.\d+)?%?$/;
const NUMERIC_COLUMN_MATCH_RATIO = 0.8;

export function resolveNumericColumns(rows: ParsedRow[]): string[] {
  if (rows.length === 0) {
    return [];
  }

  return Object.keys(rows[0]).filter((header) => {
    const values = rows.map((row) => row[header]).filter((value) => value.trim() !== '');
    if (values.length === 0) {
      return false;
    }
    const matches = values.filter((value) => NUMERIC_VALUE_PATTERN.test(value.trim())).length;
    return matches / values.length >= NUMERIC_COLUMN_MATCH_RATIO;
  });
}
