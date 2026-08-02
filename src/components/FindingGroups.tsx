import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';
import { FindingCard } from './FindingCard';
import { FINDING_KIND_LABEL, groupFindingsBySeverity } from '../lib/findingPresentation';
import type { AnalysisResult, ColumnLabel, FindingNarrative } from '../types';

const SEVERITY_RANK = { critical: 0, warning: 1 } as const;

type FindingGroupsProps = {
  narratives: FindingNarrative[];
  analysisResult: AnalysisResult;
  columnLabels: ColumnLabel[];
  numericColumns: Set<string>;
  isPrinting: boolean;
};

function narrativeKey(narrative: FindingNarrative): string {
  return 'column' in narrative ? `${narrative.kind}:${narrative.column}` : narrative.kind;
}

// A mixed group's collapsed header shows "(4 critical, 8 warning)" instead
// of a bare "(12)": the outer rule/dot already communicate the worst case,
// but a flat count on a group that's actually a mix reads as "all 12 are
// this severity" before anyone expands it. A uniform group (e.g.
// identityDuplicate, always critical) keeps the plain count, since a
// breakdown there would just repeat what the color already says.
function formatGroupCount(criticalCount: number, warningCount: number): string {
  if (criticalCount > 0 && warningCount > 0) {
    return `${criticalCount} critical, ${warningCount} warning`;
  }
  return `${criticalCount + warningCount}`;
}

type Severity = 'critical' | 'warning';

type GroupLabelProps = {
  kind: FindingNarrative['kind'];
  worstSeverity: Severity;
  criticalCount: number;
  warningCount: number;
};

function GroupLabel({ kind, worstSeverity, criticalCount, warningCount }: GroupLabelProps) {
  return (
    <span className="flex items-center gap-2">
      <span
        className="size-2 shrink-0"
        style={{ backgroundColor: `var(--severity-${worstSeverity})` }}
        aria-hidden="true"
      />
      {/* Same weight on every group label regardless of severity: bold here
          reads as "this is a section title", a signal distinct from
          severity. Mixing the two (bold = critical) made warning groups
          read as a lesser category, not just a lower severity -- color
          (the rule + dot) is the only severity signal, on purpose. */}
      <span className="text-base font-semibold text-foreground">{FINDING_KIND_LABEL[kind]}</span>
      <span className="font-mono text-xs text-muted-foreground">
        ({formatGroupCount(criticalCount, warningCount)})
      </span>
    </span>
  );
}

// 22 findings against the real sample CSV read as an infinite scroll of
// near-identical cards shown flat (e.g. 7 separate "inconsistent
// spelling" cards, one per column, is one problem to understand, not 7).
// Grouped by kind instead, each collapsed by default: a group's own worst
// severity decides both its position (critical groups first) and its
// collapsed-state dot, so a critical group is never buried under warnings
// just because there happen to be more of them.
export function FindingGroups({ narratives, analysisResult, columnLabels, numericColumns, isPrinting }: FindingGroupsProps) {
  const sortedGroups = groupFindingsBySeverity(narratives, numericColumns)
    .map((group) => ({
      ...group,
      worstSeverity: group.criticalCount > 0 ? ('critical' as const) : ('warning' as const),
    }))
    .sort((a, b) => SEVERITY_RANK[a.worstSeverity] - SEVERITY_RANK[b.worstSeverity]);

  if (sortedGroups.length === 0) {
    return null;
  }

  // Print gets its own always-expanded rendering instead of forcing the
  // interactive accordion open: Base UI unmounts a closed panel entirely
  // (`AccordionPanel.js` returns null), so no stylesheet can reveal a node
  // that was never there, and forcing it open via controlled state would
  // race the print snapshot against the open/close CSS animation. A flat
  // duplicate, mounted only while `isPrinting` is true (see Dashboard.tsx's
  // beforeprint/afterprint listener), sidesteps both problems without
  // touching the on-screen accordion's behavior at all.
  if (isPrinting) {
    return (
      <div className="flex flex-col gap-3">
        {sortedGroups.map(({ kind, items, worstSeverity, criticalCount, warningCount }) => (
          <div
            key={kind}
            className="border-t-2 border-b-0 bg-card px-5 py-4"
            style={{ borderTopColor: `var(--severity-${worstSeverity})` }}
          >
            <div className="pb-2.5">
              <GroupLabel kind={kind} worstSeverity={worstSeverity} criticalCount={criticalCount} warningCount={warningCount} />
            </div>
            <div className="flex flex-col">
              {items.map((narrative) => (
                <FindingCard
                  key={narrativeKey(narrative)}
                  narrative={narrative}
                  analysisResult={analysisResult}
                  columnLabels={columnLabels}
                  numericColumns={numericColumns}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Accordion multiple className="flex flex-col gap-3">
      {sortedGroups.map(({ kind, items, worstSeverity, criticalCount, warningCount }) => (
        <AccordionItem
          key={kind}
          value={kind}
          className="border-t-2 border-b-0 bg-card"
          style={{ borderTopColor: `var(--severity-${worstSeverity})` }}
        >
          <AccordionTrigger className="px-5 py-4 hover:no-underline">
            <GroupLabel kind={kind} worstSeverity={worstSeverity} criticalCount={criticalCount} warningCount={warningCount} />
          </AccordionTrigger>
          <AccordionContent className="px-5">
            <div className="flex flex-col">
              {items.map((narrative) => (
                <FindingCard
                  key={narrativeKey(narrative)}
                  narrative={narrative}
                  analysisResult={analysisResult}
                  columnLabels={columnLabels}
                  numericColumns={numericColumns}
                />
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
