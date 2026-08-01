# Notes

## Which AI tools I used, and how

- **Claude Code** (Sonnet 5): primary tool for planning and implementation
  this whole session.
- **skill-creator** skill (bundled with Claude Code): used to shape
  `skill/SKILL.md` into a valid, LLM-first skill (required frontmatter,
  section order) instead of freeform prose.
- **Engram** (Open Source plugin): persistent memory across the session,
  used to record decisions (e.g. the skill design and scope calls) so they
  survive context resets.

## Something that worked well

In progress

## Where the AI got something wrong, and how I noticed

- [Aug 1, 2026] Tends to jump straight to implementation without thinking
  through design implications first. Corrected by asking it to propose
  interfaces/design and wait for explicit confirmation before writing any
  code.
- [Aug 1, 2026] Overuses em dashes even without that style being requested.
  Corrected by explicitly asking to avoid them.


## What I decided to cut, and why

- Cross-field arithmetic validation (`line_total ≈ qty × unit_price × (1 - disc_pct)`):
  left as an unimplemented stretch, documented in `openspec/proposal.md`.


## Time spent

In progress

## What I'd do with two more days

In progress
