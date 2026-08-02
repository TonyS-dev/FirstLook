import { getColumnLabel } from './columnLabels';
import type { AnalysisResult, ColumnLabel, FindingKey, FindingNarrative } from '../types';

export type Severity = 'critical' | 'warning' | 'ok';

function pluralize(count: number, singular: string, plural: string = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

// identityDuplicate and exactDuplicate both distort whatever is counted or
// summed downstream (double-billed customers, inflated order/revenue
// totals) regardless of which columns are involved, so they're always
// critical. A null in a numeric-shaped column (see columnResolver.ts's
// resolveNumericColumns) breaks whatever calculation depends on it, so it's
// treated the same way. "Numeric column" is a schema-agnostic proxy for
// "financially load-bearing column", not a precise one: csat_score (a 1-5
// rating, not money) also matches. That's a conscious trade-off, documented
// in NOTES.md, over hardcoding this sample CSV's specific financial column
// names, which would silently stop distinguishing anything on a different
// CSV.
export function getFindingSeverity(
  finding: FindingKey,
  numericColumns: Set<string>,
): 'critical' | 'warning' {
  switch (finding.kind) {
    case 'identityDuplicate':
    case 'exactDuplicate':
      return 'critical';
    case 'null':
      return numericColumns.has(finding.column) ? 'critical' : 'warning';
    case 'dateFormat':
    case 'categoricalVariant':
      return 'warning';
  }
}

export const FINDING_KIND_LABEL: Record<FindingNarrative['kind'], string> = {
  null: 'Missing values',
  exactDuplicate: 'Exact duplicate rows',
  identityDuplicate: 'Identity conflicts',
  dateFormat: 'Date format inconsistencies',
  categoricalVariant: 'Inconsistent categories',
};

export type FindingGroupSummary = {
  kind: FindingNarrative['kind'];
  items: FindingNarrative[];
  criticalCount: number;
  warningCount: number;
};

// Shared by FindingGroups.tsx (the collapsed accordion headers) and the
// sidebar severity chart: both need "how many critical vs warning findings
// per kind", computed once here instead of twice.
export function groupFindingsBySeverity(
  narratives: FindingNarrative[],
  numericColumns: Set<string>,
): FindingGroupSummary[] {
  const itemsByKind = new Map<FindingNarrative['kind'], FindingNarrative[]>();
  for (const narrative of narratives) {
    const existing = itemsByKind.get(narrative.kind) ?? [];
    existing.push(narrative);
    itemsByKind.set(narrative.kind, existing);
  }

  return [...itemsByKind.entries()].map(([kind, items]) => {
    const criticalCount = items.filter((item) => getFindingSeverity(item, numericColumns) === 'critical').length;
    return { kind, items, criticalCount, warningCount: items.length - criticalCount };
  });
}

// Critical always wins: one identity/exact duplicate group or one null in
// a numeric-shaped column (see getFindingSeverity) makes the whole result
// critical, even if every other finding is a mere warning.
export function getOverallSeverity(analysisResult: AnalysisResult, numericColumns: Set<string>): Severity {
  const hasCriticalNull = analysisResult.nulls.columns.some((column) => numericColumns.has(column.column));
  if (
    analysisResult.duplicates.identityDuplicates.length > 0 ||
    analysisResult.duplicates.exactDuplicates.length > 0 ||
    hasCriticalNull
  ) {
    return 'critical';
  }

  const hasAnyFinding =
    analysisResult.nulls.columns.length > 0 ||
    analysisResult.formats.dateFindings.length > 0 ||
    analysisResult.formats.categoricalFindings.length > 0;

  return hasAnyFinding ? 'warning' : 'ok';
}

// The deterministic, code-computed fact behind a finding (e.g. "12 of 500
// rows..."), distinct from whyItMatters/whatToAsk which come from the LLM
// or its fallback templates.
export function describeFinding(
  finding: FindingNarrative,
  analysisResult: AnalysisResult,
  columnLabels: ColumnLabel[],
): string {
  switch (finding.kind) {
    case 'null': {
      const stats = analysisResult.nulls.columns.find((column) => column.column === finding.column);
      const label = getColumnLabel(finding.column, columnLabels);
      return `${stats?.nullCount ?? 0} of ${analysisResult.nulls.totalRows} rows are missing a value in ${label}.`;
    }
    case 'exactDuplicate': {
      const groups = analysisResult.duplicates.exactDuplicates;
      const totalRows = groups.reduce((sum, group) => sum + group.rowIndices.length, 0);
      return `${groups.length} ${pluralize(groups.length, 'group')} of exact duplicate rows ${pluralize(groups.length, 'was', 'were')} found, ${totalRows} rows in total.`;
    }
    case 'identityDuplicate': {
      const groups = analysisResult.duplicates.identityDuplicates;
      return `${groups.length} ${pluralize(groups.length, 'customer', 'customers')} ${pluralize(groups.length, 'appears', 'appear')} under more than one customer ID.`;
    }
    case 'dateFormat': {
      const dateFinding = analysisResult.formats.dateFindings.find((f) => f.column === finding.column);
      const label = getColumnLabel(finding.column, columnLabels);
      return `${label} has values recorded in ${dateFinding?.formatsSeen.length ?? 0} different date formats.`;
    }
    case 'categoricalVariant': {
      const categoricalFinding = analysisResult.formats.categoricalFindings.find(
        (f) => f.column === finding.column,
      );
      const label = getColumnLabel(finding.column, columnLabels);
      const groupCount = categoricalFinding?.variantGroups.length ?? 0;
      return `${label} has ${groupCount} ${pluralize(groupCount, 'group')} of inconsistent spelling or casing.`;
    }
  }
}

const MAX_ROWS_SHOWN = 3;

// +2 accounts for the header row and 1-based line numbering, so "row 12"
// here is the same physical line the consultant lands on opening the
// source CSV in a spreadsheet or text editor, not the 0-based ParsedRow[]
// index the analysis functions use internally.
export function toCsvRowNumbers(rowIndices: number[]): number[] {
  return [...rowIndices].sort((a, b) => a - b).map((i) => i + 2);
}

function formatAffectedRows(rowIndices: number[]): string {
  const csvRows = toCsvRowNumbers(rowIndices);
  const shown = csvRows.slice(0, MAX_ROWS_SHOWN);
  const remaining = csvRows.length - shown.length;
  const suffix = remaining > 0 ? ` (+${remaining} more)` : '';
  return `rows ${shown.join(', ')}${suffix}`;
}

// Builds the "Affects ... rows · column: ..." caption rendered verbatim
// under each FindingCard; a format change here is a user-visible text change.
export function whereCaption(
  finding: FindingNarrative,
  analysisResult: AnalysisResult,
  columnLabels: ColumnLabel[],
): string {
  switch (finding.kind) {
    case 'null': {
      const stats = analysisResult.nulls.columns.find((column) => column.column === finding.column);
      const label = getColumnLabel(finding.column, columnLabels);
      return `Affects ${formatAffectedRows(stats?.affectedRowIndices ?? [])} · column: ${label}`;
    }
    case 'exactDuplicate': {
      const allRows = analysisResult.duplicates.exactDuplicates.flatMap((group) => group.rowIndices);
      return `Affects ${formatAffectedRows(allRows)}`;
    }
    case 'identityDuplicate': {
      const allRows = analysisResult.duplicates.identityDuplicates.flatMap((group) => group.rowIndices);
      return `Affects ${formatAffectedRows(allRows)}`;
    }
    case 'dateFormat': {
      const dateFinding = analysisResult.formats.dateFindings.find((f) => f.column === finding.column);
      const allRows = dateFinding?.formatsSeen.flatMap((f) => f.rowIndices) ?? [];
      const label = getColumnLabel(finding.column, columnLabels);
      return `Affects ${formatAffectedRows(allRows)} · column: ${label}`;
    }
    case 'categoricalVariant': {
      const categoricalFinding = analysisResult.formats.categoricalFindings.find(
        (f) => f.column === finding.column,
      );
      const allRows = categoricalFinding?.variantGroups.flatMap((group) => group.rowIndices) ?? [];
      const label = getColumnLabel(finding.column, columnLabels);
      return `Affects ${formatAffectedRows(allRows)} · column: ${label}`;
    }
  }
}
