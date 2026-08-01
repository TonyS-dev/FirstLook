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

- [ ] `src/lib/columnLabels.ts`: heuristic labeler (snake_case → Title Case + small abbreviation dictionary)
- [ ] `src/lib/columnLabels.test.ts`: a known abbreviation resolves, an unresolved token falls back sensibly, a column with no separator
- [ ] `src/lib/llmClient.ts`: one structured Claude API call. Input: `AnalysisResult` + only the column names `columnLabels.ts` left unresolved. Output: `columnHypotheses`, `verdict`, `findingNarratives`, `kickoffQuestionGroups`
- [ ] Response validated against a schema before any field is trusted
- [ ] `src/lib/llmClient.test.ts`: timeout, HTTP 500, insufficient quota, inactive API key, model not found, and a 200 response with malformed/incomplete JSON, all falling back to the same graceful degraded state

## 7a. Apply theme + severity variables (~0.5h)

- [ ] `npx shadcn@latest add https://tweakcn.com/r/themes/northern-lights.json` (per `architecture.md`'s Theme section)
- [ ] Severity CSS variables added, separate from the theme tokens, per `architecture.md`'s Severity System section
- [ ] No component built yet; confirm both sets of variables render correctly on a throwaway element before moving to 7b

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