<div align="center">

# FirstLook

**AI-assisted CSV data-quality assessment for a consultant's first look at unfamiliar client data**

<!-- Badges -->
<p align="center">
  <img src="https://img.shields.io/badge/React-19-blue?logo=react" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-8-purple?logo=vite" alt="Vite">
  <img src="https://img.shields.io/badge/TailwindCSS-4-38bdf8?logo=tailwindcss" alt="TailwindCSS">
  <img src="https://img.shields.io/badge/shadcn%2Fui-components-black" alt="shadcn/ui">
  <img src="https://img.shields.io/badge/Anthropic%20Claude-primary%20LLM-d97757?logo=anthropic" alt="Anthropic Claude">
  <img src="https://img.shields.io/badge/Google%20Gemini-fallback%20LLM-4285F4?logo=google" alt="Google Gemini">
  <img src="https://img.shields.io/badge/Vitest-tested-6E9F18?logo=vitest" alt="Vitest">
  <img src="https://img.shields.io/badge/License-MIT-yellow" alt="MIT License">
</p>

</div>

---

## 🖥 Live demo

Live URL here:

```
https://first-look-ai.vercel.app
```

---

## Screenshots

<p align="center">
  <img src="docs/index_firstlook.png" alt="FirstLook upload screen" width="700"/>
  <br/><em>Upload screen</em>
</p>

<p align="center">
  <img src="docs/no-errors_firstlook.png" alt="FirstLook dashboard with a clean CSV, no issues found" width="700"/>
  <br/><em>Dashboard: no issues found</em>
</p>

<p align="center">
  <img src="docs/warnings_firstlook.png" alt="FirstLook dashboard showing warning-level findings" width="700"/>
  <br/><em>Dashboard: warning-level findings</em>
</p>

<p align="center">
  <img src="docs/critical-issues_firstlook.png" alt="FirstLook dashboard showing critical-severity findings" width="700"/>
  <br/><em>Dashboard: critical-severity findings</em>
</p>

---

## Overview

A consultant receives an unfamiliar client CSV before kickoff, no data dictionary, no one to ask. **FirstLook** gives them an honest first read: what's in the file, what's wrong, and what to ask the client, in a form comfortable to show the client's IT manager.

It runs entirely in the browser. Upload a CSV, optionally add an LLM API key, and get back a severity-framed, plain-language data quality assessment instead of a raw table dump.

**Non-negotiable design rule:** every finding is computed deterministically in code (nulls, duplicates/identity conflicts, format inconsistencies). The LLM never invents a number. It only writes the plain-language narrative layer on top of facts already computed, and the report still works, findings and all, if the LLM call fails or no key is provided.

```mermaid
graph LR
    A[CSV Upload] --> B[csvParser]
    B --> C{Deterministic checks}
    C -->|nulls| D[analysis.ts]
    C -->|duplicates / identity| D
    C -->|format inconsistencies| D
    D --> E[Dashboard: severity-framed findings]
    D -.optional.-> F[LLM Assistant]
    F -->|Claude, fallback Gemini| G[Client-summary + kickoff questions]
    G -.-> E
```

---

## 🛠 Tech stack

**Frontend:**
- React 19, TypeScript
- Vite 8
- Tailwind CSS 4 + shadcn/ui (Base UI primitives)
- Papaparse (CSV parsing)
- Zod (LLM response schema validation)

**AI Integration:**
- Anthropic Claude (`@anthropic-ai/sdk`), primary provider
- Google Gemini (`@google/genai`), fallback provider
- Structured, schema-validated output only; graceful fallback to computed findings + generic narrative on any network or malformed-response failure

**Testing:**
- Vitest, Testing Library, jsdom

---

## Project structure

```
FirstLook/
├── src/
│   ├── components/     # Dashboard, FindingCard, FindingGroups, ExecutiveSummary,
│   │                   # KickoffQuestions, TechnicalDetail, ApiKeyInput, ui/ (shadcn)
│   ├── lib/            # csvParser, analysis, columnResolver, columnLabels,
│   │                   # llmClient + anthropicProvider/geminiProvider, findingPresentation
│   └── types.ts
├── data/                # sample CSVs for manual testing
├── skill/               # packaged Claude Skill (propose-before-code)
├── openspec/             # proposal.md, architecture.md, tasks.md
├── NOTES.md
└── README.md
```

---

## Getting started

### Prerequisites
- **Node.js** 20+
- **npm**

### 1. Clone the repository
```bash
git clone https://github.com/TonyS-dev/FirstLook.git
cd FirstLook
```

### 2. Install dependencies
```bash
npm install
```

### 3. Run the app
```bash
npm run dev
```
Open the printed local URL (default `http://localhost:5173`).

No `.env` file or server-side setup required. The app is 100% client-side.

---

## Credential setup (API key)

An LLM API key is **optional**. Without one, the dashboard still shows every computed finding (nulls, duplicates, format inconsistencies) with heuristic column labels, just without the plain-language verdict and kickoff questions layer.

To enable the AI Assistant layer:
1. Get a key from [Anthropic Console](https://console.anthropic.com/) (`sk-ant-...`) or [Google AI Studio](https://aistudio.google.com/) (`AIza...`)
2. In the app, select your provider (Anthropic or Gemini) and paste the key into the **API key** field
3. The key lives only in-memory for the current session. It's never written to `localStorage`, `sessionStorage`, or cookies, and isn't sent anywhere except directly to the selected provider's API

---

## Features

- **Tolerant CSV parsing**: no schema assumptions, works on any reasonably-formed CSV
- **Deterministic data-quality checks**, all computed in code, never by the LLM:
  - Nulls, including sentinel values (`n/a`, `na`, `-`, `null`, `none`)
  - Exact duplicate rows and identity conflicts (same name, different customer ID)
  - Format inconsistencies (mixed date formats, categorical casing/whitespace variants)
- **Severity-framed dashboard**: one-line verdict first, plain-language findings (what we found / why it matters / what to ask), technical detail collapsed by default
- **Grouped kickoff questions**: by theme (Data Quality, Data Capture Process, Business Rules), not a flat list
- **Multi-provider LLM assistant**: Claude primary, Gemini fallback, structured/schema-validated output only
- **Graceful degradation**: a failed or missing LLM call never blocks the computed report
- **Print-to-PDF export**: `window.print()` + print stylesheet, so the consultant can leave kickoff with a physical/digital copy

---

## ⚠ Known gaps

- **API key exposure:** the selected provider's API key travels client-side and is visible in the browser's network tab / devtools. It's never persisted beyond in-memory React state, but this is a browser-only app with no backend to proxy the call.
- **LLM data exposure:** the AI Assistant call sends some real extracted values from the uploaded CSV (not the raw file, not full rows) to the selected provider: real customer names/IDs found in identity-conflict findings, and categorical values under evaluation for format inconsistencies.
- **Cross-field arithmetic validation** (e.g. `line_total ≈ qty × unit_price × (1 - disc_pct)`) is intentionally not implemented. See `NOTES.md` for why (ambiguous column-role inference was judged more likely to produce false "this data is wrong" findings than genuine catches).
- No auth, persistence, or backend service. Out of scope by design (client-side, single-session tool only).

---

## Testing

```bash
npm run test
```

---

## AI skill

`/skill` packages one real, specific rule derived from an actual correction made while building this project: propose interfaces/design and wait for explicit confirmation before writing code. See `skill/SKILL.md`.

---

## License

[MIT](LICENSE)

---

## Documentation

- [`openspec/proposal.md`](openspec/proposal.md): problem, scope, presentation and LLM design
- [`openspec/architecture.md`](openspec/architecture.md): theme and component architecture
- [`NOTES.md`](NOTES.md): AI tools used, wins/misses, deliberate cuts, time spent

---

## Author / contact

**Antonio Santiago (TonyS-dev)**
[GitHub](https://github.com/TonyS-dev)
Email: tony@tonys-dev.com
