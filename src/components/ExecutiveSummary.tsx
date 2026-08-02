import { Compass } from 'lucide-react';
import type { Severity } from '../lib/findingPresentation';

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  warning: 'Warning',
  ok: 'Looks good',
};

type ExecutiveSummaryProps = {
  verdict: string;
  severity: Severity;
  consultantTakeaway: string | null;
};

// The lead statement of the whole report (Presentation Design rule 1): the
// single largest, most distinct thing on the page, serif to separate its
// "verdict voice" from every section title below it (all sans). The
// severity label is the one place a filled pill is right, not wrong: it's
// a singular stamp on the report's headline, not a repeated card treatment
// (that's what made the earlier all-cards-have-a-pill version read as
// generic notification chrome). Uses the same --severity-*-foreground
// pairs computed in index.css (verified against real WCAG contrast back
// in Task 7a) specifically for text-on-solid-severity-color use.
export function ExecutiveSummary({ verdict, severity, consultantTakeaway }: ExecutiveSummaryProps) {
  return (
    <div
      className="flex flex-col gap-4 border-t-2 bg-card px-5 py-6"
      style={{ borderTopColor: `var(--severity-${severity})` }}
    >
      <span
        className="w-fit px-2.5 py-1 text-xs font-semibold tracking-wider uppercase"
        style={{
          backgroundColor: `var(--severity-${severity})`,
          color: `var(--severity-${severity}-foreground)`,
        }}
      >
        {SEVERITY_LABEL[severity]}
      </span>
      <p className="font-serif text-2xl leading-snug text-foreground">{verdict}</p>
      {/* Separated from the verdict with its own divider + extra margin,
          not just the card's default gap-4: without it, this read as a
          continuation of the same paragraph instead of a distinct layer
          of analysis. A Compass mark, not a plain dot: a round dot here
          would read as just another status indicator (identical to every
          severity dot and sidebar bullet elsewhere), when this label means
          "direction/guidance", not a state. Accent-colored (not severity),
          since this is insight/meta information, not a severity signal. */}
      {consultantTakeaway && (
        <div className="mt-2 flex flex-col gap-2 border-t-2 border-foreground/30 pt-4">
          <span className="flex items-center gap-1.5 text-sm font-mono font-medium tracking-wider text-muted-foreground uppercase">
            <Compass className="size-5 shrink-0" style={{ color: 'var(--secondary)' }} aria-hidden="true" />
            Where to start
          </span>
          <p className="text-base text-foreground">{consultantTakeaway}</p>
        </div>
      )}
    </div>
  );
}
