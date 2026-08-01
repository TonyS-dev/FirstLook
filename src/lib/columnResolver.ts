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
