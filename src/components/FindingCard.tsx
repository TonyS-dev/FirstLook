import { MapPin } from 'lucide-react';
import { describeFinding, getFindingSeverity, whereCaption } from '../lib/findingPresentation';
import type { AnalysisResult, ColumnLabel, FindingNarrative } from '../types';

const SEVERITY_LABEL = { critical: 'Critical', warning: 'Warning' } as const;

type FindingCardProps = {
  narrative: FindingNarrative;
  analysisResult: AnalysisResult;
  columnLabels: ColumnLabel[];
  numericColumns: Set<string>;
};

// One entry inside a FindingGroups accordion, not a standalone card: the
// severity color lives on the small dot + the group's own top rule, never
// on the label text itself (colored text directly on --card measured
// 1.06-1.31:1 in light mode, unreadable; confined to a small fill instead,
// see findingPresentation.ts's severity comment for the full reasoning).
//
// Visual hierarchy within the card, biggest to smallest: "what we found"
// (the scannable headline, serif + bold + the largest text here) > "why it
// matters"/"ask the client" (the narrative, same --foreground as the
// headline -- already the darkest text token, there's no darker gray left
// to reach for) > the Where citation (mono, smaller, a MapPin mark, more
// air above it, reading as a footnote/reference rather than prose). The
// divider between cards in the same group uses border-foreground/50 (a
// fraction of the actual text color) instead of border-border, which read
// as nearly invisible at default opacity.
export function FindingCard({ narrative, analysisResult, columnLabels, numericColumns }: FindingCardProps) {
  const severity = getFindingSeverity(narrative, numericColumns);
  const whatWeFound = describeFinding(narrative, analysisResult, columnLabels);
  const where = whereCaption(narrative, analysisResult, columnLabels);

  return (
    <article className="flex flex-col gap-2.5 border-b-2 border-foreground/50 pt-6 pb-6 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-center gap-2">
        <span
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: `var(--severity-${severity})` }}
          aria-hidden="true"
        />
        <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          {SEVERITY_LABEL[severity]}
        </span>
      </div>
      <h3 className="font-serif text-lg leading-snug font-semibold text-foreground">{whatWeFound}</h3>
      <div className="flex flex-col gap-1.5 text-sm text-foreground">
        <p>{narrative.whyItMatters}</p>
        <p>
          <strong>Ask the client:</strong> {narrative.whatToAsk}
        </p>
      </div>
      <p className="mt-1 flex items-center gap-1 font-mono text-[12px] tracking-wide text-muted-foreground uppercase">
        <MapPin className="size-3 shrink-0" aria-hidden="true" />
        {where}
      </p>
    </article>
  );
}
