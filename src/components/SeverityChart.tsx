import { FINDING_KIND_LABEL, groupFindingsBySeverity } from '../lib/findingPresentation';
import type { FindingNarrative } from '../types';

type SeverityChartProps = {
  narratives: FindingNarrative[];
  numericColumns: Set<string>;
};

// Status colors only (critical/warning), reused as-is from the same
// --severity-* tokens as every other severity indicator in the app, never
// a new hue: this is a status encoding, not a categorical palette, so it
// doesn't need its own color pass. Legend + direct count labels keep
// identity off color alone. Sharp-edged bars (no rounding), matching this
// report's flat register rather than a chart library's default corners.
export function SeverityChart({ narratives, numericColumns }: SeverityChartProps) {
  const groups = groupFindingsBySeverity(narratives, numericColumns);
  if (groups.length === 0) {
    return null;
  }

  const maxTotal = Math.max(...groups.map((group) => group.criticalCount + group.warningCount));

  return (
    <div className="flex flex-col gap-4 border-t-2 border-accent bg-card px-5 py-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">By category</span>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: 'var(--severity-critical)' }} />
            Critical
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: 'var(--severity-warning)' }} />
            Warning
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {groups.map(({ kind, criticalCount, warningCount }) => {
          const total = criticalCount + warningCount;
          const criticalWidth = maxTotal === 0 ? 0 : (criticalCount / maxTotal) * 100;
          const warningWidth = maxTotal === 0 ? 0 : (warningCount / maxTotal) * 100;
          return (
            <div key={kind} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{FINDING_KIND_LABEL[kind]}</span>
                <span className="font-medium text-foreground">{total}</span>
              </div>
              <div
                className="flex h-2 w-full gap-0.5"
                title={`${criticalCount} critical, ${warningCount} warning`}
              >
                {criticalCount > 0 && (
                  <div className="h-full" style={{ width: `${criticalWidth}%`, backgroundColor: 'var(--severity-critical)' }} />
                )}
                {warningCount > 0 && (
                  <div className="h-full" style={{ width: `${warningWidth}%`, backgroundColor: 'var(--severity-warning)' }} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
