# Notes

## Which AI tools I used, and how

- **Claude Code** (Sonnet 5): primary tool for planning and implementation this whole session.
- **skill-creator** skill (bundled with Claude Code): used to shape `skill/SKILL.md` into a valid, LLM-first skill (required frontmatter, section order) instead of freeform prose.
- **Engram** (Open Source plugin): persistent memory across the session, used to record decisions (e.g. the skill design and scope calls) so they survive context resets.
- **frontend-design** plugin (Claude Code, official): enabled for the presentation-heavy work in Tasks 7a/7b (theme application, severity-mapped components).

## Something that worked well

- [Aug 1, 2026] Giving the AI a concrete, checkable definition of "done" (a stated test suite plus "these cases must pass") made it follow instructions reliably. Task 2's `csvParser.ts` shipped correct on the first pass once the 3 required test cases were named up front.
- [Aug 1, 2026] A rationale for switching to Papaparse, drafted with another AI tool and relayed here, stated a specific detail about the real sample CSV: two trailing tab-separated "phantom" columns on every row. It wasn't real. Instead of taking that claim at face value, I checked it directly against `data/lakeside_orders_sample.csv` (header field count, byte search for tabs, row count) and caught that it didn't hold. Worth keeping: verify factual claims against the actual file regardless of which AI produced them.
- [Aug 1, 2026] Before implementing null detection, verified the sentinel value list (`n/a`, `na`, `-`, `null`, `none`) against the full dataset (1,182 rows × 22 columns) instead of trusting the small sample discussed earlier. Confirmed no other placeholder values existed, and explicitly ruled out false positives (`pending` in `ord_status` is real business data, not a placeholder; `0` in `qty`/`disc_pct` are legitimate numeric values, not nulls).

## Where the AI got something wrong, and how I noticed

- [Aug 1, 2026] Tends to jump straight to implementation without thinking through design implications first. Corrected by asking it to propose interfaces/design and wait for explicit confirmation before writing any code.
- [Aug 1, 2026] Overuses em dashes even without that style being requested. Corrected by explicitly asking to avoid them.
- [Aug 1, 2026] Passing tests isn't proof nothing was missed. In Task 2, `shadcn`'s init script silently merged its default theme into the existing `index.css` instead of replacing it, leaving dead/conflicting rules; the parser's first version was tolerant of arbitrary columns but didn't validate malformed CSV (empty file, no header, unterminated quote) or handle a leading UTF-8 BOM / duplicate headers. Both were caught only by asking for a second, explicit review pass against the planning docs, not by the tests that were already green. Lesson: a human review pass (or asking the AI to re-verify) still matters even when conditions/tests are well defined up front.
- [Aug 1, 2026] In Task 4, while writing a NUL-byte separator for a row-comparison key in `analysis.ts`, the AI's edit tool embedded an actual raw `0x00` byte into the source file instead of an escape sequence, twice, even on the "fix." Caught because a later edit's exact-string match failed; confirmed with `od -c` and a Python byte check. Fixed by building the character with `String.fromCharCode(0)` instead of any literal or escaped character in source.

## What I decided to cut, and why

- Cross-field arithmetic validation (`line_total ≈ qty × unit_price × (1 - disc_pct)`): left as an unimplemented stretch, documented in `openspec/proposal.md`.

## Time spent

In progress

## What I'd do with two more days

In progress
