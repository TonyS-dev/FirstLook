import type {
  ColumnNullStats,
  DuplicateReport,
  ExactDuplicateGroup,
  IdentityDuplicateGroup,
  NullReport,
  ParsedRow,
} from '../types';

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

// A field value can legitimately contain a space or a comma, so joining
// on either could make two different rows collide on the same key.
// U+0000 can't appear in parsed CSV text, so it's a safe separator.
const ROW_KEY_SEPARATOR = String.fromCharCode(0);

function detectExactDuplicates(rows: ParsedRow[]): ExactDuplicateGroup[] {
  const rowIndicesByKey = new Map<string, number[]>();

  rows.forEach((row, rowIndex) => {
    const key = Object.values(row).join(ROW_KEY_SEPARATOR);
    const indices = rowIndicesByKey.get(key) ?? [];
    indices.push(rowIndex);
    rowIndicesByKey.set(key, indices);
  });

  return [...rowIndicesByKey.values()]
    .filter((rowIndices) => rowIndices.length > 1)
    .map((rowIndices) => ({ rowIndices }));
}

type IdentityGroupAccumulator = {
  name: string;
  ids: Set<string>;
  rowIndices: number[];
};

function detectIdentityDuplicates(
  rows: ParsedRow[],
  nameColumn: string,
  idColumn: string,
): IdentityDuplicateGroup[] {
  const groupsByNormalizedName = new Map<string, IdentityGroupAccumulator>();

  rows.forEach((row, rowIndex) => {
    const name = (row[nameColumn] ?? '').trim();
    const id = (row[idColumn] ?? '').trim();
    if (name === '' || id === '') {
      return;
    }

    const key = name.toLowerCase();
    const group = groupsByNormalizedName.get(key) ?? {
      name,
      ids: new Set<string>(),
      rowIndices: [],
    };
    group.ids.add(id);
    group.rowIndices.push(rowIndex);
    groupsByNormalizedName.set(key, group);
  });

  return [...groupsByNormalizedName.values()]
    .filter((group) => group.ids.size > 1)
    .map((group) => ({
      name: group.name,
      customerIds: [...group.ids],
      rowIndices: group.rowIndices,
    }));
}

/**
 * `nameColumn`/`idColumn` come pre-resolved (see columnResolver.ts) so
 * this function never assumes Lakeside's column names. If either is
 * null, an identity check isn't possible; exact-row duplicates are
 * unaffected since they compare every column regardless of its name.
 */
export function detectDuplicateIdentities(
  rows: ParsedRow[],
  nameColumn: string | null,
  idColumn: string | null,
): DuplicateReport {
  const exactDuplicates = detectExactDuplicates(rows);

  if (nameColumn === null || idColumn === null) {
    return { exactDuplicates, identityDuplicates: [] };
  }

  return {
    exactDuplicates,
    identityDuplicates: detectIdentityDuplicates(rows, nameColumn, idColumn),
  };
}
