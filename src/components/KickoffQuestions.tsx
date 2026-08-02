import type { KickoffQuestionGroup } from '../types';

type KickoffQuestionsProps = {
  groups: KickoffQuestionGroup[];
};

// Grouped by theme (Presentation Design rule 5), not a flat list. Groups
// only exist when the LLM call succeeded (there's no reasonable fallback
// grouping without it), so the caller simply doesn't render this section
// when groups is empty. Same hairline register as FindingGroups/
// ExecutiveSummary, no card chrome, so the whole report reads as one
// document instead of a stack of mismatched widgets. Serif stays reserved
// for actual narrative claims (the verdict, each finding's headline); a
// section label like this one is structural, not prose, so it's sans.
export function KickoffQuestions({ groups }: KickoffQuestionsProps) {
  if (groups.length === 0) {
    return null;
  }

  return (
    <section className="border-t-2 border-secondary bg-card px-5 py-5">
      <h2 className="mb-4 text-lg font-semibold text-foreground">Questions for kickoff</h2>
      {/* No gap here: each group's own pt-4/pb-4 is the only spacing
          around its divider. A gap on this wrapper too (on top of that
          padding) doubled the space after each divider relative to before
          it -- gap-4 (section) + pt-4 (next group) vs just this group's
          own pb-4. */}
      <div className="flex flex-col">
        {groups.map((group) => (
          <div
            key={group.theme}
            className="flex flex-col gap-1.5 border-b-2 border-foreground/50 pt-4 pb-4 first:pt-0 last:border-b-0 last:pb-0"
          >
            <h3 className="text-sm font-medium tracking-wider text-secondary uppercase">{group.theme}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
              {group.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
