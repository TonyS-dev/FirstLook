import { classifyDateFormat, resolveCategoricalColumns, resolveDateColumns } from './columnResolver';
import type {
  CategoricalVariantFinding,
  ColumnNullStats,
  DateFormatFinding,
  DuplicateReport,
  ExactDuplicateGroup,
  FormatReport,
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

// Flags every occurrence of a null-sentinel value (see NULL_SENTINELS above)
// and groups the affected row indices per column.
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

function detectDateFormatFindings(rows: ParsedRow[], dateColumns: string[]): DateFormatFinding[] {
  const findings: DateFormatFinding[] = [];

  for (const column of dateColumns) {
    const rowIndicesByFormat = new Map<string, number[]>();

    rows.forEach((row, rowIndex) => {
      const value = row[column] ?? '';
      const format = classifyDateFormat(value);
      if (format === null) {
        return;
      }
      const indices = rowIndicesByFormat.get(format) ?? [];
      indices.push(rowIndex);
      rowIndicesByFormat.set(format, indices);
    });

    if (rowIndicesByFormat.size > 1) {
      findings.push({
        column,
        formatsSeen: [...rowIndicesByFormat.entries()].map(([format, rowIndices]) => ({
          format,
          rowIndices,
        })),
      });
    }
  }

  return findings;
}

// "-", "_", and repeated spaces all treat the same category as if it
// were spelled differently. Spelling/abbreviation variants ("cancelled"
// vs "canceled", "CA" vs "Canada") are a different problem and are
// deliberately NOT normalized away here, see CategoricalVariantFinding.
function normalizeForVariantGrouping(value: string): string {
  return value.trim().toLowerCase().replace(/[-_\s]+/g, ' ');
}

function detectCategoricalVariantFindings(
  rows: ParsedRow[],
  categoricalColumns: string[],
): CategoricalVariantFinding[] {
  const findings: CategoricalVariantFinding[] = [];

  for (const column of categoricalColumns) {
    const groupsByNormalizedValue = new Map<string, { rawValues: Set<string>; rowIndices: number[] }>();

    rows.forEach((row, rowIndex) => {
      const value = (row[column] ?? '').trim();
      if (value === '') {
        return;
      }

      const key = normalizeForVariantGrouping(value);
      const group = groupsByNormalizedValue.get(key) ?? {
        rawValues: new Set<string>(),
        rowIndices: [],
      };
      group.rawValues.add(value);
      group.rowIndices.push(rowIndex);
      groupsByNormalizedValue.set(key, group);
    });

    const variantGroups = [...groupsByNormalizedValue.values()]
      .filter((group) => group.rawValues.size > 1)
      .map((group) => ({
        rawValues: [...group.rawValues],
        rowIndices: group.rowIndices,
      }));

    if (variantGroups.length > 0) {
      findings.push({ column, variantGroups });
    }
  }

  return findings;
}

/**
 * Date and categorical columns are identified by value shape, not
 * header name (see columnResolver.ts). A column already recognized as a
 * date is excluded from the categorical check so it's never reported
 * under both.
 */
export function detectFormatInconsistencies(rows: ParsedRow[]): FormatReport {
  const dateColumns = resolveDateColumns(rows);
  const categoricalColumns = resolveCategoricalColumns(rows).filter(
    (column) => !dateColumns.includes(column),
  );

  return {
    dateFindings: detectDateFormatFindings(rows, dateColumns),
    categoricalFindings: detectCategoricalVariantFindings(rows, categoricalColumns),
  };
}
