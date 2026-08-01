---
name: propose-before-code
description: "Trigger: before writing new code, implementing a feature, fixing a
  bug, or making a design/architecture decision. Propose the design or interfaces
  first and wait for explicit confirmation before writing any code."
license: Apache-2.0
metadata:
  author: "TonyS-dev"
  version: "1.0"
---

## Activation Contract

Loads whenever the next step would create a new file, a new interface, a new
function signature, or any implementation choice with more than one reasonable
option. Does not load for a trivial, already-agreed, single-line edit.

## Hard Rules

- MUST NOT call Write/Edit/NotebookEdit for the task until the user has
  explicitly confirmed the proposed design.
- MUST present the design as plain text first: files touched, new
  interfaces/types, function signatures, data flow, and the reasoning.
- A vague acknowledgement or a change of topic is not confirmation. Only an
  explicit approval of the specific proposal counts.
- Exception: a trivial, mechanical, already-specified edit with zero design
  ambiguity may proceed inline without re-proposing.

## Decision Gates

| Situation | Action |
|---|---|
| New file/module | Propose responsibilities + exports, wait |
| New function/interface, more than one reasonable shape | Propose the signature, wait |
| Requirement is ambiguous | Ask one clarifying question, then propose |
| Trivial fix already covered by a confirmed design | Proceed inline |

## Execution Steps

1. Before the first write tool call for the task, draft the design.
2. Present it as text, not as a tool call.
3. Stop and wait for explicit confirmation.
4. On confirmation, implement matching the confirmed design exactly.
5. If scope changes mid-implementation, re-propose the delta before continuing.

## Output Contract

Implement exactly what was confirmed. If the result deviates from the
confirmed design, state what changed and why.
