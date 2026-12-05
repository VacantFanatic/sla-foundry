# Lessons: ci-cloud

CI, cloud Foundry/build/install, releases, process and tooling workarounds.

- **A new module or template isn't served to a running Foundry until `dist/` is rebuilt and
  re-installed, and a missing file looks like a broken feature, not a stale install.** Issue
  #422: the new `situational-roll-dialog.mjs` and `roll-modifier-dialog.hbs` returned HTTP 404
  from the already-running Foundry (it serves the `dist/` copy installed at session start), so
  every new e2e test failed with "dialog never appeared" — including ones that looked unrelated.
  `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:30000/systems/sla-industries/<path>`
  tells you immediately. Re-install with `FOUNDRY_DATA_DIR=/root/foundry-data bash
scripts/cloud-foundry.sh prepare` (without the variable it installs into
  `/home/ubuntu/foundry-data`, which the container doesn't mount). Also: a test that passes alone
  but fails in a batch usually means state leaked from the previous test.
- **CI shard 2 "flaking" on `regression-ebb-heal` and `regression-dialogs` was test budget, not a
  leaked window or a selector collision — and the previous entry's per-file rule was the thing that
  didn't scale.** Main commits 44a72e5 and f35716c and PR #442 failed with every heal test at ~37s
  and the dialogs "Simple content dialog" / "Luck dialog" tests on a `locator.click` still retrying
  (`<html> intercepts pointer events`) when the budget ran out. The leads that looked plausible were
  all ruled out by reading the code: every test starts with `page.goto('/join')` in a fresh browser
  context, so no window or client setting (the Combat HUD toggle lives in localStorage) can leak from
  an earlier spec into a later one, and the HUD (#439) and Game Clock, which share the
  `.sla-dialog-window` class, never exist inside a dialogs test; #440's Blind toggle only touches the
  _actor sheet_ header. The real cause: `regression-ebb-heal.spec.js` never set
  `test.describe.configure({ timeout })` (the exact omission the previous entry warns about), so it
  inherited Playwright's 30s default, and its tests cost ~13s unloaded here but ~37s on CI. The dialogs
  spec's 60s had almost no headroom either (~25s unloaded; every click costs 1-1.7s under software
  rendering). The `<html> intercepts` line is just the last retry in the log when the budget expired,
  not a real overlay: sampling `document.elementFromPoint` at the close button's centre while the
  dialog opened always returned the button. Reproduced by oversubscribing this 4-core box with 40
  busy-loop `node` processes (`for i in $(seq 40); do (node -e 'while(true){}' &); done`, `pkill -f
'while(true)'` afterwards): the heal tests then fail with `Test timeout of 30000ms exceeded` while
  an unloaded run passes, and the fixed specs pass under the same load. Fixes: a 60s default
  `timeout` in `playwright.config.js` so a spec can no longer fall back to 30s by forgetting, explicit
  90s/120s overrides on the two specs, an `afterEach` that deletes the heal caster even when an
  assertion throws, and `tests/unit/e2e-timeouts.test.mjs` which fails if the default or any per-spec
  override drops below 60s. Rules for next time: (1) when a CI-only e2e failure looks random, compare
  the test's unloaded duration here against the CI duration before theorising — a ~3x ratio against a
  30s/60s budget is the whole story; (2) reproduce slowness locally with CPU oversubscription instead
  of guessing; (3) a "`locator.click` timeout" is the test budget running out wherever the click
  happened to be, so read the _first_ slow step, not the last log line. Not fixed here: the first test
  of a fresh CI world can still hit Foundry's welcome `tour-overlay`, which starts after
  `dismissFoundryNotifications` ran (all tours are still `unstarted` at that point); the retry passes,
  so it costs a retry, not a failure.
- **A Foundry setup-page automation that clicks blind can fail identically for two unrelated
  reasons, and the error message doesn't distinguish them.** `scripts/foundry-bootstrap.mjs`'s
  world-launch flow (`launchFromSetup`) failed with `element is not visible` on `li.world` in two
  separate sessions, for two different root causes: (1) an auto-started Foundry "Backups Overview"
  tour renders a `.tour-overlay` that intercepts pointer events on the whole page, unrelated to
  world/system state — `dismissSetupTours()`'s `Escape`-key + generic `.close` click didn't
  dismiss it; the actual control is `aside.tour-center-step [data-action="exit"]`; and (2) the
  "Game Worlds" tab header (`h2[data-action="tab"][data-tab="worlds"]`, not an `<a>` — an earlier
  attempted fix guessing `a[data-tab="worlds"]` matched zero elements and silently no-op'd) is
  itself `disabled` by Foundry whenever the setup page's package scan doesn't recognize the world's
  required system as installed (see the `FOUNDRY_DATA_DIR` entry above for why that happens) — no
  amount of clicking makes a `disabled` tab's content visible. Both produce the exact same
  Playwright timeout on the exact same locator, so treat that error as ambiguous: inspect the
  actual tab header's `class` list and check server logs for `Metadata validation failed` before
  assuming the click logic itself is wrong.
- **A pre-release tag's commit doesn't prove what the published rc zip contains.** While preparing
  the 2.12.0 stable release, `git ls-remote --tags` showed `pre-2.12.0-rc5` pointing at `e00b7b1`,
  a commit from before the Blueprint News item type (#398) merged, so the item looked untested and
  a new rc6 seemed necessary. The GitHub pre-release was published about 30 minutes after that
  commit, though, and its `sla-industries.zip` asset does contain
  `module/sheets/item/item-blueprint-news-sheet.mjs` and `item-blueprint-news.hbs`. The feature had
  already been tested on the dev server. The release asset is what testers install from
  `latest-pre`, so when a release decision depends on whether a change was in an rc, check that
  rc's zip (`unzip -l sla-industries.zip`) or ask the maintainer. Don't infer it from
  `git merge-base`/`git show <tag>:...` alone.
- **`npm run build` does not refresh the system Foundry is serving, so a new e2e test can fail for
  the wrong reason.** Adding the item Effects tab change summary, the first e2e run failed 2 of 16
  item-sheet tests, including an assertion from the previous PR. The cause was
  `/root/foundry-data/Data/systems/sla-industries` still holding the old build; only
  `cloud-foundry.sh prepare`/`start` copies `dist/` there. Before trusting an e2e result in a cloud
  session, `diff -rq dist /root/foundry-data/Data/systems/sla-industries` (the `packs/` extras are
  expected) and `cp -a dist/. /root/foundry-data/Data/systems/sla-industries/` after any rebuild.
  A test that fails on the stale build and passes after syncing is also a cheap proof that it
  exercises the new code. Running `npx playwright test` directly also needs the temporary
  `executablePath` patch in `.docs/CLOUD_ENVIRONMENT.md`; revert it before committing.
- **Two Foundry instances can run on one license key at the same time (tested locally); contention, not
  licensing, is the limit.** To check that CI sharding was viable, a second `felddy/foundryvtt:14` container
  (fresh data dir, same `FOUNDRY_LICENSE_KEY`, same `--hostname foundry-server`) was started alongside the
  first. It signed its own license ("License signature successfully created"), both stayed active, and two
  Playwright runs executed against them at once with no license errors. The same specs failed (5 of 44) only
  while both ran together on a 4-core box and passed alone on the same instance, so give each shard its own
  runner rather than co-locating them. This was a same-machine test: the first sharded CI runs are still the
  real confirmation, so watch them for license errors. Also, `start-foundry.sh` and `cloud-foundry.sh` hardcode
  the container name `foundry` (`docker rm -f foundry`), so a second local instance has to be started by hand.
- **Run `cloud-foundry.sh` with `FOUNDRY_DATA_DIR` set to the directory the session hook used.** Its default is
  `/home/ubuntu/foundry-data`; in a Claude Code on the web session the hook uses `/root/foundry-data`. Running
  `bootstrap` with the default created a second, empty data dir, removed the running container's
  `options.json.lock` (`ENOENT ... options.json.lock` in the container log) and left Foundry stuck at
  `foundry:starting`. `docker restart foundry` with the right dir recovered it.
- **Audit that every spec file is reachable from a CI script, not just the ones you touched.** The three
  timed-effect and clock specs (`regression-effect-duration`, `regression-effect-expiry`,
  `regression-game-clock`, 19 tests) were added with features but never put in `test:e2e:regression`, so they
  never ran in CI; a script found them by diffing `tests/e2e/*.spec.js` against the files named in the three
  `test:e2e:*` scripts. All 19 passed the first time they were run (about 11 minutes, the two set-date tests
  take 2 to 2.5 minutes each), so nothing had rotted yet. When adding a spec, add it to a script in the same
  change.
- **Sharding results (first run on `main`, 2 shards): 60 min against 97 min, with the shared license fine.**
  Both runners started Foundry with the same `FOUNDRY_LICENSE_KEY` at the same time and ran cleanly, so
  concurrent CI runners on one license work. File-level shards were balanced (55.5 vs 56.3 min) but the
  15-minute `regression-item-sheets` file caps how far file-level sharding can go. `fullyParallel: true` with
  `workers: 1` makes `--shard` split individual tests, so the matrix can grow to 4. Keep `workers: 1`:
  two Foundry instances on one 4-core box already caused timeouts, and tests share one world, login and clock.
- **A GitHub Actions job is skipped when anything upstream of it was skipped, unless its `if` has `always()`.**
  The `e2e` job (`needs: build`) never ran on pull requests: `changes` was skipped on PRs, `build` survived
  that with `always()`, but `e2e` had no status function, so it inherited the skip. Every PR run finished in about
  30 seconds, and only pushes to `main` (an hour-plus run at the time) exercised the E2E suite. The tell was the
  run duration and a skipped job whose name still showed the raw `${{ matrix.shard }}` placeholder. When a job
  depends on a chain with a conditional job, give it `always()` plus an explicit `needs.<job>.result == 'success'`.
  Fixed in `.github/workflows/main.yml`; docs-only changes are filtered by the `changes` job on both events.
- **A required matrix check that is skipped never reports its real names, so the PR blocks forever.** The
  `e2e` job is skipped for docs-only changes by a job-level `if`, and GitHub then reports one skipped check
  named with the raw `${{ matrix.shard }}` placeholder, not `e2e (shard 1/6)` to `e2e (shard 6/6)`. The ruleset
  requires those six names, so a docs-only PR was `mergeable_state: blocked` with auto-merge waiting. The
  `e2e-docs-only` job in `main.yml` has the same `name` and matrix and runs only when `docs_only == 'true'`,
  so each required name is reported (as a pass) either way. Keep its `if` the exact complement of `e2e`'s.
- **Playwright in this cloud image can ask for a different Chromium build than the one installed.** `npx playwright
test` failed with "Executable doesn't exist ... chromium_headless_shell-1217" while 1243 was present. Don't run
  `playwright install`; point a throwaway config's `launchOptions.executablePath` at `/opt/pw-browsers/chromium`.
  Run `FOUNDRY_DATA_DIR=/root/foundry-data bash scripts/cloud-foundry.sh prepare` (the session hook's data dir) to
  deploy a build into the running Foundry; without it the script writes to `/home/ubuntu/foundry-data`, which the
  container does not read.
- **Documentation that points at "the pattern to copy" must be checked against the files it names.** DEVELOPER.md told
  contributors to follow "any of the four templates under `templates/dialogs/`" for the no-inline-style pattern; the XP
  dialog had 68 inline styles and the Ebb cast dialog 8, so the doc was steering people toward the anti-pattern. A
  template-scan unit test (`dialog-templates.test.mjs`) now backs the claim. Same file revealed three more traps: a
  confirm dialog built with the default `showCancel: false` had no Cancel button (destructive confirms had only the
  window's close control); an item name interpolated into dialog HTML without `escapeHTML`; and replacing
  `style.display = 'none'` with a CSS-hidden default requires switching every JS toggle to `hidden`, or the element
  never shows again.
- **Foundry v14 build 370 changed the Join Game form, which breaks every authenticated e2e spec at `joinGame`.**
  The form is now `<select id="join-username" name="userId">` (option value = user id, text = name) plus
  `input[name="password"]`; the fixtures and `scripts/ensure-foundry-user.mjs` still wait for the old
  `input[name="username"]`. It fails the same way in CI (Playwright's own Chrome 147) and in this sandbox, with
  "Waiting for /join user list..." until timeout, so it is not a browser-version problem. The unpinned
  `felddy/foundryvtt:14` image picked up build 370, so the failure appeared with no repo change. Rule: when every
  authenticated spec fails at login at once, dump the live form (`page.evaluate(() => document.forms)`) before
  blaming the environment, and consider pinning the Foundry image tag in CI so a platform build can't change the login form
  under an unrelated PR. Fixed by handling both controls in `fixtures.js` and `ensure-foundry-user.mjs` (PR 426). A throwaway Playwright config outside the repo (`require` the repo config and set
  `launchOptions.executablePath` to `/opt/pw-browsers/chromium`) still avoids editing `playwright.config.js` here.
- **When a merge brings in a refactor of the code you just changed, redo the change on top of it, do not pick a side.**
  Main replaced the inline roll-modifier note in the stat, skill and Ebb rolls with one shared `buildRollModifierNote`;
  keeping my localized inline copies would have localized dead code. Take the refactor, then localize the shared function.
- **A red `main` e2e run hides which failures are yours.** Five different e2e specs had gone stale against the live markup
  (damage-card regex still expecting `<span>`/`<strong>` instead of `<dl>`, a toxicant card with no `dl.sla-chat-facts`,
  an NPC stat roll that now opens a dialog instead of posting a message, Foundry v14's file picker using
  `id="file-picker"` rather than a `.filepicker` class) while every PR shipped "not my failure". Reproduce each failing
  spec against a live Foundry before deciding it is flaky, and remember the sandbox serves the system from
  `/root/foundry-data` while `scripts/cloud-foundry.sh prepare` defaults to `/home/ubuntu/foundry-data` — pass
  `FOUNDRY_DATA_DIR=/root/foundry-data` or your template edits never reach the running Foundry.
- **`npm version` could never promote the changelog, because a prose line matched the heading search.**
  `scripts/version.mjs` located the Unreleased section with `indexOf('## [Unreleased]')`, but the changelog
  intro quotes that string in backticks on line 7, so the "section" it found was empty and it always exited with
  "[Unreleased] section is empty" (hit while preparing 2.19.0; releases 2.18.x were prepared by hand). Anchor
  heading searches to a line start (`/^## \[Unreleased\]/m`); `tests/unit/prepare-release.test.mjs` pins it for
  the new release script. It also showed that a script nobody runs end to end rots: the release-PR flow now runs
  `scripts/prepare-release.mjs` on every release.
- **`npm run build` does not redeploy to the running Foundry, and the data dir the script uses may
  not be the one the container mounts.** Issue #423: the first e2e run exercised stale code (HP
  unchanged) because `scripts/cloud-foundry.sh start` copied `dist/` into `/home/ubuntu/foundry-data`
  while the already-running container mounted `/root/foundry-data` (check with `docker inspect
foundry`). Before trusting a failing or passing e2e in a cloud session, grep the _mounted_
  `Data/systems/sla-industries` for a symbol you just added. Also, don't hard-code a max HP in an
  e2e: a default character's derived `hp.max` was 11, not the 20 written into the fixture; read
  `actor.system.hp.max` back instead.
- **A required check that can "pass" without running is worse than a missing one.** The `e2e` job skipped every
  test step when Foundry credentials were absent, and had `continue-on-error: true`, so it reported success. A
  Dependabot-triggered run gets no Actions secrets (only Dependabot secrets), so every Dependabot PR (for example
  #460) showed four green `e2e` shards with steps 6 to 12 all `skipped`, while a run for the same commit started by
  the maintainer ran the real suite. Check what a green check did, not only its colour: list the steps
  (`gh api repos/<owner>/<repo>/actions/runs/<id>/jobs`) and look for `skipped`. A gate must fail when its inputs
  are missing, and secrets a gate needs must exist for every actor that can trigger it.
- **Compare a slow CI job against an unrelated PR before blaming the change under test.** Shard 1 of the 4-shard `e2e`
  matrix timed out at 45 minutes on a Playwright 1.59 to 1.65 Dependabot PR (#465), twice, with all 75 of its tests
  passing but each 1.5 to 3 times slower than on `main`. That looked like the new Playwright, but a labels-only PR
  (#468) hit the same wall in the same hours, and shard 4 there lost its Foundry mid-run and failed every later
  test at about 32 s each. The cause was slow runners with about 75 tests per shard, not the dependency; the PR
  was closed on the wrong diagnosis. Before attributing a timeout to a diff, find a run with no related change
  from the same window, and compare per-test durations (`gh api .../actions/jobs/<id>/logs`). Keep shards small
  enough that a runner twice as slow still finishes: the matrix is now 6 shards, and renaming the checks means the
  `Main Branch protect` ruleset's required `e2e (shard N/M)` names must be updated by the repo owner.
- **A workaround you repeat every session is a bug in the tooling, not a step.** Cloud e2e runs needed a temporary
  `executablePath` edit in `playwright.config.js` (to be reverted before committing) and a manual copy of `dist/` into
  Foundry's own `Data/systems/sla-industries`, because `npm run build` never touches that copy and specs ran against
  stale code. The session-start hook's `npm install` also rewrote `package-lock.json` (npm 10 drops `libc` fields),
  dirtying every session's tree. All three are now fixed in code: the config auto-falls back to the sandbox browser only
  when the pinned one is missing, `tests/e2e/global-setup.js` re-syncs Foundry's copy before each cloud run, and the hook
  uses `npm ci`. When a doc says "temporarily edit X, then revert", fix X so nobody has to.
- **GitHub's merge queue exists only for organization-owned repos; check `owner.type` before proposing it.** With the
  ruleset's "require branches to be up to date" policy, every merge made every other PR stale and forced a resync plus
  a full re-run (build and 6 e2e shards on one Foundry license). A merge queue was added to the workflow
  (`merge_group` trigger) and documented, but the "Require merge queue" rule never appears for a repo owned by a user
  account (`gh api repos/<owner>/<repo> --jq .owner.type` says `User`). The fix here is to turn off the policy in the
  `Main Branch protect` ruleset (owner-only, not doable from a PR); `main` CI catches interactions after merge. If the
  repo moves to an organization, a queue needs every required check to run on `merge_group` and every
  `github.event.pull_request` expression fixed (they are empty there), or queued PRs wait forever.
- **Don't make CI install a package for a one-line need.** The e2e job installed `ripgrep` with `apt-get` only because
  `scripts/cloud-foundry.sh`'s `foundry_join_ready` called `rg` for two string matches. When the runner's apt mirror
  failed ("Unable to locate package ripgrep"), shard 6/6 went red before any test ran, on a PR that only bumped version
  files. The script now uses `grep`, which every runner and container has, and the install step is gone. Prefer
  POSIX tools in scripts that CI and cloud sessions both run; each extra install is a network dependency.
