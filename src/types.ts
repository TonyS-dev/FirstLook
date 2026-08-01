// Shared types, grows across tasks 2-5 (ParsedRow, NullReport,
// DuplicateReport, FormatReport, AnalysisResult). See openspec/tasks.md.

/** One CSV row, keyed by raw header text. No schema assumed. */
export type ParsedRow = Record<string, string>;
