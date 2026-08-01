# Install

## What it does

Encodes one correction from planning (see `../NOTES.md`, "Where the AI got
something wrong"): propose a design or set of interfaces first, then wait for
explicit confirmation before writing any code.

## Already active in this repo

`.claude/skills/propose-before-code/SKILL.md` is a symlink to this folder's
`SKILL.md`. Claude Code auto-loads project skills from `.claude/skills/`, so
it is live for anyone working in this repo with Claude Code, no extra setup.

## Install elsewhere

Copy this folder into the target project:

```
cp -r skill <target-project>/.claude/skills/propose-before-code
```

Or for a user-wide install available in every project:

```
cp -r skill ~/.claude/skills/propose-before-code
```

If your tool or checkout does not preserve symlinks, copy `SKILL.md` directly
instead of relying on the one in `.claude/skills/`.
