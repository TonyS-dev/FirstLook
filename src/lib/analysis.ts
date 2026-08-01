import type { ColumnNullStats, NullReport, ParsedRow } from '../types';

// Values a client export uses in place of a real value. Verified against
// the full sample CSV (all 22 columns): "n/a" is the only one actually
// present, the rest are the common variants proposal.md calls out.
// Trimmed and lowercased before comparison, so " N/A " still matches.
const NULL_SENTINELS = new Set(['n/a', 'na', '-', 'null', 'none']);

function isNullValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized === '' || NULL_SENTINELS.has(normalized);
}

export function detectNulls(rows: ParsedRow[]): NullReport {
  const statsByColumn = new Map<string, ColumnNullStats>();

  rows.forEach((row, rowIndex) => {
    Object.entries(row).forEach(([column, value]) => {
      if (!isNullValue(value)) {
        return;
      }

      const stats = statsByColumn.get(column) ?? {
        column,
        nullCount: 0,
        affectedRowIndices: [],
      };
      stats.nullCount += 1;
      stats.affectedRowIndices.push(rowIndex);
      statsByColumn.set(column, stats);
    });
  });

  return {
    totalRows: rows.length,
    columns: [...statsByColumn.values()],
  };
}
