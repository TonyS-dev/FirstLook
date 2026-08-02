import type { ReactNode } from 'react';
import { CircleAlert, TriangleAlert } from 'lucide-react';

type Tone = 'destructive' | 'warning' | 'muted';

type NoticeProps = {
  tone?: Tone;
  children: ReactNode;
};

// Same flat, hairline-top-rule register as FindingCard/ExecutiveSummary,
// used for the non-finding notices (a CSV upload error, an LLM fallback
// reason, the no-API-key nudge) so the whole page reads as one document,
// not a report with a generic rounded shadcn Alert bolted above it. Body
// text always stays --foreground, never colored directly: shadcn's own
// Alert variant="destructive" colors its text with --destructive directly,
// which measures 1.06:1 against this theme's near-white --card in light
// mode (see findingPresentation.ts's severity comment), functionally
// unreadable. The color lives only in the top rule and a small icon here,
// same small-fill pattern already used for severity dots elsewhere.
const TONE_CONFIG: Record<Tone, { ruleColor: string; icon: typeof TriangleAlert | null }> = {
  destructive: { ruleColor: 'var(--destructive)', icon: CircleAlert },
  warning: { ruleColor: 'var(--severity-warning)', icon: TriangleAlert },
  muted: { ruleColor: 'var(--border)', icon: null },
};

export function Notice({ tone = 'muted', children }: NoticeProps) {
  const { ruleColor, icon: Icon } = TONE_CONFIG[tone];

  return (
    <div
      className="flex items-start gap-2 border-t-2 bg-card px-4 py-3 text-sm text-foreground"
      style={{ borderTopColor: ruleColor }}
    >
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" style={{ color: ruleColor }} aria-hidden="true" />}
      <p>{children}</p>
    </div>
  );
}
