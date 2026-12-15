# Lessons: ci-cloud

CI, cloud Foundry/build/install, releases, process and tooling workarounds.

## Stale install: the running Foundry serves its own copy

- **`npm run build` does not update the system Foundry serves,** and a missing file looks like a broken feature (#422:
  new module 404, every new e2e "dialog never appeared"; #423: stale code, HP unchanged). Only
  `cloud-foundry.sh prepare/start` copies `dist/` into Foundry's data dir, and `tests/e2e/global-setup.js` now re-syncs it
  before each cloud run. Check with
  `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:30000/systems/sla-industries/<path>` or
  `diff -rq dist /root/foundry-data/Data/systems/sla-industries` (`packs/` extras expected). A test that fails on the stale
  build and passes after syncing proves it exercises the new code.
- **Set `FOUNDRY_DATA_DIR=/root/foundry-data` outside the session hook.** The script defaults to `/home/ubuntu/foundry-data`,
  which the container does not mount (`docker inspect foundry --format '{{ range .Mounts }}...'`). Symptoms: stale code,
  `Metadata validation failed for system "sla-industries"`, the Game Worlds tab disabled ("Requires sla-industries System"),
  or `bootstrap` creating an empty second dir, deleting `options.json.lock` and leaving Foundry at `foundry:starting`.
  Foundry caches its package scan, so `docker restart foundry` after any manual file fix.
- **Fix the tooling, not the step.** The temporary `executablePath` edit, manual `dist/` copy, and `npm install` rewriting
  `package-lock.json` are now fixed in code (browser fallback in config, global-setup sync, `npm ci`). Playwright may ask for
  a Chromium build that isn't installed; use `/opt/pw-browsers/chromium` via a throwaway config, never `playwright install`.
  When a doc says "temporarily edit X, then revert", fix X.
- **A red `main` hides which failures are yours.** Five specs had gone stale (damage card `<dl>`, NPC stat roll now a dialog,
  file picker `id="file-picker"`). Reproduce each against live Foundry before calling it flaky.

## E2E runs in CI

- One stalled `beforeAll` cost a whole shard 45 minutes: every later spec failed at its own join, about 32s per attempt, until `timeout-minutes` cancelled the job. `maxFailures` (15 in CI) now stops the run first, and a failed or cancelled shard dumps the `foundry` container logs and the join page status. Reproduce a join stall on a local Foundry, then check the dump before changing the spec.
- A `beforeAll` that logs in several clients in series can outrun its own budget on a loaded runner, not just a single test. `regression-read-only-wounds` timed out at 180s on CI shard 5/6 (a Playwright "beforeAll hook timeout", reported as a flaky test because the retry ran it again). Its observer and owner joins now run in `Promise.all`, and every spec that joins a second client in `beforeAll` gets `test.setTimeout(300_000)`; `e2e-timeouts.test.mjs` enforces that. Read a hook timeout as the whole hook's budget, not the single slow call.
- **Compare unloaded vs CI duration before theorising.** Heal/dialogs shard "flakes" were test budget: ~13s here vs ~37s on
  CI against a 30s default, and `<html> intercepts pointer events` was just the last retry line. Reproduce slowness with CPU
  oversubscription (40 busy `node` loops). Fixes: 60s default in `playwright.config.js`, `e2e-timeouts.test.mjs`, an
  `afterEach` that deletes fixtures even when assertions throw. A first test in a fresh CI world can still hit the
  `tour-overlay` (costs a retry).
- **Compare against an unrelated PR before blaming the diff.** A Playwright bump "slowed" shard 1 (#465), but a labels-only PR
  (#468) hit the same wall; the cause was slow runners with ~75 tests per shard. Keep shards small (now 6); renaming checks
  means updating the `Main Branch protect` ruleset's required `e2e (shard N/M)` names (owner-only).
- **Sharding:** two shards cut 97 to 60 min on one license key; two Foundry instances on one 4-core box time out, so one
  runner per shard. `fullyParallel: true` with `workers: 1` splits individual tests; keep `workers: 1` (shared world, login,
  clock). `foundry`-named container is hard-coded in scripts.
- **A check that can pass without running is worse than none.** The `e2e` job skipped all test steps without credentials and
  had `continue-on-error`, so Dependabot PRs (no Actions secrets) showed green shards with steps skipped; a job downstream
  of a skipped job is skipped unless its `if` has `always()` plus `needs.<job>.result == 'success'` (PR runs finished in
  ~30s). Look at the steps (`gh api repos/<owner>/<repo>/actions/runs/<id>/jobs`), not the colour; gates must fail on
  missing inputs.
- **Every spec must be reachable from a CI script.** Three effect/clock specs (19 tests) never ran; diff `tests/e2e/*.spec.js`
  against the `test:e2e:*` scripts, and add specs to a script in the same change.
- **Foundry platform builds change under you.** Unpinned `felddy/foundryvtt:14` took build 370, whose Join form is
  `<select id="join-username" name="userId">` plus `input[name="password"]`, breaking every authenticated spec at `joinGame`
  (#426). When all authenticated specs fail at login, dump `document.forms` before blaming the environment. CI now
  follows the newest v14 build on purpose: the `foundry` job in `main.yml` reads the build behind `:14` once per run,
  pins the shards to that exact tag and names it in the job summary, so a break shows which build caused it.
- **Cache the Foundry zip per build, and fill the cache once.** Keyed on `system.json`, every version bump missed the
  cache and six shards fetched the release from foundryvtt.com at once, which answered HTTP 429 (#540). The key is now
  the Foundry build, and the `foundry` job downloads a new build once (`scripts/prime-foundry-cache.sh`) before the shards start.
- **Setup-page automation that clicks blind has two indistinguishable failures** (`element is not visible` on `li.world`):
  the `.tour-overlay` (dismiss via `aside.tour-center-step [data-action="exit"]`) and the Game Worlds tab
  (`h2[data-action="tab"][data-tab="worlds"]`) disabled by a missing system install. Inspect the tab's class list and server logs.
- **Prefer POSIX tools in CI scripts.** Installing `ripgrep` for two matches broke a shard when the apt mirror failed; use `grep`.
- **A skipped required matrix job never reports its real check names, so the PR blocks forever.** Skipped by a
  job-level `if`, `e2e` reports one check named with the raw `${{ matrix.shard }}`, not the six required
  `e2e (shard N/6)` names, so a docs-only PR stays `blocked`. `e2e-docs-only` in `main.yml` has the same name and
  matrix and runs only when `docs_only == 'true'`. Keep its `if` the exact complement of `e2e`'s.

## Releases and repo process

- **A tag's commit doesn't prove what the rc zip contains.** `pre-2.12.0-rc5` pointed before #398, but the zip had the files.
  Check `unzip -l sla-industries.zip` or ask the maintainer.
- **Anchor heading searches to line start.** `indexOf('## [Unreleased]')` matched a backticked quote in the changelog intro,
  so `npm version` always failed (`/^## \[Unreleased\]/m`). Scripts nobody runs end to end rot; `prepare-release.mjs` now
  runs every release and is tested.
- **Merge queues need an org-owned repo** (`gh api repos/<owner>/<repo> --jq .owner.type`). Here the "up to date" policy
  must be turned off in the ruleset instead; a queue also needs every check on `merge_group` and no
  `github.event.pull_request` expressions.
- **When a merge brings a refactor of code you changed, redo the change on top of it** (localize the shared
  `buildRollModifierNote`, not the dead inline copies).

## Docs

- **Docs that make claims or point at "the pattern to copy" must be checked against the code.** DEVELOPER.md recommended the
  dialog templates as inline-style-free while the XP dialog had 68 inline styles (`dialog-templates.test.mjs` now backs it);
  `EBB_SYSTEM.md` claimed Success Through Experience applies to Ebb rolls, contrary to the rulebook and the code. Grep the
  function a doc names when touching related code. Dialog traps from the same pass: `showCancel: false` leaves a destructive
  confirm with no Cancel, item names need `escapeHTML`, and moving `style.display = 'none'` to a CSS-hidden default means
  switching every JS toggle to `hidden`.
- **Unused imports pass without a lint gate.** `module/migration.mjs` imported `NATURAL_WEAPONS` and never used it, and
  `format:check` (Prettier) and `test:unit` both passed. Check a changed file's imports by hand (or grep the symbol) before
  opening a PR, since no ESLint no-unused-vars rule runs in CI. Why review missed it: review read the diff, not the import
  list of the touched file.
