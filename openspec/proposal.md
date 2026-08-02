# Proposal: CSV Data Onboarding Assistant

## Problem

A consultant receives an unfamiliar client CSV before kickoff, no data dictionary,
no one to ask. They need an honest first read: what's in the file, what's wrong,
what to ask the client, in a form comfortable to show the client's IT manager.

## Goal

A single-session React app that takes any reasonable CSV and produces a
plain-language data quality assessment, plus one packaged AI Skill capturing
a real lesson learned while building it.

## Non-negotiables

Maps directly to how the brief grades this. If one of these slips, cut scope
elsewhere first. Never cut one of these.

- [ ] Works on a CSV that is NOT the sample file (different columns/rows): this gets tested
- [ ] All findings computed in code; the LLM never invents numbers
- [ ] Exactly one LLM feature, used well, with a visible fallback if the call fails
- [ ] Presentation reads as an assessment (severity-framed, plain language): no raw table dump as the primary view
- [ ] README: clone-to-running in <5 min, credential setup, screenshot, known gaps
- [ ] NOTES.md: tools used, one AI win, one AI miss + how caught, one deliberate cut, time spent, "with 2 more days"
- [ ] .gitignore covers .env/keys; nothing secret in history
- [ ] /skill folder: one real, specific rule, not a generic persona prompt

## Scope: In

- CSV parsing tolerant of arbitrary columns (no schema assumption)
- 3 deterministic checks: nulls (incl. sentinel values like `"n/a"`, `"-"`), duplicates
  (exact rows + identity conflicts, e.g. same name with a different customer ID),
  format inconsistencies (multiple date formats in one column, categorical
  casing/whitespace variants)
- One LLM call over the already-computed findings: plain-language summary +
  kickoff questions, structured output constrained to the findings, not free
  chat. Provider: Claude API. Full design below.
- Dashboard presentation per the design below: severity-first, plain language,
  technical detail available but collapsed, never the default view
- One Skill, derived from a real correction already made during planning
  (see `NOTES.md`), packaged first so it's actually active for the rest of
  the build

## Scope: In (added after initial proposal)

- Print-to-PDF export via `window.print()` + print stylesheet, letting the
  consultant leave the kickoff with a physical/digital copy of the assessment.
  Added after the core was stable and after investigating (and deliberately
  not implementing) the cross-field arithmetic check, documented in NOTES.md.

## Scope: Out

- Cross-field arithmetic validation (`line_total ≈ qty × unit_price × (1 - disc_pct)`),
  stretch only, after everything above is built and tested
- Auth, persistence, backend service, deployment: excluded by the brief
- Exhaustive test coverage: 2-3 meaningful cases per function, not a coverage target

## Presentation Design

The audience is a non-technical IT manager. Every rule below exists to keep the
report legible to someone who has never heard the word "null."

**1. Lead with a one-line verdict, not a bare score.**
Not `Data Quality Score: 68%` on its own. Pair any score with a human sentence
that tells the reader, before anything else, whether this is a "proceed with
caution" file or a "stop and call the client" file:

> "Your data is usable, but there are 3 things we should clarify before we start."

**2. Every finding is exactly three parts, in plain language, never raw jargon.**

- **What we found**: plain English, not the column name or the check name.
  ("40 orders are missing contact info", not `null_count: cust_email`.)
- **Why it matters**: business consequence, not technical cause.
  ("We won't be able to reach these customers for follow-up.")
- **What to ask**: the concrete kickoff question this finding produces.

Worked example, using this project's own sample data:

> ⚠️ **Inconsistent date formats.** We found order dates recorded in at least
> three different formats within the same column (e.g. `"Mar 24, 2024"` and
> `"09-30-2024"`). This usually means the export was assembled from more than
> one system or a manual data-entry step. **Ask the client:** which system(s)
> produced this export, and is there more than one point of data entry?

No word like "regex" or "parsing" appears anywhere in that block. The whole
point is that it doesn't need to.

**Every finding also carries a "Where" reference: row(s) and column(s), so it
can be verified.** This is not a fourth narrative paragraph, it's a small
tag or caption attached to the card, separate from the plain-language story:

> Affects rows 12, 47, 203 (+37 more) · column: **Order Date**

Column names are shown translated ("Order Date", not `order_dt`), same rule
as everywhere else. Row references let the consultant open the source CSV
and point at the exact lines during the kickoff conversation, not just take
the assessment's word for it. When the affected-row list is long, show the
first few plus a count, with the full list available on request (technical
detail, not the main view, see rule 4).

**3. Never show a bare number without its consequence.**
Not: `12% nulls in cust_seg_cd.`
Instead: "1 in 8 customers has no segment assigned, which will affect the
segment-based behavior analysis planned for this project." Always connect the
number to what it costs the specific project about to start.

**4. Keep out of the main view (collapsed under "Technical detail" instead):**
- Inferred column data types
- Raw row/column counts on their own
- Any untranslated column name (`cust_seg_cd` instead of "customer segment")

**5. Close with kickoff questions grouped by theme, not a flat list of 10.**
Group under headings like *Data Quality*, *Data Capture Process*, and
*Business Rules*, so the IT manager can hand each group to the right person
on their team instead of triaging a flat list alone.

## LLM Assistant Design

One structured call, one job: given the facts the analysis functions already
computed, produce the human narrative layer. Not three shallow calls bolted
together into one request.

**Provider:** Claude API.

**Column labels are two-tier, not all LLM.** This is the key distinction:
using the LLM to reformat a name is wasted, using it to interpret a code is
not.

- **Heuristic, in code, no LLM call:** snake_case → Title Case plus a small
  dictionary of common retail/order abbreviations (`qty`→Quantity,
  `pct`→Percentage, `cust`→Customer, `ord`→Order, `dt`→Date, `sku`→SKU,
  `cd`→Code...). Resolves most columns (`unit_price`, `ord_status`,
  `ship_country`) with zero inference needed.
- **LLM, only for the remainder:** columns the heuristic can't confidently
  resolve, or whose *values* are internal codes with no derivable meaning
  (e.g. `cust_seg_cd`'s `A1`/`B2`/`C3`). The model doesn't just relabel
  these, it proposes an interpretation flagged as a hypothesis to confirm
  at kickoff ("looks like a customer tier code, A/B/C by number, confirm
  with client"), which folds directly into the grouped kickoff questions
  (Presentation Design rule 5).

**Input:** the computed `AnalysisResult` (counts, affected rows, columns)
plus only the column names the heuristic labeler above left unresolved.

**Output (structured, schema-validated, not free chat):**
- `columnHypotheses`: label + confidence flag, only for the unresolved
  columns handed to it
- `verdict`: the one-line human verdict (rule 1)
- `findingNarratives`: per finding, `whyItMatters` + `whatToAsk`, grounded
  only in the facts already given, never a new number
- `kickoffQuestionGroups`: grouped by theme (rule 5)

**Fallback, two layers, both must degrade gracefully, never crash:**
- Network/HTTP failure (timeout, 500, insufficient quota, inactive API key,
  model not found): computed findings still render, using the heuristic
  labels and a fixed generic narrative template
- 200 response with malformed/incomplete JSON (missing field, wrong type):
  same fallback as above. Validate the response against a schema before
  trusting any field, a 200 status is not proof the shape is correct.

## Tasks (~8-10h total)

1. Skill packaging: ~0.5h. Goes first, not last: the brief asks for a
   skill "you actually used while building this," which only means
   something if it's active from the start, not documented at the end.
2. Setup + parser: ~1h
3. Analysis: nulls: ~1h
4. Analysis: duplicates/identity: ~1.5h
5. Analysis: format inconsistencies: ~1.5h
6. LLM integration + failure fallback: ~1.5h
7a. Apply theme + severity variables (see `architecture.md`): ~0.5h
7b. Presentation components (`ExecutiveSummary`, `FindingCard`,
    `KickoffQuestions`, `TechnicalDetail`), shadcn primitives (`Card`,
    `Badge`, `Alert`, `Accordion`) mapped to theme + severity variables: ~1.5h
8. Docs (README/NOTES): ~1h

No buffer built in. If something overruns, cut the stretch check first, never
the quality of what's already in scope.

## Risks

- LLM call fails/rate-limits mid-demo: must degrade gracefully (show the
  computed findings without the plain-language layer), never crash the
  whole assessment
- A single call returning 4 different output shapes (`columnHypotheses`,
  `verdict`, `findingNarratives`, `kickoffQuestionGroups`) is more fragile
  than a narrow one, especially once `AnalysisResult` has many findings:
  more surface for the model to omit or malform a field. A 200 response is
  not proof the JSON matches the expected schema; validate it before
  trusting any field, same fallback as a network failure
- Over-tuning to the sample CSV: validate parser/analysis against a second,
  self-made CSV with different columns before calling it done

