import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import { toCsvRowNumbers } from '../lib/findingPresentation';
import { getColumnLabel } from '../lib/columnLabels';
import type { AnalysisResult, ColumnLabel } from '../types';

type TechnicalDetailProps = {
  analysisResult: AnalysisResult;
  columnLabels: ColumnLabel[];
  isPrinting: boolean;
};

function rowList(rowIndices: number[]): string {
  return toCsvRowNumbers(rowIndices).join(', ');
}

const SUBTITLE_CLASS = 'mb-2 text-base font-medium text-foreground';

type TechnicalDetailBodyProps = {
  analysisResult: AnalysisResult;
  columnLabels: ColumnLabel[];
};

// Shared by the on-screen modal and the print-only duplicate below it: same
// facts, same markup, so there's exactly one place that can go stale.
function TechnicalDetailBody({ analysisResult, columnLabels }: TechnicalDetailBodyProps) {
  return (
    <div className="flex flex-col gap-4 text-sm text-muted-foreground">
      {analysisResult.nulls.columns.length > 0 && (
        <div>
          <p className={SUBTITLE_CLASS}>Missing values</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysisResult.nulls.columns.map((column) => (
              <li key={column.column}>
                <strong className="font-medium text-foreground">{getColumnLabel(column.column, columnLabels)}</strong>:{' '}
                {column.nullCount} missing, rows {rowList(column.affectedRowIndices)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysisResult.duplicates.exactDuplicates.length > 0 && (
        <div>
          <p className={SUBTITLE_CLASS}>Exact duplicate rows</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysisResult.duplicates.exactDuplicates.map((group, index) => (
              <li key={index}>rows {rowList(group.rowIndices)}</li>
            ))}
          </ul>
        </div>
      )}

      {analysisResult.duplicates.identityDuplicates.length > 0 && (
        <div>
          <p className={SUBTITLE_CLASS}>Identity conflicts</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysisResult.duplicates.identityDuplicates.map((group) => (
              <li key={group.name}>
                <strong className="font-medium text-foreground">{group.name}</strong>: customer IDs{' '}
                {group.customerIds.join(', ')}, rows {rowList(group.rowIndices)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysisResult.formats.dateFindings.length > 0 && (
        <div>
          <p className={SUBTITLE_CLASS}>Date format inconsistencies</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysisResult.formats.dateFindings.map((finding) => (
              <li key={finding.column}>
                <strong className="font-medium text-foreground">{getColumnLabel(finding.column, columnLabels)}</strong>
                <ul className="list-none space-y-1 pt-1 pl-4">
                  {finding.formatsSeen.map((format, index) => (
                    <li key={index}>
                      <em className="font-medium text-foreground">{format.format}</em> (rows{' '}
                      {rowList(format.rowIndices)})
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysisResult.formats.categoricalFindings.length > 0 && (
        <div>
          <p className={SUBTITLE_CLASS}>Categorical spelling/casing variants</p>
          <ul className="list-disc space-y-1 pl-5">
            {analysisResult.formats.categoricalFindings.map((finding) => (
              <li key={finding.column}>
                <strong className="font-medium text-foreground">{getColumnLabel(finding.column, columnLabels)}</strong>
                <ul className="list-none space-y-1 pt-1 pl-4">
                  {finding.variantGroups.map((group, index) => (
                    <li key={index}>
                      <em className="font-medium text-foreground">{group.rawValues.join(' / ')}</em> (rows{' '}
                      {rowList(group.rowIndices)})
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// A modal, not an inline accordion: the full untruncated content (one
// entry per null column, every affected row) can get long, and expanding
// that inline inside a sticky side rail made the whole page's height
// balloon. A modal keeps that length off the page entirely, which also
// reads truer to Presentation Design rule 4 ("keep out of the main view")
// than an inline expand ever did.
//
// The Dialog itself is unreachable for print: closed, it's not in the DOM
// at all (Base UI unmounts a closed Popup), and even forced open it's
// `position: fixed` with a clamped, scrolling height, not something a
// print layout can flow across pages. `isPrinting` swaps in a plain,
// unclamped duplicate of the same body instead of fighting the modal.
export function TechnicalDetail({ analysisResult, columnLabels, isPrinting }: TechnicalDetailProps) {
  if (isPrinting) {
    return (
      <div className="flex flex-col gap-3 border-t-2 border-accent bg-card px-5 py-4">
        <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Technical detail</span>
        <TechnicalDetailBody analysisResult={analysisResult} columnLabels={columnLabels} />
      </div>
    );
  }

  return (
    <Dialog>
      <DialogTrigger
        className="flex w-full cursor-pointer flex-col gap-1 border-t-2 border-accent bg-card px-5 py-4 text-left"
        data-print-hide
      >
        <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Technical detail</span>
        <span className="text-sm text-foreground">Click to view counts, raw columns, and full row references</span>
      </DialogTrigger>
      <DialogContent className="max-w-4xl rounded-none sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Technical detail</DialogTitle>
          <DialogDescription>{analysisResult.nulls.totalRows} rows analyzed.</DialogDescription>
        </DialogHeader>

        <TechnicalDetailBody analysisResult={analysisResult} columnLabels={columnLabels} />
      </DialogContent>
    </Dialog>
  );
}
