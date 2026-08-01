import Papa from 'papaparse';
import type { ParsedRow } from '../types';

// Papaparse reports a ragged row (too few/too many fields) as a
// non-fatal entry in `errors[]`; that's the "tolerant of arbitrary
// columns" behavior we want, not something to reject. An unterminated
// quoted field is the one case that means the file itself is broken.
const FATAL_ERROR_TYPES = new Set(['Quotes']);

/**
 * Parses CSV text into rows keyed by the raw header text, with no
 * assumption about which or how many columns are present. Delegates the
 * CSV mechanics (quoting, escaping, BOM, ragged rows, duplicate header
 * renaming) to Papaparse; this wrapper only decides what counts as a
 * fatal parse failure for this app and normalizes the result to
 * `ParsedRow[]`.
 *
 * Throws on: an empty file, a header row with no non-empty field, or an
 * unterminated quoted field.
 */
export function parseCSV(csvText: string): ParsedRow[] {
  if (csvText.trim() === '') {
    throw new Error('Invalid CSV: the file is empty.');
  }

  const result = Papa.parse<ParsedRow>(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
  });

  const fatalError = result.errors.find((error) => FATAL_ERROR_TYPES.has(error.type));
  if (fatalError) {
    throw new Error(`Invalid CSV: ${fatalError.message}.`);
  }

  const headers = result.meta.fields ?? [];

  // Papaparse already renamed duplicate/blank headers by this point
  // (e.g. "" -> "_1"), so checking `headers` directly would never see a
  // blank name. `renamedHeaders` maps the renamed key back to what was
  // actually in the file.
  const isBlankHeader = (header: string) =>
    (result.meta.renamedHeaders?.[header] ?? header).trim() === '';

  if (headers.length === 0 || headers.every(isBlankHeader)) {
    throw new Error('Invalid CSV: no header row was found.');
  }

  return result.data.map((row) => {
    const record: ParsedRow = {};
    headers.forEach((header) => {
      record[header] = row[header] ?? '';
    });
    return record;
  });
}
