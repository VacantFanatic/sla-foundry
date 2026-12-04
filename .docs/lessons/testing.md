# Lessons: testing

Test design pitfalls: unit vs e2e, locators, mutation checks, mocks, Playwright behavior.

- **An e2e assertion on "a chat message matching X exists" can pass for the wrong reason.**
  `regression-actor-sheets.spec.js`'s "stat roll posts to chat" polled `game.messages` for any
  `STR CHECK` card and stayed green after stat rolls gained a confirm dialog and the test never
  confirmed it — an earlier test in the same shared world had already posted a matching card.
  When a roll's UX changes, assert on a message count taken immediately before the click (as
  `regression-roll-dispatch.spec.js` does) rather than on message content that earlier tests may
  have left behind.
- **Test the full data lifecycle, not just the logic that consumes a value.** Pure-function
  tests for the ammo modifier getters were thorough and all passed, but nothing ever tested
  that the Reload flow (`reload.mjs`) actually produces the value those getters read. A
  feature can be 100% correct and covered where you're looking and still be completely
  unreachable in practice because the upstream step that feeds it was never wired up. When
  a fix depends on another part of the system producing a value, add (or at least manually
  trace) coverage for that producing step too, not only the consuming step.
- **A test that hand-constructs its input can validate the wrong shape entirely.** The first
  fix for Active Effect ADD-mode detection (commit `39e7fd9`) added tests and passed them,
  but every test — unit and E2E — hand-built change rows using a numeric `mode`, including
  one that assigned `mode: CONST.ACTIVE_EFFECT_CHANGE_TYPES.add` assuming that constant was
  numeric. It isn't: Foundry v14 renamed the canonical field from `mode` (number) to `type`
  (a plain lowercase string — see the corrected claim and the issue #359 entry below for what
  that constant actually contains), and the E2E test's constant access was even wrong-cased
  (`.add` vs. the uppercase `.ADD` this fix mistakenly assumed existed), so it silently
  exercised `mode: undefined` instead of the v14 path it claimed to cover. The fix "worked"
  against its own tests while leaving the real-world bug (#330) completely unfixed. When a
  test constructs a data shape by hand instead of using the real producing API/UI, verify
  that shape against the actual runtime's current schema/constants before trusting it — a
  green test suite only proves the code satisfies its own tests, not that the tests match
  reality. **Correction (issue #359 session):** the parenthetical above originally claimed
  `CONST.ACTIVE_EFFECT_CHANGE_TYPES.ADD === "add"` — confirmed live against a running Foundry
  v14.367 instance that this is false. See the dedicated entry below for the real shape; this
  wrong claim is exactly what caused the #359 fix to initially ship with the same class of bug
  before live verification caught it.
- **A test mock that doesn't reference the real schema can drift from it silently.**
  `tests/unit/roll-math.test.mjs`'s `buildEbbDamageFormula` tests mocked
  `item.system.dmg` — a field never declared on `SlaEbbFormulaData` (the real field is
  `damage`) — and only passed because of a dead `item.system.dmg || item.system.damage`
  fallback in `roll-math.mjs`/`weapon-gates.mjs`/`weapon-rolls.mjs`. Removing that fallback
  (itself flagged because `dmg` was never declared anywhere) broke the test, which is what
  surfaced the mismatch. A green test that only passes because of a dead code path is a
  sign the test's input shape is wrong, not that the dead path is safe to keep — when
  deleting a fallback or branch believed unreachable, re-run the full suite and treat any
  resulting failure as a bug in the test, not a reason to keep the fallback.
- **Not all Foundry state is per-test.** Actors and items created in a test are cleanly
  scoped (create, assert, delete), but world settings (`game.settings.get`/`set`),
  `game.user.hotbar`, and world-level Macros are shared, persistent state — a test that
  flips a setting or assigns a hotbar slot without restoring/clearing it afterward leaks
  into every later test and into the GM's real session. Capture the original value before
  changing shared state and restore it in the same test (see the `applyRangedModifiers` and
  `executeEbbRoll` E2E specs), and delete any Macro or clear any hotbar slot a test creates.
- **Don't fake canvas/token state you can't verify against a live Foundry instance.**
  Functions that read `game.user.targets` or `canvas.tokens.controlled` (target/token-
  dependent gating, range checks) can't be safely tested by constructing fake Set-like
  objects without a running instance to confirm the override actually works. Prefer testing
  the real default (no target/token selected — often the only state reachable without a
  placed scene token anyway) and leave the token-present branch as a documented gap rather
  than guessing at an internal API shape; `canvas.grid`, by contrast, is safe to
  temporarily overwrite wholesale for a deterministic distance stub since it's a plain
  object property, not a derived/live collection.
- **`devices['Desktop Chrome']` in `playwright.config.js` silently overrides the top-level
  `use.viewport`, and "fixing" that to the documented 1920x1080 can destabilize the whole suite
  in a GPU-less sandbox.** `playwright.config.js`'s top-level `use` declares
  `viewport: { width: 1920, height: 1080 }`, but the `chromium` project's `use: { ...devices['Desktop
Chrome'] }` spreads in that device preset's own `viewport: { width: 1280, height: 720 }` —
  project-level `use` wins the merge, so every E2E test has actually always run at 1280x720, not
  1920x1080. This is real and reproducible (confirmed via a live `page.evaluate(() =>
window.innerWidth)` inside a running test), and it explains genuine "element is outside of the
  viewport" failures for UI docked near the right edge (e.g. the chat sidebar's per-message action
  buttons in `regression-dialogs.spec.js`'s Luck dialog test). The instinctive fix — re-asserting
  `viewport: { width: 1920, height: 1080 }` in the project's `use` to match the documented intent —
  is _not_ safe to apply blindly: in this sandbox's software-rendered, GPU-less headless Chromium
  (`--use-angle=swiftshader-webgl`), doubling the rendered pixel count reproducibly broke the
  _entire_ suite (two independent clean `nohup`-backgrounded runs both went from 7-9/10 passing to
  3/10, with page/browser crashes and "element was detached from the DOM" errors), while reverting
  the viewport back to the accidental 1280x720 immediately restored full stability. When an element
  is genuinely visible but sits outside whatever viewport is in effect, prefer a viewport-independent
  fix — `await locator.evaluate((el) => el.click())` dispatches a real DOM `click` event without
  requiring on-screen mouse coordinates — over widening the viewport to chase it; don't assume a
  config value documented as "intended" is safe to actually apply without testing for exactly this
  kind of environment-specific regression first. **Update, same investigation:** the accidental
  1280x720 isn't just a Playwright-actionability quirk — it's genuinely below Foundry's own
  minimum supported resolution, so Foundry displays a persistent "screen resolution too small"
  warning toast that intercepts pointer events for anything behind it. This directly broke
  `regression-sla.spec.js`'s Settings test (clicking into the settings config app hung at
  1280x720) — not a stale selector as first suspected. Scoping `test.use({ viewport: { width:
  1920, height: 1080 } })` to just that one test _did_ make the warning go away, but it also
  reproduced the same rendering flakiness the paragraph above warns about (two separate runs of
  the identical scoped-viewport test gave different, non-deterministic results — one found every
  setting label instantly, the next couldn't find even the first one after 15s), so it's not a
  safe fix either, even scoped to a single test. The warning toast renders into `#notifications` —
  the exact container `dismissFoundryNotifications()` already knows how to clear — and can
  reappear after the initial dismissal; re-calling `dismissFoundryNotifications(page)` immediately
  before the click it was blocking fixed it reliably (confirmed clean twice in a row) at the
  ordinary, stable 1280x720 viewport, no viewport change needed at all. When something a viewport-
  driven Foundry warning is blocking, look for a way to dismiss the warning itself before reaching
  for a bigger viewport — this sandbox's software rendering makes viewport size itself the least
  reliable lever to pull. **Update, later session:** that instability was specific to the full jump
  to 1920x1080 (a ~2.25x increase in rendered pixels), not to changing the viewport at all. Raising
  it only to Foundry's own documented minimum (1366x768, a ~1.13x increase — enough to clear the
  "screen resolution too small" warning permanently, not just paper over one blocked click) was
  confirmed safe: 23 UI-heavy tests across `regression-accessibility`, `regression-actor-sheets`,
  and `regression-dialogs` ran back-to-back with zero failures, and the warning was confirmed gone
  via direct console capture. `playwright.config.js` now sets `1366x768` in both the top-level
  `use.viewport` and (since the `chromium` project's `devices['Desktop Chrome']` spread still wins
  the merge) the project's own `use.viewport`. The dismiss-the-warning workaround above is still the
  right call for one-off blocked clicks discovered mid-session, but for the suite as a whole, a
  small, deliberately-sized viewport bump is a legitimate fix — don't assume all viewport changes
  are equally risky just because one large one was.
- **A spec file missing `test.describe.configure({ timeout: 60_000 })` fails intermittently in
  this sandbox, but that's only ever _part_ of the explanation — verify the rest before blaming
  the environment.** While adding shield tests to `tests/e2e/regression-damage.spec.js`, several
  tests — including pre-existing ones I hadn't touched — failed with a bare 30-second timeout or a
  damage-pipeline assertion mismatch that looked like a real regression. `regression-item-sheets
.spec.js`/`regression-actor-sheets.spec.js` already carry `test.describe.configure({ timeout:
60_000 })` (this sandbox's `joinGame`/`waitForSLASystem` overhead alone can approach Playwright's
  default 30-second timeout under load) but `regression-damage.spec.js`/`regression-chat-render
.spec.js` never got it — adding it there was necessary, but **not sufficient**: two of the
  "flaky" failures were real, pre-existing bugs unmasked only once the timeout stopped hiding them
  (see the next two entries). Confirmed the timeout fix and the two real bugs were separate things
  by stashing the entire shield changeset and re-running the untouched spec file against a freshly
  restarted Foundry container — the exact same 4 failures reproduced on pristine code, proving they
  predated this PR and weren't caused by the shield feature. When a test looks flaky in this
  sandbox: add the timeout override if missing, then isolate the still-failing case into a
  throwaway one-off spec and step through it by hand before writing it off as "environment noise."
- **A green test suite can just mean the tests verify the implementation instead of the spec.**
  The first cut of `computeArmorMitigation`'s shield support (#351/PR #355) degraded _both_ the
  body armor's and an active shield's `system.resistance` by the full AD on the same hit. That's
  wrong — the PP949 Breacher Shield rule is explicit that "all AD will be inflicted against it
  [the shield]" once it's blocking, i.e. the two pools are mutually exclusive per hit, never both
  debited. The bug shipped in an RC anyway because the unit/e2e tests written alongside it
  asserted exactly that (both-debited) behavior — they were derived from re-reading my own code,
  not from re-reading the rule text, so they passed consistently and proved nothing beyond "the
  code does what the code does." It was only caught by a human re-checking a live damage roll
  against the actual rulebook wording. When a new mechanic is built directly from a rules
  citation, write the test's expected values from that citation before looking at the
  implementation's output — asserting `result.armorRes` against whatever the code just produced
  is circular and will happily encode a misreading forever.
- **A click-handler test built from a hand-constructed DOM element proves the handler works, not
  that a user can ever reach it.** Issue #369 was the same underlying feature as #363 (Item/Gear
  Active Effects not applying to the actor) recurring after #363 shipped a fix and a passing e2e
  test for it. That test (`regression-sheet-click.spec.js`, "issue #363: equipping gear via
  item-toggle...") synthesizes a `.item-toggle` element by hand (`document.createElement`) and
  calls `handleSheetClick` directly — it correctly proves `SlaItem#setEquipped()` →
  `applyItemEffectsToActor()` works once invoked, but it never renders the real
  `templates/actor/parts/inventory-tab.hbs` template, so it couldn't catch that the template's own
  `{{#if (or (eq item.type "weapon") (eq item.type "armor"))}}` gate never emitted that control for
  Item/Gear rows at all — on the character sheet or the NPC sheet, since both include the same
  partial. A GM had no way to equip Gear from the Inventory tab, so the otherwise-correct handler
  was simply unreachable. Fixed by widening the template condition to include `item`, and by adding
  a companion test that renders the actual sheet, switches to the real Inventory tab, and asserts
  the control is visible before clicking it. When a fix depends on a UI control (a button, a
  toggle, a checkbox) to trigger already-correct logic, a test for that fix needs at least one case
  that renders the real template and asserts the control's visibility — a synthetic/hand-built
  DOM element is fine for exercising the handler in isolation, but it cannot catch "the control
  never appears in the first place," which is exactly the class of bug this was.
- **A "class applied correctly" e2e assertion can pass while the feature is completely invisible
  — check the computed style too, not just `class`.** The Move AE-boosted highlight (new
  `sla-move-ae-boosted` class, `color: var(--sla-success)` in `src/scss/sheets/_actor.scss`)
  shipped with e2e tests asserting `toHaveClass(/sla-move-ae-boosted/)`, which passed — but a
  live GM screenshot showed no color at all. Root cause: two pre-existing rules elsewhere in the
  same file outranked the new one for the two contexts that actually render Move —
  `.threat-box input { color: #000 !important; }` (Threat sheet inputs: nothing but another
  `!important` beats `!important`) and `&.sla-move-box-mode-play .sla-move-play-val { color:
#eee; }` (Operative play-mode span: 3 classes beats the new rule's 2, regardless of source
  order). The class was present in the DOM exactly as asserted; the color simply never rendered.
  Fixed by adding `!important` to the new rule (matching this file's own established pattern —
  see `.sla-stat-readonly`/`.sla-stat-hint`-adjacent rules already doing the same at line ~384 for
  the identical reason) and by strengthening the e2e tests to also assert
  `toHaveCSS('color', 'rgb(57, 255, 20)')` — confirmed these new assertions actually fail against
  the pre-fix CSS (reverted it, reran, watched both tests fail with the exact wrong-color value,
  then restored the fix and reran green) before considering the regression test meaningful. When
  adding a CSS class meant to make something visually distinct, grep the same stylesheet for
  every existing rule matching the same element/class combination before assuming a plain
  (non-`!important`, ordinary-specificity) rule will win — and assert the actual computed property
  in the test, not just the class name, since a class can be correctly applied and still be a
  no-op.
- **A mutation check can show your own explanation was wrong.** Reverting the `delete data.start` line
  did not fail the duration test: an effect authored on an item has no `start` for Foundry to reuse, so
  the "copy would expire instantly" story I had written was unverified. The line stays as a safeguard,
  with a comment that says only what was checked.
- **A scene-control tool is keyed by id and rendered as `button[data-action="tool"][data-tool=<name>]`.**
  `getSceneControlButtons` receives an object (`controls.tokens.tools`), not an array; a `button: true` tool
  resolves on click without becoming the active tool, and `visible: game.user.isGM` hides it from players.
- **A live "is it overdue" check can hide a missing persistence step in a test.** The first version of the
  "duration typed in after the time passed" test passed even with the recheck hooks disabled, because the
  derived math zeroes an overdue bonus by itself and the test only read the STR total. Assert on the stored
  flag (`toObject().duration.expired`) that the feature is responsible for, and run the mutation check:
  it only means something once reverting the code makes the test fail.
- **A mutation that does not apply proves nothing; check it landed.** Two of my mutation runs "passed"
  because a `sed` pattern no longer matched the Prettier-formatted source. Print a count or the changed line
  after each mutation (and `diff` the restored file) before reading the test result.
- **A `.last()` sheet locator goes stale; click by a unique id in one in-page step.** In CI the armor
  equip-toggle test passed `toBeVisible()` and then `toggle.evaluate(...)` waited out the whole 30s test
  timeout, because `sheet = page.locator('form.application.sla-industries.actor').last()` re-resolves on every
  use and a re-rendered sheet (or a previous test's sheet still closing) changed what it pointed at. Item ids
  are unique in the document, so `clickEquipToggle()` in `regression-sheet-click.spec.js` queries the row
  directly and clicks inside `waitForFunction`. `closeApplicationWindows()` now awaits each `app.close()` for
  the same reason. Rule: after a visibility assertion, do not assume the locator still resolves later; for
  re-render-prone sheets, resolve and act in one in-page step.
- **`expect.poll` defaults to a 5s timeout regardless of the test timeout.** The Configure Settings test had a
  120s budget but its poll on `game.settings.get` still gave up after 5s on a loaded runner, leaving the old
  value (`Expected: false / Received: true`). When polling for something that round-trips through the server,
  pass an explicit `timeout`.
- **Pressing Escape with no window open opens Foundry's main menu, and its `dialog#menu` then swallows every click.**
  PR 415 made `closeApplicationWindows` await each `app.close()`; its trailing `Escape` then fired on an empty
  screen, and `regression-item-sheets.spec.js` "when this effect applies selector" (which closes windows inside
  a loop and keeps clicking) failed 3 of 3 on shard 2 with `<dialog id="menu"> ... intercepts pointer events`.
  It reproduced locally 100% and passed after the fix: Escape is now pressed only while a
  `.application.window-app` is still on screen. Tests that call the helper only at the end never noticed,
  because the next test reloads the game. When a helper's timing changes, run a test that uses it mid-test,
  not just end-of-test callers.
- **A mutation check can show that a test passes for a different reason than you think.** Disabling the Blind toggle fallback in
  `resolveRollMode` left the header-toggle test and a hotbar test green, because the click path computes blind on its own before the
  fallback is reached. Only a test that opens a dialog or calls an executor with no options exercises the fallback. Rule: after writing a
  test for a fallback, break the fallback and confirm that exact test fails.
- **Adding a prompt to a click path strands every spec that clicks it, and a hand-picked subset of specs will miss some.** The roll-visibility
  prompt (issue 420) made a plain stat or skill click wait for a dialog, so four specs that "click STR and expect a chat card" hung
  (`regression-dialogs`, `regression-roll-dispatch`, `regression-actor-sheets`, `regression-npc-sheet`). A subset chosen by feature name
  found two; a grep for `data-roll-type="stat"` / `handleSheetRoll` / `.rollable` across `tests/e2e` found the other two. Rule: when a change
  alters what a shared control does, grep the whole `tests/e2e` tree for that control's selector instead of picking specs by name, and update
  the tests in the same change. Shift-click is the intended way to skip the prompt in a test that is about something else.
- **Visual baselines that were never committed fail every run.** `regression-visual-actor-sheets.spec.js` calls
  `toHaveScreenshot()` with no `-snapshots/` directory, so it failed in CI from the start. It now skips until baselines
  exist; generate them from CI's own browser, not a sandbox, so the pixels match.
- **An unrendered ("ephemeral") sheet only has what `createEphemeralSlaSheet` gives it.** Hotbar
  macros and the GM Combat HUD run sheet actions on an object built with
  `Object.create(SheetClass.prototype)` (`module/helpers/sla-hotbar.mjs`). Hotbar macros only ever
  hit `triggerItemRoll`, so this worked for a long time. The Combat HUD routes every loadout click
  through `handleSheetClick`, though, and that function checks `sheet.isEditable` before the
  reload and item-edit branches. Foundry's `DocumentSheetV2#isEditable` getter reads
  `this.options.editPermission`, and `this.options` is never initialised on an unrendered sheet,
  so the getter throws a `TypeError`. The fix was to give the ephemeral sheet its own `isEditable`
  (`actor.isOwner`) and a no-op `render`. When you reuse a sheet-coupled helper without a rendered
  sheet, grep the path for `sheet.<getter>` / `sheet.render` / `sheet.element` / `this.options`.
  Then exercise that exact branch in a live Foundry. A test that only covers the roll path won't
  reach the others.
- **A head wound adds Stunned and Bleeding by itself, so a test that then toggles Bleeding flips it OFF about half
  the time.** `regression-read-only-wounds.spec.js` failed roughly one run in three: the owner clicked the head slot,
  then clicked the Bleeding toggle, and `toggleStatusEffect` removes a status that is already on. The wound hook adds
  both statuses a few hundred milliseconds after the update, so which came first depended on timing (it was first
  blamed on a lost click during the re-render). Use a condition nothing adds automatically (Prone) after a wound, and
  before blaming a race, snapshot `actor.effects` over time.
- **Playwright waits forever to click an `aria-disabled` control.** Its "enabled" check includes `aria-disabled`, so a
  plain click on a control that is deliberately disabled waited out the whole test timeout; use
  `click({ force: true })` when asserting that a disabled control does nothing.
- **A second element with an existing class breaks strict-mode locators in other specs.** The vitals strip added a
  second `.sla-hp-bar__fill` and the effects no-results message a second `.sla-effects-empty`; two older specs failed
  with "strict mode violation" only in the full run. After adding markup that reuses a class, grep `tests/e2e` for
  that class and scope the locators (`.sla-vitals-col .sla-hp-bar__fill`, `li.sla-effects-empty`).
- **A GM cannot see player-only UI, so a GM-mode e2e test proves nothing about it.** The XP dialog's skill and
  discipline panels render only in player mode (`{{#if isGM}}` shows the ledger form instead), and the e2e user is
  a GM. The #471 spec therefore overrides `game.user.isGM` with `Object.defineProperty` before opening the dialog
  and restores it afterwards; a test that opens the dialog as the GM passes whether or not the Ebb panel is gated.
- **`createEmbeddedDocuments` does not return the documents in input order.** A test that took `created[0]` as "the
  weapon" got the trait that was created in the same call. Find by type or name.
