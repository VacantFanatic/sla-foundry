# Workflow rules (detail)

Referenced from CLAUDE.md. Read only when the situation applies.

## A passing test only proves what it actually exercises

Before calling a fix done, check whether its test would catch the bug if the fix were reverted, and
whether it exercises the same path a real user/GM does, not a shortcut around it.

- **Issue #363 → #369**: #363 fixed Gear's Active Effects not applying to the actor and shipped with
  a passing e2e test (`regression-sheet-click.spec.js`). That test built a `.item-toggle` element
  with `document.createElement` and called the click handler directly, so it never rendered
  `inventory-tab.hbs` and couldn't catch that the template emitted no equip toggle for Item/Gear
  rows. The bug shipped and was refiled as #369.

When a fix depends on a UI control (button, toggle, checkbox), write at least one test that renders
the real template/sheet and asserts the control is visible and clickable, in addition to any
unit-level handler test. Prefer testing at the boundary a user interacts with (rendered sheet, real
document create/update) over mocking the layer below. When in doubt, verify in a real Foundry
instance ([CLOUD_ENVIRONMENT.md](CLOUD_ENVIRONMENT.md) / [AGENTS.md](AGENTS.md)).

## Keep tests in sync with the code

When a change moves markup, renames a `data-*` attribute or CSS class, relocates content to another
tab/panel, or otherwise changes a sheet/dialog structure, update every test touching that structure
in the same change. Stale tests fail much later and look like mystery regressions (e.g. CI job
`103622272003`: a wound-diagram locator using a `data-area` attribute the markup never had, and an
HP-bar assertion missing a tab switch after the bar moved into `combat-tab.hbs`).

## Keep developer docs in sync with class changes

When a change adds, renames, or reshapes a field on `module/data/actor.mjs` / `module/data/item.mjs`
or changes behavior in `module/documents/actor.mjs`, `module/documents/item.mjs`,
`module/documents/derived/*.mjs`, update the matching [dev/](dev/) file (and [API.md](API.md) if the
public `game.sla` surface changed) in the same change. Stale docs fail silently (see the EBB_SYSTEM
"Success Through Experience" entry in [LESSONS_LEARNED.md](LESSONS_LEARNED.md)).

## Releases

Feature/fix PRs merge to `main` with no version bump, no `## [X.Y.Z]` heading, no rc tag; changelog
entries stay under `## [Unreleased]`. RCs (`pre-X.Y.Z-rcN`) are built from `main` after merges, so several
changes are tested together; the version is calculated from the Unreleased entries. When a candidate checks
out and `main` has not moved since, a separate release PR (`release/X.Y.Z` → `main`, opened by the
**Prepare Release PR** workflow or `npm run release:prepare`) bumps `package.json`, `package-lock.json` and
`system.json`, promotes the changelog and updates the README badge; merging the approved PR triggers the
Release workflow (draft release). Full steps: [RELEASE.md](RELEASE.md). If workflow dispatch or tag
pushes are blocked in a cloud session, say so and hand over the exact command. Never delete,
overwrite or re-run a published rc; fix forward with the next one. Don't build or send a local zip.
