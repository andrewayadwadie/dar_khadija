# Dar Khadija — Spec Kit Playbook (updated 15 Dec 2026)

The constitution, the roadmap and every feature's `spec.md` + `plan.md` are already written in this package. You don't need to run `/speckit-constitution`, `/speckit-specify` or `/speckit-plan` from scratch; you review, clarify, then generate tasks and implement.

## 0. One-time setup
```bash
# install the Spec Kit CLI (uv)
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git
mkdir dar-khadija && cd dar-khadija && git init
specify init --here --integration claude # creates .specify/ and the /speckit-* skills in .claude/skills/
```
Then copy this package over the repo root (it overwrites `.specify/memory/constitution.md` with ours):
```
.specify/memory/constitution.md
specs/ROADMAP.md
specs/001-foundation/ … specs/016-notifications-seo-launch/
docs/ (01–07, design tokens, components .d.ts)
CLAUDE.md
```
Commit on `main`: `chore: add constitution, roadmap and feature specs`.

## 1. Per feature (in ROADMAP order)
```bash
git checkout -b 001-foundation        # branch name = spec folder name
```
Spec Kit reads the active feature from `.specify/feature.json`, not from the branch. The file is git-ignored, so set it in every checkout, and again when you switch features:
```json
{ "feature_directory": "specs/001-foundation" }
```
In Claude Code:
1. `/speckit-clarify` — let it ask about anything still ambiguous; answer with the ROADMAP defaults or your choice. It updates `spec.md`.
2. `/speckit-plan` — **optional re-run**. `plan.md` already exists; run it only if clarify changed something. It will also produce `research.md`, `data-model.md`, `contracts/` and `quickstart.md` split out of the plan.
3. `/speckit-tasks` — generates `tasks.md` from spec + plan.
4. `/speckit-analyze` — checks spec ↔ plan ↔ tasks ↔ constitution consistency. Fix every CRITICAL.
5. For UI features: design the screens in Claude Design (Dar Khadija system) first and attach the exported design.
6. `/speckit-implement` — implements tasks in order, tests first.
7. Open a PR, review, merge, then next feature.

## 2. Parallel work
After 006: 008 and 009 can run in parallel branches. 014 can start any time after 003.

## 3. Changing scope
- New requirement for an existing feature → edit its `spec.md`, run `/speckit-clarify` then `/speckit-plan` again.
- New feature → `/speckit-specify <description>` creates `specs/017-…`; add it to ROADMAP.md.
- Anything that contradicts the constitution → amend the constitution first (version bump).

## 4. Prompts you can paste
- Coupons: `/speckit-clarify Focus on coupon edge cases: stacking with free-shipping threshold, guest per-customer checks, cancel vs return usage restore.`
- Any UI feature: `/speckit-implement Use the attached Claude Design export for <page>; match tokens and motion from docs/03-design-system.md §8.`
