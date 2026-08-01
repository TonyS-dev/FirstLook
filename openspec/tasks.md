# Tasks: CSV Data Onboarding Assistant

Test-first where a test is scoped (see `architecture.md`'s Testing
Strategy). Checkboxes are acceptance criteria, not sub-tasks to split
further.

## 1. Skill packaging (~0.5h)

- [x] `/skill/SKILL.md` + short install note
- [x] Confirm it's actually active (installed/loaded) before starting task 2

## 2. Setup + parser (~1h)

- [x] Confirm the existing Vite + React + TS scaffold has `shadcn/ui` initialized
- [x] `src/lib/csvParser.ts`: parses arbitrary CSV text into `ParsedRow[]` (`Record<string, string>`), no schema assumption
- [x] `src/lib/csvParser.test.ts`: quoted commas inside a field, a row with a missing trailing column, a CSV with a different column set than Lakeside's
- [x] `src/types.ts`: `ParsedRow`

## 3. Analysis: nulls (~1h)

- [x] `src/lib/analysis.ts`: `detectNulls`
- [x] `src/lib/analysis.test.ts`: blank values, a sentinel value (e.g. `"n/a"`), a column with zero nulls, using real rows from `data/lakeside_orders_sample.csv`
- [x] `src/types.ts`: `NullReport`, `ColumnNullStats`

## 4. Analysis: duplicates/identity (~1.5h)

- [x] `detectDuplicateIdentities` in `analysis.ts`: exact-row duplicates, same-name-different-ID identity conflicts
- [x] `src/lib/columnResolver.ts`: `resolveNameColumn`/`resolveCustomerIdColumn`, so identity detection never assumes Lakeside's column names (reused by Task 5)
- [x] Tests using real fixtures from the sample CSV
- [x] `src/types.ts`: `DuplicateReport`, `ExactDuplicateGroup`, `IdentityDuplicateGroup`

## 5. Analysis: format inconsistencies (~1.5h)

- [x] `detectFormatInconsistencies` in `analysis.ts`: multiple date formats in one column, categorical casing/whitespace variants
- [x] `src/lib/columnResolver.ts`: `resolveDateColumns`/`resolveCategoricalColumns`/`classifyDateFormat`, value-shape based (not header-name based, unlike the name/ID resolvers), so date/categorical detection never assumes Lakeside's column names or count
- [x] Tests using real fixtures (multi-format date column, a clean date column as contrast, a categorical column with case variants)
- [x] `src/types.ts`: `FormatReport`, `DateFormatFinding`, `CategoricalVariantFinding`, `AnalysisResult` (assembles all three reports)

## 6. Column labels + LLM integration + fallback (~1.5h)

- [x] `src/lib/columnLabels.ts`: heuristic labeler (snake_case → Title Case + small abbreviation dictionary)
- [x] `src/lib/columnLabels.test.ts`: a known abbreviation resolves, an unresolved token falls back sensibly, a column with no separator
- [x] `src/lib/llmClient.ts`: one structured LLM call, provider-agnostic shared module (zod schema, `LlmProvider` type, prompt builder). Input: `AnalysisResult` + only the column names `columnLabels.ts` left unresolved. Output: `columnHypotheses`, `verdict`, `findingNarratives`, `kickoffQuestionGroups`
- [x] `src/lib/anthropicProvider.ts`: `LlmProvider` implementation for Claude (tool use, forced tool_choice). Model: `claude-haiku-4-5` for now, Task 7b's `ApiKeyInput.tsx` will let the user pick
- [x] `src/lib/geminiProvider.ts`: `LlmProvider` implementation for Gemini (Interactions API, `response_format` schema), added so testing doesn't require Anthropic credit. Model: `gemini-3.5-flash`
- [x] Response validated against a zod schema before any field is trusted, same for both providers
- [x] `listRequiredFindingKeys`/`hasCompleteFindingCoverage` in `llmClient.ts`: findingNarratives count/coverage is decided in code from `AnalysisResult`, not left to the LLM. Caught in real manual testing (not the mocked unit tests): a schema-valid response merged two real null-column findings into one narrative, silently dropping one from the array `Dashboard`/`FindingCard` will iterate over. Both providers now reject a response that doesn't cover every real finding exactly once
- [x] Second iteration on the same fix, also caught in manual testing: one-narrative-per-instance for `exactDuplicate`/`identityDuplicate` produced 62 near-identical narratives out of 82 total against the real sample CSV (20 duplicate groups + 42 identity conflicts), a raw table dump proposal.md's Presentation Design explicitly rules out. Regranularized to one aggregate narrative per kind (not per group/name) for those two, still one-per-column for null/dateFormat/categoricalVariant; `summarizeForPrompt` now pre-aggregates the duplicate/identity facts (count, total rows affected, a few examples) in code instead of sending the raw per-instance list for the LLM to summarize. Down to 22 narratives against the real CSV (verified), from 82
- [x] `hasExactColumnHypothesisCoverage` in `llmClient.ts`: same discipline applied to `columnHypotheses`. Manual testing (real CSV) sent exactly 1 unresolved column (`cust_seg_cd`) but got 17, then 7, hypotheses back across two runs -- the LLM was relabeling columns `columnLabels.ts` already resolved with zero inference, contradicting proposal.md's "only for the unresolved columns handed to it". Both providers now reject a response whose `columnHypotheses` doesn't exactly match `unresolvedColumns`. Also tightened `buildPromptText`'s `categoricalVariant` instruction: a prior real response described a column's N legitimate business categories as "N redundant sets", which reads as categories being duplicates of each other rather than each having casing/spelling variants
- [x] `src/lib/anthropicProvider.test.ts` + `src/lib/geminiProvider.test.ts`: timeout, HTTP 500/non-completed status, insufficient quota, inactive API key, model not found, a 200/completed response with malformed/incomplete JSON, a schema-valid response with incomplete finding coverage, and a schema-valid response with a hypothesis for an already-resolved column, all falling back to the same graceful degraded state
- [x] `src/lib/llmClient.test.ts`: `listRequiredFindingKeys` and `hasCompleteFindingCoverage` directly (exact match, merged/missing column finding, one-narrative-per-group instead of one aggregate, duplicated narrative, invented narrative, no-duplicates-at-all case), plus `hasExactColumnHypothesisCoverage` (exact match, hypothesis for an already-resolved column, missing hypothesis, duplicated hypothesis, all-resolved case)
- [x] `src/types.ts`: `ColumnLabel`, `FindingNarrative`, `FindingKey`, `ColumnHypothesis`, `KickoffQuestionGroup`, `LlmInsights`, `LlmResult`
- [x] New dependency: `@google/genai` (alongside `@anthropic-ai/sdk`, `zod`)
- [x] New dependencies: `@anthropic-ai/sdk`, `zod`

## 7a. Apply theme + severity variables (~0.5h)

- [x] `npx shadcn@latest add https://tweakcn.com/r/themes/northern-lights.json` (per `architecture.md`'s Theme section). Clean replace this time, no leftover dead CSS to clean up (unlike Task 2's `shadcn init`)
- [x] Severity CSS variables added, separate from the theme tokens, per `architecture.md`'s Severity System section. `--severity-warning` (the TBD in `architecture.md`) resolved to Tailwind's real `amber-600` value (`oklch(0.666 0.179 58.318)`, checked in `node_modules/tailwindcss/theme.css`, not guessed from memory), picked over `amber-500` for lightness parity with `--destructive`/`--primary`. Also added `--severity-critical-foreground`/`--severity-warning-foreground`/`--severity-ok-foreground`, each the higher-contrast option of {white, dark} verified against real WCAG luminance math (not eyeballed): critical white 3.76:1, warning dark 3.96:1, ok dark 4.15:1. Defined as fixed literals, not `var(--foreground)`/`var(--primary-foreground)`, since those theme tokens invert in `.dark` but these backgrounds don't. None reach the 4.5:1 AA-normal-text tier at this saturation, only the 3:1 large-text/UI-component tier: fine for badges/icons/borders, a tinted-background pair would be needed for body-sized text, deferred to 7b if it comes up
- [x] No component built yet; confirmed both sets of variables (background + foreground) rendered correctly on a throwaway 3-swatch element in `App.tsx`, visually verified by the user in the browser via the already-running dev server, then reverted `App.tsx` back to the placeholder

## 7b. Presentation components (~1.5h)

- [ ] `ExecutiveSummary.tsx` + test: one-line verdict, shadcn `Alert`/`Card` mapped to severity variables
- [ ] `FindingCard.tsx` + test: 3-part structure (what/why/ask) + "Where" caption, shadcn `Card`/`Badge` mapped to severity variables
- [ ] `KickoffQuestions.tsx`: grouped by theme, no test (per Testing Strategy)
- [ ] `TechnicalDetail.tsx`: shadcn `Accordion`, collapsed by default, no test
- [ ] `Dashboard.tsx`, `FileUpload.tsx`, `ApiKeyInput.tsx`: wiring only, no test, manual verification

## 8. Docs (~1h)

- [ ] `README.md`: install, run, credentials, screenshot, known gaps
- [ ] `NOTES.md`: replace every "In progress" accordingly.
- [ ] Confirm `.gitignore` covers `.env`/keys and check commit history for accidental secrets

---

Total: same ~10h budget as `proposal.md`