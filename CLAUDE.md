# CLAUDE.md

Foundry VTT game system (SLA Industries). Open only the doc the task needs.

## Commands

- `npm run format:check` / `npm run format` — Prettier (CI-enforced; all code and docs must pass)
- `npm run test:unit` — unit tests (`tests/unit/`); logic changes follow TDD
- `npm run test:e2e:regression` (also `test:e2e`, `test:e2e:operators`) — needs Foundry running
- Foundry (cloud sessions): `bash scripts/cloud-foundry.sh status`, else `start` then `bootstrap`
  (details: [.docs/CLOUD_ENVIRONMENT.md](.docs/CLOUD_ENVIRONMENT.md); Cursor: [.docs/AGENTS.md](.docs/AGENTS.md))

## Docs (read on demand, not up front)

- [CONTRIBUTING.md](CONTRIBUTING.md) — workflow, branching, TDD, PRs
- [.docs/CONTEXT.md](.docs/CONTEXT.md) — project orientation: architecture, data models, sheets, rolls, testing, gotchas (read first)
- [.docs/DEVELOPER.md](.docs/DEVELOPER.md) — index of `.docs/dev/` area files (architecture, data models, API/hooks, rolls/combat, sheets/UI, testing, recipes); open only the matching one
- [.docs/DESIGN_PRINCIPLES.md](.docs/DESIGN_PRINCIPLES.md) — tiebreaker for real tradeoffs
- [.docs/LESSONS_LEARNED.md](.docs/LESSONS_LEARNED.md) — index of past footguns; open only the matching `.docs/lessons/<area>.md`
- [.docs/API.md](.docs/API.md) — `game.sla` API index; entries in `.docs/api/` (open the matching file)
- [.docs/EFFECT_TRIGGERS_DESIGN.md](.docs/EFFECT_TRIGGERS_DESIGN.md) — effect triggers, `syncEffects`, `applyOn`
- [.docs/EBB_SYSTEM.md](.docs/EBB_SYSTEM.md), [.docs/WORLD_SETTINGS.md](.docs/WORLD_SETTINGS.md), [.docs/item_setup.md](.docs/item_setup.md) (index of `.docs/items/` area files) — gameplay systems
- [.docs/RELEASE.md](.docs/RELEASE.md) — release flow (release PR → rc → merge)
- [.docs/WORKFLOW_RULES.md](.docs/WORKFLOW_RULES.md) — test-quality, test/doc sync, release rules in detail
- [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md) — add entries under `## [Unreleased]`

## Rules

- Non-trivial change: skim DESIGN_PRINCIPLES.md, read the matching `.docs/dev/` file, then read only the `.docs/lessons/` area file(s) matching the change.
- Release work: read RELEASE.md. Merge features to `main` with no version bump; one release PR carries the rc.
- A passing test must exercise the real user path (render the real template/sheet), not a hand-built shortcut.
- Change markup/selectors/layout → update affected tests in the same change.
- Change data/document classes → update the matching `.docs/dev/` file (and API.md if `game.sla` changed) in the same change.
- Reply to every review comment on a PR you drive, even briefly.
- Open every PR with auto-merge enabled (`gh api repos/{owner}/{repo}/pulls/{n}/ccr/auto_merge -X PUT -f merge_method=squash`) unless the user says otherwise.
- New non-obvious lesson → add to the matching `.docs/lessons/` area file before ending the turn.
- Chat message flags (`flags.sla.*`) are editable by the card's owner. Any of that text that goes into markup must pass through `sanitizeChatHtml` (`module/helpers/chat/text.mjs`) or `esc`. Every `{{{ }}}` in a template is listed with its source in `tests/unit/triple-brace-allowlist.test.mjs`, and a new one fails until it is.
- Never evaluate item or actor text as code: no `eval`, `new Function()` or string-built `Function(...)`. Use `resolveStaticFormula()` in `module/helpers/static-formula.mjs` for static formulas, and `new Roll()` for dice. `tests/unit/no-formula-eval.test.mjs` enforces this (DESIGN_PRINCIPLES #6).
- Cost reminder: when a task is routine (renames, formatting, boilerplate) suggest `/model` to a smaller model; when switching to an unrelated task or the session is long, suggest `/clear` (or `/compact` with a focus hint).
