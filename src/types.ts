// Shared types, grows across tasks 2-5 (ParsedRow, NullReport,
// DuplicateReport, FormatReport, AnalysisResult). See openspec/tasks.md.

/** One CSV row, keyed by raw header text. No schema assumed. */
export type ParsedRow = Record<string, string>;

/** Null stats for one column. Only columns with at least one null appear in a NullReport. */
export type ColumnNullStats = {
  column: string;
  nullCount: number;
  /** 0-based indices into the ParsedRow[] passed to detectNulls, not CSV line numbers. */
  affectedRowIndices: number[];
};

export type NullReport = {
  totalRows: number;
  columns: ColumnNullStats[];
};
