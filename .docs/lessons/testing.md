# Lessons: testing

Test design pitfalls: unit vs e2e, locators, mutation checks, mocks, Playwright behavior.

## A green test must exercise the real path

- **Hand-built inputs validate the wrong shape.** The first AE fix (`39e7fd9`) hand-built numeric `mode` rows and used
  `CONST.ACTIVE_EFFECT_CHANGE_TYPES.add` as if numeric, so it passed while #330 stayed broken (real shape: effects.md).
  Likewise a mock using `item.system.dmg` (field is `damage`) only passed via a dead fallback. Verify hand-built shapes
  against the live schema/constants; a test failing after you delete a "dead" fallback is a bad test, not a reason to keep it.
- **A synthetic DOM element proves the handler, not reachability.** #369: the test built `.item-toggle` by hand and called
  `handleSheetClick`, but the real `inventory-tab.hbs` never emitted the control for Gear. Add one case that renders the real
  sheet and asserts the control is visible.
- **Derive expected values from the rule text, not from the code's output.** Shield support debited both pools per hit; its
  tests encoded that (PP949 says AD hits the shield only) and shipped in an RC. Also treat surprising expectations in
  existing tests as suspect.
- **Test the producing step, not just the consumer.** Ammo getters were fully tested, but nothing proved Reload writes the
  value they read.
- **Assert the persisted result and the computed style, not a proxy.** `toHaveClass(/sla-move-ae-boosted/)` passed while two
  `!important`/higher-specificity rules left it invisible; add `toHaveCSS`. An overdue check hid a missing persistence step
  (assert `toObject().duration.expired`). A chat-message-exists poll matched an earlier test's card; compare message
  count taken just before the click.
- **GM-only e2e proves nothing about player UI.** XP dialog player panels need `game.user.isGM` overridden (and restored).
  Permission bugs need a second client (`joinAs`).
- **Unrendered ("ephemeral") sheets lack what a rendered one has:** `isEditable` threw on `this.options` in the Combat HUD.
  Grep a reused path for `sheet.<getter>`/`render`/`element`/`this.options` and exercise that branch live.
- **Don't fake canvas/token state** you can't verify live; test the no-target default (`canvas.grid` is safe to stub).
- **Audit all specs when a shared control changes.** A new roll prompt hung four specs; grep `tests/e2e` for the selector
  (`data-roll-type="stat"`, `.rollable`), not feature names. Reused classes break strict-mode locators; scope them.
  Shift-click skips the prompt.

## Mutation checks

- Revert the fix and confirm the exact test fails. Confirm the mutation landed (a `sed` no longer matched Prettier-formatted
  source; print the changed line and `diff` after restoring). A mutation can expose a wrong explanation (`delete data.start`
  was a safeguard, not the fix) or a test passing for another reason (Blind toggle click path computed blind itself;
  only an options-less executor call reaches the fallback).

## Shared state and flakiness

- **World settings, hotbar and world Macros are shared;** capture and restore in `finally`, delete what you create. Actors
  and items are per-test.
- **`createEmbeddedDocuments` order is not input order** (data-and-rules.md); find by name/type.
- **Statuses added by hooks race toggles.** A head wound adds Stunned and Bleeding itself, so toggling Bleeding flipped it
  off half the time; use Prone, and snapshot `actor.effects` over time before blaming a lost click.
- **Don't hard-code derived values** (default `hp.max` was 11, not 20); read them back.
- **Flaky in this sandbox:** add `test.describe.configure({ timeout })` if missing (default is now 60s, guarded by
  `e2e-timeouts.test.mjs`), then isolate the failing case in a throwaway spec; timeouts unmasked two real bugs. Pass an
  explicit `timeout` to `expect.poll` (default 5s). A `locator.click` timeout is the budget running out, so read the first
  slow step. See ci-cloud.md for load comparisons.
- **Visual baselines never committed fail every run;** `regression-visual-actor-sheets.spec.js` skips until generated from
  CI's browser.

## Playwright and Foundry mechanics

- **Viewport:** `devices['Desktop Chrome']` overrides top-level `use.viewport`, so tests ran at 1280x720 (below Foundry's
  minimum, which shows a "resolution too small" toast that blocks clicks). 1920x1080 crashed the software-rendered suite;
  1366x768 (Foundry's minimum) is stable and set in both places. For one blocked click, re-run `dismissFoundryNotifications(page)`
  or use `locator.evaluate((el) => el.click())`.
- **Stale locators:** `.last()` re-resolves each use; resolve and act in one in-page step (`clickEquipToggle()`), and have
  `closeApplicationWindows()` await each `app.close()`.
- **Escape with no window open opens Foundry's main menu,** whose `dialog#menu` swallows clicks; press it only while a
  `.application.window-app` exists. Run mid-test callers when a helper's timing changes.
- **Playwright waits forever to click `aria-disabled`;** use `click({ force: true })` to assert it does nothing.
- **Scene controls** are an object (`controls.tokens.tools`), rendered `button[data-action="tool"][data-tool=<name>]`;
  `button: true` tools do not become active and `visible: game.user.isGM` hides them from players.
