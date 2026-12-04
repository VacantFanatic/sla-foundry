# Developer guide: testing-build

Running unit/e2e tests, SCSS compilation, GitHub release. Index: [DEVELOPER.md](../DEVELOPER.md).

## Running Tests

### Unit tests (no Foundry required)

```bash
npm run test:unit            # run the suite
npm run test:unit:coverage   # same, with a c8 coverage report (text + lcov)
```

One file per pure-logic module — see `tests/unit/` for the full, current list (it grows
with every TDD change, so don't rely on a hardcoded list here). Representative examples
spanning the main categories:

- Derived actor data — `derived-hp.test.mjs`, `derived-wounds.test.mjs`, `derived-encumbrance.test.mjs`.
- Combat/roll math — `dice.test.mjs`, `roll-math.test.mjs`, `modifiers.test.mjs`, `weapon-gates-pure.test.mjs`.
- Migrations — `migration-pure.test.mjs`, `natural-weapons-migration.test.mjs`.
- Sheet/UI helpers — `sheet-ux-pure.test.mjs`, `sheet-actions-pure.test.mjs`, `reload-pure.test.mjs`.
- Config/manifest — `system-manifest.test.mjs`, `data-model-registry.test.mjs`, `schema-field-conformance.test.mjs`.

### End-to-end tests (requires running Foundry instance)

```bash
npm run test:e2e              # full suite
npm run test:e2e:regression   # CI-gated suite: sheets/dialogs, damage/wound/armor pipeline, roll
                               # orchestrators (skill/stat/weapon/explosive/ebb), hotbar macros,
                               # inventory/item actions, migrations, modifiers, weapon gates,
                               # game clock / set date, timed effect durations and expiry,
                               # accessibility, and the Foundry join smoke check
npm run test:e2e:operators    # Operative CRUD, weapon items, roll integration (GM-only)
npm run test:e2e:visual       # screenshot diffing for the three actor sheet types (needs committed baselines)
npm run test:e2e:ui           # Playwright UI mode
npm run test:e2e:headed       # headed browser run
# Two-client specs (GM + a passwordless PLAYER created by the test, via `joinAs` in tests/e2e/fixtures.js)
# live in the regression suite, e.g. regression-head-wound-permissions.spec.js; they need a GM FOUNDRY_USER.
```

E2E tests require:

- A running Foundry VTT instance accessible at the configured URL.
- `FOUNDRY_USER` environment variable set to the username.
- GM-only steps skip automatically if the user is not a Gamemaster.

`test:e2e:regression`, `test:e2e:operators`, and `test:e2e:visual` all run as separate steps in
`.github/workflows/main.yml`'s `e2e` job (it fails when Foundry download credentials are missing — they must exist as
Actions secrets and as Dependabot secrets — see that job's own comments). The job runs on pushes to `main` and on same-repo pull requests, and is
skipped when the change is documentation only (every changed file is `*.md`, under `.docs/`, or
`LICENSE*`; the `changes` job decides). `build` still runs on docs-only PRs, because Prettier also checks the
markdown. The six shard checks are required by the `Main Branch protect` ruleset, so they block a merge. The ruleset does not require branches to be up to date, so a merge does not make other PRs stale; `main` CI runs after every merge. The workflow also triggers on `merge_group` (only usable if the repo is organization-owned, see `.docs/lessons/ci-cloud.md`): `build` always runs there (even for docs-only entries), and the `changes` job diffs against `github.event.merge_group.base_sha`. The job is a 6-shard matrix: each shard boots its own Foundry and runs
`test:e2e:regression -- --shard=N/6`; `test:e2e:operators` runs only on shard 1 and `test:e2e:visual` only
on shard 4, so each runs exactly once. `playwright.config.js` sets `fullyParallel: true` with `workers: 1`:
that makes `--shard` split individual tests rather than whole files (otherwise the 15-minute
`regression-item-sheets` file bounds a shard), while each Foundry still runs one test at a time. Never raise
`workers` above 1 — tests share one world, one login and one game clock. Specs therefore must not depend on
state left by an earlier test in the same file, because the tests of a file can land on different shards.
Raise `shard`/`shard_total` in the matrix to add shards. `test:e2e:operators` stays a separate step
because it's GM-only and silently skips for a non-GM user, which is easy to miss if folded into a larger bundle.
`test:e2e:visual` stays separate and keeps its own `continue-on-error: true` because it needs
committed screenshot baselines and is prone to environment-specific pixel drift — see below.

`tests/e2e/regression-visual-actor-sheets.spec.js` uses Playwright's `toHaveScreenshot`
(config in `playwright.config.js`) instead of the old manual PNG capture. Baselines aren't
generated automatically — run `npx playwright test regression-visual-actor-sheets --update-snapshots`
against a live instance and commit the resulting `*-snapshots/` directory before relying on it.

### SCSS compilation

```bash
npm run build:css   # SCSS → css/sla-industries.css (required for local Foundry dev)
npm run build       # css + dist/ (release tree)
npm run package     # dist/ → sla-industries.zip
npm run validate:dist    # assert dist/ matches system.json
npm run validate:package # also validate zip layout
npm run watch       # live SCSS recompile
```

SCSS uses the module system (`@use` / `@forward`; `@import` is deprecated). A partial that needs `$` variables or mixins starts with `@use '../utils/variables' as *;` and/or `@use '../utils/mixins' as *;` (it no longer inherits them from the entry file). `sla-industries.scss` `@use`s the CSS-emitting partials in cascade order, `global/theme-new` last. `sheets/actor/_index.scss` and `sheets/item/_index.scss` `@forward` their parts. `sheets/_actor.scss` pulls in `actor/index` with `meta.load-css` mid-file on purpose: a `@use` must be first in a file, which would move that CSS to the top and change the cascade.

### GitHub release

See [`RELEASE.md`](../RELEASE.md) for the full release process, including pre-release candidates and the stable promotion checklist.
