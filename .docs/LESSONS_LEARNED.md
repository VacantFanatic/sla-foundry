# Lessons learned

Non-obvious lessons discovered during past sessions — bug classes, testing pitfalls, footguns in
this codebase or in Foundry's API. Read this before making non-trivial changes (see
[CLAUDE.md](../CLAUDE.md) → "Before starting work").

When you discover a new one, add it here before ending your turn, in the same style as the
entries below: concrete, evidenced by a specific file/commit, and generalized into an actionable
rule for next time. Do this even if the session's main task was something else — this file is
only useful if it stays current.

- **A bare `<form>` inside an ApplicationV2 dialog submits natively on Enter and reloads the
  whole Foundry page.** Issue #429: the Ebb cast dialog (`templates/dialogs/ebb-cast-dialog.hbs`)
  is a `<form>` with one number input and no submit button, so Enter triggered the browser's
  implicit submission, a GET to `?situationalModifier=3`. ApplicationV2 (unlike `DialogV2`) does
  not intercept it, and it shipped in #380 unnoticed because every test clicked the confirm
  button. `bindEnterToConfirm` (`module/helpers/dialog-keyboard.mjs`, bound in
  `SlaSimpleContentDialog._onRender`) now maps Enter in a text/number input to confirm and
  cancels native `submit`. The e2e tests set a `window` marker before pressing Enter and assert it
  survives, because a reload also discards the page's state. Any new dialog form should be
  exercised with the keyboard, not only the mouse.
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
- **An e2e assertion on "a chat message matching X exists" can pass for the wrong reason.**
  `regression-actor-sheets.spec.js`'s "stat roll posts to chat" polled `game.messages` for any
  `STR CHECK` card and stayed green after stat rolls gained a confirm dialog and the test never
  confirmed it — an earlier test in the same shared world had already posted a matching card.
  When a roll's UX changes, assert on a message count taken immediately before the click (as
  `regression-roll-dispatch.spec.js` does) rather than on message content that earlier tests may
  have left behind.
- **A template `name="system.xxx"` binding that doesn't match the schema fails silently, and it
  can happen more than once.** Issue #348: `templates/actor/parts/header-card.hbs`'s LAD checkbox
  was bound to `name="system.bio.lad"` / `{{checked system.bio.lad}}`, but `SlaCharacterData`
  (`module/data/actor.mjs`) only ever declared `bio.ladAccount` — `system.bio.lad` was never a
  real field. `git log -p` on the template shows the same wrong binding was re-added multiple
  times under a comment literally reading "Bottom Bar (LAD Checkbox Restored)", because nothing
  ever pointed out the field didn't exist: `TypeDataModel` drops unknown submitted keys with no
  error, so the checkbox just silently never persisted, and _any_ re-render (the Edit/Play mode
  toggle's `this.render(false)` in this case) exposed the always-empty result — the bug looked
  like a mode-toggle problem but had nothing to do with mode toggling. Writing a test scan for
  every `name="system...."` binding across `templates/` (see
  `tests/unit/form-field-schema-conformance.test.mjs`) immediately turned up four more live
  instances of the exact same mistake in unrelated files (`system.finance.debt` on the character
  sheet, `system.quantity` on armor/weapon item sheets, `system.typeNote` on the generic item
  sheet) — all fixed by adding the missing schema field, following the same pattern as sibling
  fields/types that already declared it correctly. A single field fix (or a single regression
  test for that one field) doesn't guard against this bug class recurring elsewhere; a generic
  scan across every template does, and paid for itself immediately.
- **A field referenced in code is not necessarily part of the data model.** The ammo
  modifier system (`weapon-gates-pure.mjs`) was built around `item.system.magazineId` on
  weapons, but `SlaWeaponData` (`module/data/item.mjs`) never declared that field in its
  schema — Foundry `TypeDataModel`s silently drop undeclared properties, so nothing ever
  persisted it, and no amount of unit-testing the consuming logic caught this. Before
  trusting `item.system.<field>` anywhere, confirm it's actually declared in the relevant
  `defineSchema()` in `module/data/item.mjs`.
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
- **A shared accessibility helper only fixes the markup it's given — copy/pasted templates
  can apply it inconsistently and nothing will flag the gap.** `actor-sheet.mjs`'s
  `#syncTabAccessibility` (queries `nav.sheet-tabs [role="tab"]` and syncs
  `aria-selected`/`tabindex`) works correctly, but `actor-npc-sheet-v2.hbs` only gave the
  `combat` tab the full `id`/`role="tab"`/`aria-controls` markup the character sheet gives
  every tab — the other four NPC tabs (`inventory`, `effects`, `skills`, `notes`) had no
  `role="tab"` at all, so the shared JS silently skipped them every render. The one existing
  aria E2E assertion (`regression-actor-sheets.spec.js`) only ever exercised the character
  sheet, so this went unnoticed. When a JS helper is written against a markup contract
  (`[role="tab"]`, a specific `id` naming scheme), audit every template that's supposed to
  satisfy that contract, not just the one the helper was originally built for — and add an
  aria assertion per sheet type, not just one for the "primary" sheet.
- **A weapon-attack code path can be gated behind a world setting, not just canvas state.**
  `renderAttackDialog`/`processWeaponRoll` (`weapon-rolls.mjs`) call
  `canProceedWithWeaponAttack(sheet, item, { requireTarget: true })`, which blocks on
  `game.user.targets.size === 0` only when the `enableTargetRequiredFeatures` world setting
  is on — and it defaults to on. E2E specs for the Attack dialog therefore don't need a
  placed scene token/target at all (which the canvas-state lesson above warns against
  faking); temporarily setting that world setting to `false` for the test (capturing and
  restoring it per the shared-state lesson above) reaches the melee attack path with zero
  canvas setup. Before assuming a gated flow requires unreliable canvas/token state, check
  whether the gate is actually a `game.settings.get(...)` world setting instead.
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
- **A "derive X from Y on every render" line can silently overwrite a manually-toggled status
  that's supposed to be independently clearable.** `SlaActor._calculateWounds()` computed the
  displayed `system.conditions.stunned` two ways: first from the real Stunned Active Effect
  (`hasEffect('stunned')`, correct), then unconditionally forced back to `true` whenever
  `wounds.head === true` (`if (logic.stunned) system.conditions.stunned = true;`) — on _every_
  `prepareDerivedData()` call, not just when a wound changed. The Stunned icon in
  `wounds.hbs` is a manual `condition-toggle` (clicking it calls `actor.toggleStatusEffect('stunned')`
  directly, bypassing `_onUpdate` entirely) specifically so a GM can clear it independently of the
  wound per the rulebook (Stunned clears via rest/drugs/medical intervention; the wound itself only
  heals via medical intervention) — but the forced re-derivation clobbered that clear on the very
  next render, since the head wound was still marked. A second, related bug lived in
  `_handleWoundEffects()` (the method that actually adds/removes the Active Effect from
  `_onUpdate`): it re-evaluated `wounds.head` on _any_ wound field changing, not just `head`
  itself, so editing an unrelated wound (e.g. a leg) would silently resurrect a Stunned effect a GM
  had just removed. Fixed by (1) deleting the forced-override line so the displayed condition
  always mirrors the real effect state, and (2) gating the Active-Effect sync in
  `_handleWoundEffects` on the specific field (`head`) having changed, not "some wound changed"
  (see `resolveStunnedFromHeadWound()` in `derived/wounds.mjs`). When a UI exposes a manual
  toggle for a value that's _also_ auto-derived elsewhere, check every place that writes the
  derived value for an unconditional re-assignment that would fight the manual toggle — this
  kind of line is much easier to miss during review than a state-machine transition would be,
  precisely because it looks like a harmless "keep it in sync" default rather than a bug.
- **Don't assume a single "equipped" boolean can gate both "is this item in use this scene" and
  "did this item's effect apply to this specific event."** While building Shield support (#351),
  the natural first instinct was to gate a shield's per-attack PV/resistance contribution on its
  `equipped` flag alone — but `equipped` already means "worn/carried right now" (it also drives
  weight/encumbrance via `computeCarriedItemWeight`), and the tabletop rule requires a fresh
  Shield Craft skill roll _per incoming attack_ to determine whether the shield actually blocks
  that specific hit. Reusing `equipped` as a per-attack pass/fail flag would have meant toggling
  it on/off for every single hit, corrupting its other meanings. The fix was a separate,
  transient, non-persisted signal instead: a checkbox on the Apply Damage chat card
  (`.shield-craft-success`), read live off the DOM at click time in `onApplyDamage`
  (`helpers/chat/handlers.mjs`) rather than baked into `flags.sla` at render time like `pvMod` or
  `attackType` — because its whole purpose is to capture a decision (the narrated roll's outcome)
  made _after_ the card already rendered. When a document field already carries one meaning,
  check whether a new requirement actually needs a second, differently-scoped signal rather than
  overloading the field that's already there.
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
- **`ChatMessage.create()` inside an `async` helper that isn't itself `await`ed lets the caller's
  promise resolve before the message exists.** `postDamageResultChat`/`postHealResultChat`
  (`module/helpers/chat/damage.mjs`) both called `ChatMessage.create({ content })` without
  `await`, so `applyDamageToVictim`'s own `await postDamageResultChat(...)` only waited for the
  template render, not the chat message write. No test had ever exercised this because nothing
  previously checked `game.messages` right after calling `applyDamageToVictim`/`applyHpHeal` — a
  new shield test that did (`applyDamageToVictim renders both body-armor and shield rows on the
result chat card`) found an empty result every time until `await` was added to both call sites.
  A missing `await` on a fire-and-forget document write is invisible until something reads the
  written document back in the same tick.
- **`resolveActorFromUuid` (`module/helpers/chat/damage.mjs`) only resolves _Token_ uuids
  (`fromUuid(uuid).actor`), not _Actor_ uuids — and several pre-existing e2e tests pass the wrong
  kind.** In real play, `data-target-uuid`/`flags.sla.targets` are always populated from
  `game.user.targets`/`canvas.tokens.controlled` (Token placeables, whose `.uuid` is a Token uuid),
  so the production code is correct. But `onApplyDamage reads dmg/ad/pv-mod/target-uuid...`,
  `onApplyEbbEffects copies the Ebb formula item's...`, and `onRemoveEbbWounds resolves the
victim...` (all pre-existing, none touched by the shield PR) hand it a bare world-Actor uuid
  instead (`victim.uuid` with no Scene/Token in play) — `fromUuid()` then resolves the Actor
  document itself, which has no `.actor` getter, so `resolveActorFromUuid` silently returns `null`
  and the whole operation no-ops. This reproduces 100% of the time, not intermittently, and
  predates this PR (confirmed via the stash test above); it was never caught because
  `regression-damage.spec.js` isn't part of `npm run test:e2e:regression`'s CI-gated file list
  (`.github/workflows/main.yml` only runs that script, never plain `test:e2e`). Fixed for the new
  shield checkbox test by using the already-correct `ebbTarget: 'self'` path instead (resolves the
  acting actor directly from the card's plain `data-actor-uuid`, no Token lookup needed) rather
  than touching the broken pre-existing tests, which is a separate, pre-existing bug outside this
  PR's scope. A spec file living outside the CI-gated list can silently rot indefinitely — the
  same risk CLAUDE.md already documents for `regression-actor-sheets.spec.js`/`regression-sla
.spec.js` before those were added to the gate.
- **An actor-level aggregate field can represent exactly one contributing item, not "all items of
  a type."** `system.armor.resist` (`module/data/actor.mjs`) is synced bidirectionally with
  _one_ equipped powered armor item's resistance for token-bar editing (`actor.mjs:689-709`,
  documented under "Resistance sync" above) — it was never designed to sum multiple items. Adding
  a second independent resistance pool (a shield's, separate from body armor's) had to be tracked
  purely on that item's own `system.resistance`, never surfaced as a second actor-level token bar,
  since extending the existing aggregate to "cover everything" would have silently mixed two
  unrelated pools into one display value. Before assuming an actor-level aggregate represents
  every equipped item of a type, check whether it was built assuming exactly one contributor.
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
- **A deliberate, well-documented gate can still read as a bug report if the UI gives no hint it
  exists.** Issue #356 reported that an equipped shield's PV/AD priority was "ignored" — but
  `computeArmorMitigation`'s `shieldCraftSuccess` gate (see the entry above and `.docs/DEVELOPER.md`
  "## Shields") was working exactly as designed: the reporter's repro never mentioned the "Shield
  Craft Succeeded" checkbox on the Apply Damage card (`templates/chat/chat-damage.hbs`), which
  defaults to unchecked and had no label text, tooltip, or visual cue explaining what it gates or
  why it exists — nothing distinguished "unused control" from "the reason your shield did nothing."
  Fixed by (a) suppressing the checkbox entirely via a new `showShieldCraftOption` template flag
  (computed in `executeStandardDamageRoll`, `module/helpers/chat/damage.mjs`, from whether the
  resolved target has any equipped `isShield` armor item) when it can never apply to this hit's
  target, and (b) marking a shield's PV in `templates/actor/parts/combat-loadout.hbs` with a `*`
  plus a tooltip (`SLA.ActorSheet.ShieldPvHint`) noting it's conditional. When a mechanic's
  correctness depends on a manual, easy-to-miss control, treat "no one uses the control" as a
  predictable bug report waiting to happen, not user error — either make the control impossible to
  invoke when meaningless, or surface what it does at the point of use, rather than only in a docs
  file no player will read mid-session.
- **A hand-rolled Active-Effect summation layer that mirrors only one of Foundry's native change
  types will silently no-op every stock option it doesn't also implement.** Issue #359: an Active
  Effect on `system.rollModifier.bonus` using Foundry v14's built-in "Subtract" change type (a
  genuine, distinct type Foundry added in v14, not something this system added to the dropdown)
  applied no penalty at all. The actor's derived data never called Foundry's own
  `Actor#applyActiveEffects` for `system.stats.<key>.bonus` / `system.rollModifier.bonus` — it
  hand-rolled a narrower "sum every enabled Add row" model (`sumActiveEffectAddsForStat`/
  `sumActiveEffectAddsForKey`, `module/documents/derived/active-effects.mjs`) that only ever
  recognized the Add type (plus its pre-v14 numeric equivalent), so a Subtract row simply fell
  through and contributed `0` — not an error, not a warning, just silence. Because the Active
  Effect Config sheet itself was never customized, every one of Foundry's 6 native change types
  looked like a legitimate, working choice to a GM; nothing distinguished "this mode isn't
  implemented" from "this mode did what I expected." Fixed by replacing the Add-only sum with
  `computeActiveEffectFieldValue`, a priority-ordered sequential apply that mirrors
  `Actor#applyActiveEffects`'s own semantics for all 6 types (Add/Subtract/Multiply/Downgrade/
  Upgrade/Override; Custom stays a no-op since no system-specific handler is registered, matching
  Foundry's own default). When a derived-data layer reimplements Foundry's own apply logic instead
  of calling it, audit that reimplementation against the _full_ native vocabulary it's standing in
  for, not just the one case the original feature happened to need — a stock dropdown offering an
  option your code doesn't handle is a bug waiting to be filed, not a documentation footnote.
- **`CONST.ACTIVE_EFFECT_CHANGE_TYPES`'s keys are lowercase and its values are unrelated numbers —
  there is no uppercase `.ADD`/`.SUBTRACT` mapping to the type strings, despite that being exactly
  what the pre-existing #330 lessons-learned entry (corrected above) claimed and what this
  session's own first draft of the #359 fix assumed by the same analogy with the deprecated,
  uppercase-keyed `CONST.ACTIVE_EFFECT_MODES`.** Confirmed live against a running Foundry v14.367
  instance: `CONST.ACTIVE_EFFECT_CHANGE_TYPES` is `{ custom: 0, multiply: 10, add: 20, subtract:
20, downgrade: 30, upgrade: 40, override: 50 }` — lowercase keys mapping to each type's default
  _priority_ (also mirrored in `ActiveEffect.CHANGE_TYPES[type].defaultPriority`), not to the
  string values themselves. `CONST.ACTIVE_EFFECT_CHANGE_TYPES.ADD` and `.SUBTRACT` are simply
  `undefined`. The actual `change.type` string values Foundry expects (`'add'`, `'subtract'`,
  etc.) are the enum's own key _names_ — there is nothing to dynamically resolve from CONST at
  all; they're stable literals, same as Foundry's own `switch (change.type) { case "add": ... }`
  in `ActiveEffect._applyChangeUnguided`. This first surfaced as: a fix built against `constants
?.ACTIVE_EFFECT_CHANGE_TYPES?.ADD ?? 'add'` "worked" in unit tests (hand-built fixtures always
  hit the `?? 'add'` fallback, which happens to equal the correct literal) and even seemed
  plausible from reading Foundry's `common/constants.mjs` source too quickly, but a script driving
  the actual running Foundry instance with `type: CONST.ACTIVE_EFFECT_CHANGE_TYPES.SUBTRACT`
  (i.e. `type: undefined`) silently created an Add-behaving effect instead of a Subtract one,
  which is exactly the kind of stale/wrong-shaped-fixture failure the corrected #330 entry above
  already warned about — it just recurred through a _different_ wrong assumption about the same
  constant. Every pre-existing E2E spec that referenced `CONST.ACTIVE_EFFECT_CHANGE_TYPES.ADD`
  (`regression-actor-sheets.spec.js`, `regression-item-actions.spec.js`,
  `regression-damage.spec.js`) had this exact same latent bug and were fixed alongside this one to
  use the literal `'add'` string. When a Foundry CONST object's shape matters, check it live in a
  running instance (`page.evaluate(() => CONST.WHATEVER)`) before writing code or a test fixture
  against it — reading the shipped source file, and even reasoning that "surely it works like the
  deprecated constant it replaced," are both insufficient; only the live runtime value is ground
  truth, and this constant's own doc comment ("Object.freeze({ custom: 0, ... })") was the
  evidence all along, missed twice.
- **Item-embedded Active Effects require an explicit copy-to-actor call in this system —
  `effect.transfer` is inert — and every item type with an Effects tab needs its own real
  trigger, or the tab is a lie.** Issue #363's original report was about Armor granting a stat
  bonus, but the actual repro (per the issue's own comments) turned out to be a generic **Item /
  Gear** item — the reporter tried Armor only because Gear's Effects tab didn't work either.
  Investigating showed _why_: this system never relies on Foundry's native `effect.transfer` —
  `SlaActor._computeCoreStatBonus` (`module/documents/actor.mjs`) only ever reads `this.effects`,
  the actor's own embedded collection, and the only thing that ever copies an item's effects onto
  the actor is `SlaItem.applyItemEffectsToActor()` (`module/documents/item.mjs`). That copy was
  wired up for exactly three types — Drug (`toggleActive()`), Toxicant (failed infection test),
  Ebb Formula (post-roll chat button) — and _every other type still rendered the same Effects tab
  anyway_ (`module/sheets/item-sheet.mjs`'s `TWO_TAB_TYPES` only excluded Skill/Trait/Discipline),
  so Weapon/Armor/Explosive/Magazine/Item/Species/Package all looked equally legitimate to a GM
  filling in Changes, and five of those seven were never wired to anything at all. Fixed by (1)
  adding `SlaItem#setEquipped()` so the plain equip toggle
  (`module/sheets/actor/sheet-actions.mjs`) syncs effects the same way `toggleActive()` already
  did for drugs, (2) adding a Trait grant/revoke case to `SlaActor._onCreateDescendantDocuments`/
  `_onDeleteDescendantDocuments` (already an established pattern for Species — see its
  `_handleSpeciesAdd`/`_handleSpeciesRemove` — extended rather than duplicated) so a trait's
  effect applies for as long as the actor owns it, and (3) removing the Effects tab from every
  type that still had no wiring after that (Weapon, Armor, Explosive, Magazine, Species, Package)
  instead of leaving a control that does nothing. When an item sheet offers a generic capability
  across many types (an Effects tab, in this case), audit _every_ type it's shown on for a real
  consuming code path, not just the type the original feature happened to target — a tab that
  renders identically whether or not anything reads it gives a GM zero signal that half the types
  showing it are decorative.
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
- **`SlaItem#setEquipped()` is not the only code path that writes `system.equipped: true` — a
  second one existed and skipped its effects sync entirely.** After #363/#369 fixed the Inventory
  tab's equip toggle to call `setEquipped()` (which both persists `system.equipped` and calls
  `applyItemEffectsToActor()`), a separate auto-equip path was still writing the same field
  directly: `createEquippedItem` (`module/sheets/actor/actor-drops.mjs`), used when
  `shouldAutoEquipDroppedItem` says a Weapon/Armor dropped onto an NPC (or a Weapon dropped onto a
  vehicle's weapon slot) should be auto-equipped on creation, called
  `foundry.utils.setProperty(itemData, 'system.equipped', true)` and
  `actor.createEmbeddedDocuments('Item', [itemData])` directly — never `setEquipped()` — so the
  item's embedded Active Effects were never copied onto the actor even though the sheet showed it
  as equipped. This is exactly the same effects-never-applied bug as #363/#369, but from a second,
  independent entry point that the earlier fix didn't touch because it only looked at the UI
  control (the toggle), not every place in the codebase that sets `system.equipped`. Fixed by
  having `createEquippedItem` also call `item.applyItemEffectsToActor(actor)` after creation.
  When a document field has a "setter" helper that also has a side effect (here,
  `setEquipped()` syncing Active Effects), grep for every other place that writes the same field
  directly (`system.equipped`, in this case) rather than trusting that the helper is the only
  writer — a raw `update()`/`setProperty()`/creation-data write bypasses the side effect silently,
  with no error and no test failure until something specifically checks the side effect happened.
- **`_onCreateDescendantDocuments`/`_onDeleteDescendantDocuments` on the Actor (not a per-Item
  `_onCreate`/`_onDelete` override) is this codebase's established hook point for "do something
  to the actor when a specific item type is added/removed," and it's the right one to extend, not
  bypass.** `SlaActor` already used this pattern for Species (`_handleSpeciesAdd`/
  `_handleSpeciesRemove`, natural weapons and stat grants) before the Trait effect-grant feature
  above needed the identical shape (apply on add, clean up on remove) for a different type. It
  fires regardless of _how_ the item was added — drag-drop, the sidebar Create Item button, a
  compendium import, a macro's `createEmbeddedDocuments` call — which a fix scoped to just the
  drop handler (`module/sheets/actor/actor-drops.mjs`) would not have covered, and covering only
  the obvious entry point is exactly the class of gap issue #363 itself was about. Before adding
  type-specific logic to a single UI entry point (a drop handler, a button click), check whether
  the actor already has a centralized descendant-document hook it belongs in instead.
- **A hand-rolled sheet template can compute the right derived value and still never show it.**
  Issue #377 reported that Gear Active Effects on `system.stats.<STAT>.bonus` "don't apply" to
  Threat actors, while the identical effect worked on Operatives. `SlaActor.prepareDerivedData()`
  (`module/documents/actor.mjs`) computes `system.stats.<key>.total` identically for `character`
  and `npc` — same branch, same `_computeCoreStatBonus` call — and `stat-rolls.mjs` reads `.total`
  correctly for rolls on both types, so the underlying math was never broken. The bug was that
  `templates/actor/actor-npc-sheet-v2.hbs` (the Threat sheet) is a separate hand-written table
  that binds its stat `<input>`s straight to `system.stats.<key>.value` (the raw base) and never
  referenced `.total` anywhere, unlike the Operative sheet's shared `templates/actor/parts/
stat-row.hbs` partial, which always renders `.total` (as the play-mode roll target, or as a
  `sla-stat-effective-hint` next to the base in edit mode). So an equipped item's AE bonus was
  computed correctly and used correctly for rolls, but invisible on the Threat sheet — which reads,
  to a GM, exactly like the effect never applied. No existing e2e test caught this because every
  AE-on-stats regression test (`regression-actor-sheets.spec.js`) asserted
  `actor.system.stats.str.total` via the document API directly, never rendering the Threat sheet
  DOM — the same "test the handler, not the template" gap as #363/#369, just on a different sheet.
  Fixed by adding an effective-value hint to the Threat sheet's stat table (reusing the existing
  `sla-stat-effective-hint` CSS class and the `context.statInputs`/`.total` data already built for
  both actor types in `module/sheets/actor-sheet.mjs`), plus a regression test that renders the
  real Threat sheet and asserts the hint is visible with the boosted value. When a system has more
  than one sheet template for actor types that share a data model (Operative vs. Threat both using
  `stats.<key>.total`), don't assume a fix or a feature verified on one sheet's shared partial
  automatically reaches a different, hand-rolled template for another type — check the second
  template's markup directly, and add a rendering test for it too.
- **A derived field that's fully recomputed every `prepareDerivedData` pass silently drops any
  Active Effect change applied to it, unless that recompute explicitly re-resolves the AE
  contribution and folds it back in.** Issue #373: an Ebb Formulae effect with changes on
  `system.move.closing`/`system.move.rushing` (mode Add) applied its `system.stats.str`/`dex`
  changes correctly but never moved Closing/Rushing. `SlaActor` only overrides
  `prepareDerivedData()`, so Foundry's own lifecycle (`prepareBaseData()` → `applyActiveEffects()`
  → `prepareDerivedData()`) does write the AE's Add change into `system.move.closing`/`rushing`
  first — but `_calculateDerived()` (`module/documents/actor.mjs`) then unconditionally overwrote
  both fields from `computeMovement()`'s output (species base + Athletics rank + armor bonus +
  caps), discarding whatever core just applied. Core stats don't have this problem because step 1
  of `prepareDerivedData` re-resolves `.total` fresh every pass via `computeActiveEffectStatBonus`
  rather than trusting core's one-time `setProperty`; HP had already gotten the same treatment
  (`system.hp.bonus`, resolved via `computeActiveEffectKeyValue` and folded into
  `resolveDerivedHpMax`) after an earlier session found it needed it too — movement was simply the
  one derived field nobody had gotten to yet. Fixed by resolving
  `computeActiveEffectKeyValue(this.effects, 'system.move.closing'/'system.move.rushing', 0)` fresh
  in `_calculateDerived()` and passing both into `computeMovement()` as new `aeClosingBonus`/
  `aeRushingBonus` params, added in before the existing critical/stunned/encumbrance caps (same
  spot `armorMoveBonus` already gets added). When you find one derived field with this bug, check
  every other field computed by the same `prepareDerivedData` override for the same missing
  "re-resolve AE contribution, then recompute" step — it's not a one-off, it's a pattern that has
  to be applied field-by-field.
- **A UUID resolution helper that assumes one document type for every caller breaks silently for
  the others.** Issue #379: `resolveActorFromUuid` (`module/helpers/chat/damage.mjs`) unconditionally
  did `(await fromUuid(targetUuid))?.actor` — correct when `targetUuid` is a Token UUID (the case
  for live play, where `flags.sla.targets` / `data-target-uuid` are populated from
  `game.user.targets` as `t.document.uuid` — see `weapon-rolls.mjs`, `explosive-rolls.mjs`,
  `ebb-rolls.mjs`, `weapon-gates.mjs`), but silently wrong for a plain Actor UUID (a world actor
  with no token/scene involved): `fromUuid()` on an Actor UUID returns the `Actor` document
  itself, which has no `.actor` property, so the helper returned `null`. Every one of its three
  callers (`onApplyDamage`, `onApplyEbbEffects`, `onRemoveEbbWounds` in
  `module/helpers/chat/handlers.mjs`) then hit an `if (!victim) return;` guard and silently
  no-op'd — no error, no HP change, no effect applied, no wound cleared — which looked like three
  unrelated bugs (broken mitigation math, broken effect copy, broken wound-clear order) until
  tracing all three back to the same choke point. None of the surrounding math/logic was actually
  broken. When a resolver/helper takes a generic "uuid" or "id" parameter, check every caller for
  which document types it's actually handed, not just the type the helper's author had in mind —
  and prefer a type check (`doc instanceof Actor`) over drilling into a type-specific property.
- **A selector-based CSS rule that doesn't match anything in the actual DOM fails completely
  silently — no build error, no lint warning, nothing.** Before the dialog redesign,
  `src/scss/components/_dialog.scss` had a `.dialog-buttons .dialog-button { ... }` rule sitting
  right next to the working `.sla-dialog-window.dialog` shell rules, styled as if it controlled
  every dialog's Confirm/Cancel buttons. It never matched anything: `SlaSimpleContentDialog`
  (`module/apps/sla-simple-dialog.mjs`) is a hand-rolled ApplicationV2 whose footer buttons
  (`templates/dialogs/simple-content-dialog.hbs`) use plain `<button data-action="...">` markup
  with no `.dialog-buttons`/`.dialog-button` wrapper — those class names are what Foundry's own
  legacy `Dialog`/`DialogV2` classes generate, not anything this codebase's custom dialog shell
  produces. The rule was dead from the day it was written, and nothing caught it because a CSS
  selector that matches zero elements compiles and ships exactly like one that matches the right
  element. When styling a custom Application/ApplicationV2 shell (here or elsewhere), verify the
  selector against the actual rendered markup (or the `.hbs` source) rather than against what a
  similarly-named Foundry core class would produce — grepping the template's real button classes
  before writing the CSS rule would have caught this immediately.
- \*\*`.docs/CLOUD_ENVIRONMENT.md`'s `FOUNDRY_DATA_DIR=/root/foundry-data` is exported by the
  session-start hook, not by the shell — calling `scripts/cloud-foundry.sh` directly (a fresh
  `Bash` tool call, an ad hoc debugging session) silently falls back to the script's own default,
  `/home/ubuntu/foundry-data`, a path that doesn't exist in this environment and isn't the
  container's actual bind mount (confirm the real one with
  `docker inspect foundry --format '{{ range .Mounts }}{{ .Source }} -> {{ .Destination }}{{"\n"}}{{ end }}'`
  — it's `/root/foundry-data:/data` here). `sync_system_install()` then builds `dist/` correctly
  but copies it into the wrong directory, so the running container's actual installed system
  silently stays stale — no error, no warning, since the script has no way to know its target
  directory doesn't match the live mount. Symptom: Foundry logs `Metadata validation failed for
system "sla-industries": The file "module/....mjs" does not exist` (or the setup page's Game
  Worlds tab is permanently `disabled` with a "Requires sla-industries System" badge) even though
  the file demonstrably exists on disk — because "on disk" means the wrong disk. Fixed here by
  exporting `FOUNDRY_DATA_DIR=/root/foundry-data` explicitly before calling the script outside the
  hook, and by restarting the container afterward — Foundry's server process caches its package
  scan at startup and does not pick up a corrected on-disk install without a restart, so a file
  fix alone (even to the right path) isn't enough once the server has already booted with the
  broken version. Always confirm `docker inspect`'s real mount before trusting a script's default
  data-dir env var, and restart the container after any manual file-level fix to Foundry's data.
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
- **A rulebook table with distinct, mutually-exclusive tiers is easy to mis-implement as an
  escalating numeric scale — read the surrounding prose, not just the table.** The Ebb Disciplines
  MOS table grants exactly one reward per skill-success tier (+1 damage at exactly 2 successes; a
  reuse-the-ability option at 3; a FLUX regain at 4+), and the rulebook prose explicitly says these
  bonuses are "fairly different" and it is "not possible to downgrade to a lower bonus" — i.e. each
  tier replaces the previous one rather than adding to it. `getEbbMosDamageBonus`
  (`module/helpers/ebb-mos.mjs`) had instead implemented it as a growing damage bonus (+1/+2/+4 at
  2/3/4 successes) stacked on top of the reuse/FLUX rewards, which both over-rewarded high-MOS Ebb
  attacks and silently duplicated a distinct effect (`resolveEbbOutcomeText` in
  `module/sheets/actor/roll-math.mjs`) as extra damage text. When translating any success/MOS table
  from the rulebook into code, check the accompanying paragraph for "instead of" / "not
  cumulative" / "cannot downgrade" language before assuming later rows include earlier ones.
- **`.docs/EBB_SYSTEM.md` had drifted from the actual code on "Success Through Experience"** —
  claiming it applies to Ebb rolls ("counted as a success ... with no MOS bonus") when the
  rulebook explicitly says it does not, and the code already agreed with the rulebook (Ebb rolls
  resolve success via `computeSuccessDieOutcome`, never the STE-aware `calculateRollResult`/
  `getMOS` path in `module/helpers/dice.mjs`). Nothing exercised this doc text against the code, so
  it went stale silently. When a doc makes a specific behavioral claim, grep for the function it
  names and re-read that section on any related change — a design doc is only trustworthy if
  something keeps it honest.
- **A fallback check placed before the explicit-choice check silently wins, even when the
  explicit choice has its own branch further down.** `resolveEbbFormulaVictim`
  (`module/helpers/chat/damage.mjs`) took a `type` ('target' | 'selected') telling it which
  button the GM clicked, but checked `parentTargets.length > 0` (the roll's already-recorded
  target) _before_ ever looking at `type === 'selected'`. Whenever a roll had recorded a target —
  the normal case, since most damage rolls originate from an attack against a target — "Apply to
  Selected" silently resolved to that recorded target instead of the controlled token, making it
  indistinguishable from "Apply to Target." The `ebbTarget === 'ally'` branch a few lines above
  already checked `type` correctly, which is exactly why this was easy to miss: the bug wasn't a
  missing feature, it was one branch ordering its checks correctly and a sibling branch not. There
  was no unit test for this function at all (`git grep resolveEbbFormulaVictim tests/` found
  nothing) and the only e2e coverage rendered the buttons without ever clicking them, so a
  reordering regression like this had no test to catch it. When a function branches on an explicit
  user choice AND a recorded/implicit fallback, put the explicit-choice check first (or write a
  test asserting the explicit choice always wins over a non-empty fallback) — don't rely on
  reading the whole function correctly by eye.
- **A `{{#if (or field.max field.value)}}` visibility gate hides the whole box for a test actor
  that never set either — not just when it's meant to.** `templates/actor/actor-npc-sheet-v2.hbs`
  hides the LUCK and FLUX/Ebb-resource derived-stat boxes entirely unless `max` or `value` is
  non-zero (so a plain Threat with neither Luck nor Ebb doesn't show empty boxes). While adding
  the NPC "Flow"/Ebb feature, an e2e test that created an NPC with `createTestActor(page, {},
'npc')` (no `stats.flux` override — both default to 0) and then asserted the resource box was
  visible after enabling `system.ebb.enabled` failed, not because the enable flag or label logic
  was wrong, but because the box itself never renders for an all-zero flux pool regardless of the
  Ebb flag — the two conditions are independent. Fixed by passing
  `stats: { flux: { value: 2, max: 5 } }` into `createTestActor`. When a test exercises a UI
  element gated by an "is either of these non-zero" check, seed the test actor with a non-zero
  value for at least one of the gating fields, even if the feature under test is a different flag
  entirely — the same pattern gates the Luck box on this sheet too.
- **A correctly-computed derived value can still look broken if the UI collapses several stacked
  modifiers into one opaque number.** Issue #390 ("Power armor not providing bonuses") reported a
  Threat's `STR CHECK` chat card showing `Base 2`/`Base 3` right next to the actor sheet's
  `sla-stat-effective-hint` showing the correctly armor-boosted `→5` — reading exactly like the
  powersuit bonus wasn't being applied to rolls. It was a false alarm: `computeSkillRollModifier`
  (`module/sheets/actor/roll-math.mjs`) was correctly summing `statValue + rank + globalMod
(Prone/Stunned) - woundPenalty + rollModifier`, and `5 (boosted STR) - 1 (Stunned) - 2 (2 wound
penalty) = 2` and `5 - 1 (Stunned) - 1 (1 wound penalty) = 3` both match the reported numbers
  exactly — the roll math was right, the wound/Stunned penalties were right, and the sheet hint
  was right; nothing in the chat card ever showed _why_ `Base` was lower than the hinted total.
  Before concluding a derived-stat pipeline is broken because a chat card's total doesn't match a
  sheet's displayed value, check whether the chat card's number is actually a sum of several
  correct modifiers (conditions, wounds, roll modifiers) that the UI never breaks down — reproduce
  the exact arithmetic by hand against every contributing field before assuming the bug is in the
  computation rather than in what's rendered. Fixed by adding
  `buildSkillRollModifierBreakdown` (mirrors `computeSkillRollModifier`'s arithmetic as named
  entries) and rendering it in `generateDiceTooltip` (`module/helpers/dice.mjs`), so `Base 3` now
  reads `Base 3 (STR +5, Stunned -1, Wound Penalty -1)`.
- **A `StringField` with `choices` rejects its own empty `initial` value unless `blank: true` is
  set explicitly.** Adding the `blueprintNews` item type (`SlaBlueprintNewsData.colourCode` in
  `module/data/item.mjs`), a `new fields.StringField({ initial: '', choices: {...} })` with no
  colour picked yet failed server-side validation on `Item.create` with `colourCode: may not be a
blank string` — caught immediately by manually creating the item in a live Foundry instance
  (unit tests only source-scan `defineSchema()`, so they can't catch a runtime validation
  constraint like this). Foundry's `StringField` defaults `blank: false` whenever `choices` is
  present, even though `initial: ''` looks like it should be a valid "nothing selected yet" state.
  Any new dropdown-style `StringField` that should allow an unset/blank default (as opposed to
  every value being forced to a real choice from creation) needs `blank: true` added alongside
  `choices` — don't assume `initial: ''` alone is enough, and verify any new `choices` field by
  actually creating a document with it in a live world, not just a schema-level unit test.
- **Reload used to overwrite the weapon's own clip size with a hardcoded fallback** (#408).
  `buildReloadWeaponUpdate` wrote the clip item's `ammoCapacity || 10` into the weapon's
  `system.maxAmmo`, so any clip size a GM configured on the weapon was lost on the first reload, and
  the field was invisible in the UI so nobody noticed. The rulebook lists Clip in the weapon's own
  stat block; when a stat belongs to one document, don't let a related document silently overwrite
  it. Keep the configured value and track the transient one (`loadedCapacity`) separately. Also:
  `cloud-foundry.sh prepare` defaults to `/home/ubuntu/foundry-data`, but the running container
  mounts `/root/foundry-data` here, so set `FOUNDRY_DATA_DIR` or the rebuilt system never reaches
  Foundry and e2e tests run against stale code.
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
- **A "validation" setting was the only guard against firing an empty weapon, and an e2e test
  enshrined the bug** (#410). `applyRangedModifiers` (`module/helpers/modifiers.mjs`) only checked
  ammo inside `enableLowAmmoValidation`, and its "lowest mode" rule let `ammo === 0` through with a
  -2 DMG penalty; `regression-modifiers.spec.js` asserted exactly that, so the suite was green on
  the bug. Hard invariants (an empty weapon can't fire) belong outside optional world settings;
  settings should only tune softer rules. When a test's expected value looks surprising, check it
  against the rulebook/issue rather than treating it as spec.
- **`createEmbeddedDocuments` does not return documents in input order.** Intermittent e2e
  failures in `regression-damage.spec.js` ("bypasses body armor and shield entirely when ignorePV
  is true", "routes all AD to an active shield") came from `const [armor, shield] = await
actor.createEmbeddedDocuments('Item', [...])`: a probe creating the pair 40 times saw the two
  swapped in 5 runs, even with all of the system's item hooks disabled. Positional destructuring
  is only safe for a single-document call. For 2+ documents, keep the created array and look each
  one up by its unique name (or `actorId` for tokens), e.g. `created.find((d) => d.name === name)`.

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
- **An effect that is copied onto another document needs a cleanup path for every way its source
  goes away, not just the toggle.** Adding the Weapon/Armor Effects tab (they already had the equip
  toggle and `setEquipped` sync) exposed that `SlaActor._onDeleteDescendantDocuments` only removed
  copied effects for traits, so deleting an equipped weapon, armor or Gear item left its Active
  Effect on the actor permanently. The cleanup was first keyed on an `EFFECT_CLEANUP_ON_DELETE_TYPES` set in
  `module/documents/actor.mjs` (since replaced by the `delete` event in `derived/effect-triggers.mjs`), which deliberately excludes drugs because using the last dose
  deletes the item right after applying an effect that has to outlive it. When a feature copies
  state from item to actor, list its lifecycle ends (unequip, delete, consume) and test each; and
  when widening a cleanup to more types, check whether any type is deleted as part of its own
  success path. The e2e test fails with the cleanup reverted to traits only, which is how to
  confirm it exercises the fix.
- **Hooks that start async work don't make `await document.update()` wait for it, so a setter that
  used to sync inline needs an explicit "settled" handle.** Moving the effect sync from
  `SlaItem#setEquipped` into `SlaActor#_onUpdateDescendantDocuments` (so every writer of
  `system.equipped` gets it) meant `await item.update(...)` resolved with the sync merely _queued_.
  Callers that read the result straight away (the NPC auto-equip drop, the #363 handler tests) would
  race. The fix is `item.effectsSettled()`, which awaits the per-item queue; the hook has already
  enqueued by the time `update()` resolves because Foundry runs `_on*` document hooks before it
  resolves the call. Two related traps: a sync that is "delete stale, then create" is not idempotent
  under overlap, so rapid toggles need a per-key queue (`helpers/keyed-queue.mjs`), and an e2e test
  for a hook-driven effect must not `await` the sync it is trying to prove happens on its own, or it
  tests the setter rather than the hook. Prove each piece by removing it from the installed copy
  under `/root/foundry-data/Data/systems/sla-industries` and watching the matching test fail.
- **`createEmbeddedDocuments` does not reliably return documents in input order, so destructuring
  its result by position makes a flaky test.** Two different `regression-damage.spec.js` armor
  tests failed intermittently during stage 3 of the effect-trigger work (`armorRes` read the
  shield's 12 where the body armor's 10 was expected, and a body armor read 0). A probe that created
  an armor + shield pair 40 times and compared `created[0]`/`created[1]` against the input order saw
  swaps in 5 of 40 runs, and still did so with the new actor hooks disabled, so it is Foundry
  behaviour and not the change under test. Look the created documents up by name (or by a marker
  field) instead of by index in any test that builds more than one item in a single call.
- **Merging an unknown key into a DataModel's data is silently discarded, so a "set the duration" feature
  can ship dead for a whole Foundry version.** `SlaItem#_getDurationSeconds` fed
  `foundry.utils.mergeObject(data.duration, { seconds })`, but Foundry v14's `ActiveEffectDuration`
  schema is `value` / `units` / `expiry` / `expired`, so a drug's "2 hours" never reached the copied
  effect and nothing in the suite noticed. A live probe (use a drug, read `effect.toObject().duration`
  and `effect.isTemporary`) showed `value: null`. Check the persisted data against the current schema
  (`effect.schema.fields.duration.fields`) after any upgrade of the Foundry compatibility line, and
  assert on the stored result, not on the call.
- **Hand-rolled effect math must honour `ActiveEffect#isSuppressed`, not just `disabled`.**
  `computeActiveEffectFieldValue` mirrored `Actor#applyActiveEffects` but only skipped `disabled`
  effects, while core also skips suppressed ones (an expired timed effect has `duration.expired`, so
  `isSuppressed` and not `active`). With world time advanced past an effect's length, the effect showed
  as expired on the sheet while its +2 STR still counted. `isEffectActive` now mirrors core's `active`.
  Same rule as the #359 entry: when copying a core algorithm, copy its eligibility test too.
- **World time is not a real-time clock.** Foundry's `game.time.worldTime` only changes when something
  calls `game.time.advance` (a GM macro, a calendar module, or combat when `CONFIG.time.roundTime` /
  `turnTime` is nonzero; both default to 0). Any feature built on real-time durations needs a decided
  source for that clock, or its effects never expire in play. An e2e test for expiry has to advance the
  clock itself, and restore it in a `finally`.
- **A mutation check can show your own explanation was wrong.** Reverting the `delete data.start` line
  did not fail the duration test: an effect authored on an item has no `start` for Foundry to reuse, so
  the "copy would expire instantly" story I had written was unverified. The line stays as a safeguard,
  with a comment that says only what was checked.
- **Core treats an infinite remaining time as "reached", so a rounds effect with no round length ends at the
  first clock tick.** I planned for a round-based effect used outside combat with `CONFIG.time.roundTime = 0`
  to "never expire", reading `_prepareCombatBasedDuration` (no combat and no seconds gives `remaining: Infinity`).
  The live test showed the opposite: `ActiveEffectRegistry#refresh` computes
  `durationReached = remaining <= 0 || !Number.isFinite(remaining)`, so the effect expires on the next
  `updateWorldTime`. Reading one half of a core flow and assuming the other half is how this gets missed; run
  the case. The setting hint, `WORLD_SETTINGS.md` and the e2e test now state the real behaviour.
- **A prepared `ActiveEffect#duration` is not the stored duration.** Outside combat with a round length set,
  core reframes a rounds effect as time-based, so the live `effect.duration.units` reads `seconds` while
  `effect.toObject().duration.units` is still `rounds`; `duration.value` reads `Infinity` for a non-temporary
  effect where the stored value is `null`. Assert on `toObject()` for what was written and on the live
  object for how it behaves.
- **A scene-control tool is keyed by id and rendered as `button[data-action="tool"][data-tool=<name>]`.**
  `getSceneControlButtons` receives an object (`controls.tokens.tools`), not an array; a `button: true` tool
  resolves on click without becoming the active tool, and `visible: game.user.isGM` hides it from players.
- **Foundry fills `duration.expiry` with `turnStart` for any effect created with a numeric duration, and
  core then only expires it at its owner's next turn start in combat.** The user's "1 hour" drug stayed
  active after the clock moved 8 hours because of it (probe: expiry `turnStart` stayed unexpired after +8h,
  expired after `combat.nextTurn()`; the same effect with the duration typed in afterwards, expiry `null`,
  expired on the first clock change). The schema default is `initial: d => typeof d?.duration?.value ===
"number" ? "turnStart" : null`, so how an effect was created decides its behaviour. For clock-based
  durations the system treats the default as "no event" (`effectiveExpiry`), normalises it away on copy, and
  runs its own expiry pass. When a symptom depends on how a document was created, probe both creation paths.
- **Foundry's world calendar was inconsistent with itself (until v14 build 370), so build date controls on
  what it displays, and never hard-code leap years in e2e tests.** Before build 370 `timeToComponents` showed
  29 February in years 7, 11, ... 2203 while `isLeapYear` and `componentsToTime` assumed 8, 12, ... 2204. Build
  370 fixed that (verified live: 2200 and 2204 leap, 2203 not), which silently broke three game-clock e2e tests
  that hard-coded 2203 as leap (issue #428). The code was fine because it reads the displayed flag; the tests
  now look up leap/non-leap years from the live calendar. On the old calendar
  `timeToComponents(componentsToTime(date))` could land a day off, and a naive form would offer 29 February in
  the wrong years. Probe a range of years against the live calendar before
  trusting any date arithmetic, and verify with a round trip through the real UI. Also, month names in the
  calendar config are localization keys, and `componentsToTime` takes a zero-based day-of-year, not a month and day.
- **A live "is it overdue" check can hide a missing persistence step in a test.** The first version of the
  "duration typed in after the time passed" test passed even with the recheck hooks disabled, because the
  derived math zeroes an overdue bonus by itself and the test only read the STR total. Assert on the stored
  flag (`toObject().duration.expired`) that the feature is responsible for, and run the mutation check:
  it only means something once reverting the code makes the test fail.
- **A mutation that does not apply proves nothing; check it landed.** Two of my mutation runs "passed"
  because a `sed` pattern no longer matched the Prettier-formatted source. Print a count or the changed line
  after each mutation (and `diff` the restored file) before reading the test result.
- **`.sla-effect-meta` had no style at all**, so the remaining-time text inherited a dark colour on the dark
  row and read as blank in the user's screenshot. When a screenshot shows "nothing there", check whether the
  element exists and is merely unstyled before debugging data.
- **Deleting an effect in the same tick as a clock change races Foundry's own expiry writes.** Advancing the clock
  made core mark the affected effects expired with its own updates; our expiry pass deleted the orphaned copies of a
  used-up drug at the same moment, so the server rejected core's updates with `undefined id [...] does not exist in
the EmbeddedCollection collection` and the GM saw a red toast. The stack ended in `ServerDatabaseBackend._updateDocuments`
  (a server-side rejection of an update for a vanished id), not in any of our code, which is why guarding our own
  writes with `actor.effects.has(id)` alone did not help. A "drug with several timed effects" test passed on the
  broken code; only the used-up-drug case (`regression-effect-expiry.spec.js`, "a used-up drug with several timed
  effects") reproduced it. Rule: when the system deletes documents that core is also updating in response to the same
  event, write the state core would write first and delete a moment later (`CORE_REFRESH_SETTLE_MS`); serialize our
  own passes per owner (`createKeyedQueue`) and re-check ids against the live collection before each write. Capture the
  console `error` stack in the e2e test (`page.on('console')`) to see which layer throws before guessing.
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
- **Pressing Escape with no window open opens Foundry's main menu, and its `dialog#menu` then swallows every click.**
  PR 415 made `closeApplicationWindows` await each `app.close()`; its trailing `Escape` then fired on an empty
  screen, and `regression-item-sheets.spec.js` "when this effect applies selector" (which closes windows inside
  a loop and keeps clicking) failed 3 of 3 on shard 2 with `<dialog id="menu"> ... intercepts pointer events`.
  It reproduced locally 100% and passed after the fix: Escape is now pressed only while a
  `.application.window-app` is still on screen. Tests that call the helper only at the end never noticed,
  because the next test reloads the game. When a helper's timing changes, run a test that uses it mid-test,
  not just end-of-test callers.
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
- **A document's `_onUpdate` runs on every connected client, so any write inside it fails for users without permission.**
  Issue 418: `SlaActor#_onUpdate` ran `handleWoundEffects` (`toggleStatusEffect`) and the HP clamp on all clients, so a
  player's client tried to create ActiveEffects on an NPC they do not own ("lacks permission"), and several clients
  racing on the same effect gave "ActiveEffect does not exist". The `_on*DescendantDocuments` hooks beside it already
  checked `game.user.id !== userId`; `_onUpdate` did not. A second cause was the attacker's client writing the head wound
  straight to an unowned target (`applyHeadshotSideEffect`). Rule: guard every write inside a document lifecycle hook
  with `game.user.id !== userId`, and when a player must change a document they cannot modify, check
  `canUserModify` first and relay a narrow action (`{ action, actorUuid }`, never arbitrary data) over the system socket
  (`"socket": true` in `system.json`) to the active GM. Unit tests pin both in `head-wound-permissions.test.mjs`. A GM-only test cannot see this bug class (the
  GM can write everywhere, so nothing fails on its client); `regression-head-wound-permissions.spec.js` logs in a
  second, passwordless PLAYER client (`joinAs` in `fixtures.js`), covers all six wound locations, the relay and the
  no-GM branch, and fails with the `_onUpdate` guard removed.
- **A colour passed from JS as a hex string defeats theming, and an `!important` override hides the mess.** The chat
  cards were styled by ~55 inline `style=` attributes plus `resultColor`/`borderColor`/`textColor` hex strings built
  in seven roll files, while `_chat.scss` forced `background:#000 !important` over the top. Result: two different
  frames, greys at ~2.3-4.4:1 contrast, and `--sla-text-muted` / `--sla-warning` referenced with fallbacks in 17
  places but never defined. Rule: pass a state (`outcome`, `isHit`) from JS and style it in SCSS from tokens; define a
  token before using it with a fallback. `tests/unit/chat-templates.test.mjs` now fails on any inline `style=`, hex
  colour, missing localization key or `<button>` without `type="button"` in `templates/chat/`. It caught an untyped
  Undo button on its first run.
- **Stored chat messages keep their old markup.** `message.content` is baked HTML, so restyling a template only
  changes new cards; old messages still carry inline styles and the old class names. Keep old class names harmless
  when removing a rule, and don't assume a visual change reaches the existing chat log.
- **Playwright in this cloud image can ask for a different Chromium build than the one installed.** `npx playwright
test` failed with "Executable doesn't exist ... chromium_headless_shell-1217" while 1243 was present. Don't run
  `playwright install`; point a throwaway config's `launchOptions.executablePath` at `/opt/pw-browsers/chromium`.
  Run `FOUNDRY_DATA_DIR=/root/foundry-data bash scripts/cloud-foundry.sh prepare` (the session hook's data dir) to
  deploy a build into the running Foundry; without it the script writes to `/home/ubuntu/foundry-data`, which the
  container does not read.
- **A control that only has a click listener is invisible to keyboard users.** The actor sheet's rolls, edit/delete,
  equip, condition toggles and chip-remove were `<a>` elements without `href` (not in the Tab order) behind a single
  delegated `click` handler, and the wound slots had `role="button"` and `tabindex="0"` but no key handler, so the
  focus styles written for them could never appear. Styling a control for focus does not make it focusable. Rule:
  use a real `<button>`, or run it through `action-keyboard.mjs`; verify by tabbing to it and pressing Enter/Space.
  Also: SVG elements have no `.click()` method, so synthesize `new MouseEvent('click', { bubbles: true })`; and a
  sheet re-render after an action drops focus to the body, so restore it or keyboard users lose their place.

- **Contrast fixes need the same selector specificity as the rule they override, and a stale rule can hide behind a
  higher one.** Empty-state text stayed at #555 (2.8:1) after a `.sla-empty-state` override because the real rule was
  `.sla-sheet .sla-table .sla-table-empty td`, more specific. Measure the rendered page instead of trusting the
  stylesheet: compute each text node's size and contrast against its effective background (the NPC skills table
  turned out to be `#800000`/`#111` on dark, a light-theme leftover). Brand-accent colours that pass as a frame fail
  as small text, so keep a separate lightened `--sla-*-text` token. Rendering real templates in a bare page also
  gives false 1:1 results for text that inherits Foundry's base colour; check those against the live app.
- **Documentation that points at "the pattern to copy" must be checked against the files it names.** DEVELOPER.md told
  contributors to follow "any of the four templates under `templates/dialogs/`" for the no-inline-style pattern; the XP
  dialog had 68 inline styles and the Ebb cast dialog 8, so the doc was steering people toward the anti-pattern. A
  template-scan unit test (`dialog-templates.test.mjs`) now backs the claim. Same file revealed three more traps: a
  confirm dialog built with the default `showCancel: false` had no Cancel button (destructive confirms had only the
  window's close control); an item name interpolated into dialog HTML without `escapeHTML`; and replacing
  `style.display = 'none'` with a CSS-hidden default requires switching every JS toggle to `hidden`, or the element
  never shows again.
- **A static render only tests the CSS whose root selector it reproduces.** The item sheet styles are scoped to
  `form.application.sla-industries.item`, so rendering the templates inside a plain `<div>` produced a convincing but
  unstyled page and false "2.16:1" results for rules that were fine. Wrap the markup in the real root element
  (here a `<form class="application ...">`) before trusting a screenshot or a contrast measurement. Contrast
  measured from computed `color` also ignores `opacity` and `background-image`: theme partials that dimmed labels
  with `opacity: 0.8` and a sidebar whose text sat on a CSS gradient/variable background needed their ratios computed
  from the actual token values.
- **Unique ids for label pairing must embed something unique to the document.** Fixed ids (`for="weight"`) collide
  as soon as two sheets of the same type are open and silently pair the label with the first sheet's field. Item
  partials use `sla-{{item.id}}-<field>`; actor sheets use `aria-label` for the same reason.
- **A live region only announces changes inside it, so it has to wrap everything that changes.** The Game Clock put
  `aria-live` on the date element only, while `#followClock()` rewrote the date and the time (and the time is the part
  that changes most), so a screen-reader user advancing time heard nothing for the time. Wrap the whole reading in one
  `role="status"` element with `aria-atomic="true"`. Likewise an error shown in a separate `role="alert"` paragraph does
  not tell the user which field caused it: mark that field `aria-invalid` and move focus to it.
- **Check a control's text at its real width in the real font before widening or wrapping it.** The Game Clock preset
  labels ("+8 hours") did not fit four to a row in the uppercase, letter-spaced header font. Letting them wrap (the first
  fix) left one two-line button among one-line ones and looked worse than the original. The fix that works is to change
  what the control says, not how it wraps: compact visible text (`+8h`) with the full wording in `aria-label`/`title`, and
  icons instead of row captions.
- **Settings text hard-coded at registration cannot be translated, and the setting's doc drifts silently.** The
  twelve visible world settings were registered with English `name`/`hint` literals (Foundry localizes a key, so the
  literals were the only thing stopping translation), every toggle started with "Enable" and repeated "When enabled /
  When disabled", and `.docs/WORLD_SETTINGS.md` had no entry at all for `packagesCompendiumId`. Put settings in a data
  table, register from it, and test the table against the language file and the doc so a new setting cannot ship
  half-described. Display names may change; keys may not (worlds store values under the key).
- **Toast text is user interface, so it needs the same rules as the rest of the UI, and it needs one door.** About
  100 of 120 notifications were English literals with a mix of "SLA |" prefixes, "See console for details", and
  inconsistent severity (running out of ammo was an error, hitting a stat requirement an error, an unequipped weapon
  plain info even though the action was blocked). Because each call site chose its own wording and level, there was
  nothing to test. Route every toast through one helper that takes a language key, then a unit test can scan the source
  for direct `ui.notifications` calls, check every key exists, check each `{placeholder}` is supplied, and enforce wording
  rules. A message-catalog script (parse each call, map it to a key and rewrite) turned a 120-site edit into a reviewable
  table instead of 120 hand edits.
- **A button-visibility rule written as a list of special cases silently misses the combinations nobody listed.**
  Issue 421: `buildEbbDamageFormula` (`module/sheets/actor/roll-math.mjs`) showed the Remove Wounds button for
  (Effect, no HP formula) and (Heal, `or` mode, with HP formula) only, so the rulebook's own Rank 1 Heal Wound
  (Heal, no HP formula, 1 wound) rendered a card with no buttons, and the wound could not be removed. The existing
  test covered only the Effect case, so it passed. Rule: when a control's visibility depends on several item
  fields, write one test per real rulebook entry (see the Heal table in `EBB_SYSTEM.md`) instead of per branch of
  the code, and check the matrix for any entry that produces zero controls. The unit tests prove the logic;
  `regression-ebb-heal.spec.js` clicks the real rendered card, but it needs a live Foundry to run.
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
- **Issue 420: core's chat-bar visibility already hides SLA rolls, so "native control not working" was the wrong
  premise.** `tests/e2e/regression-roll-visibility.spec.js` (GM + roller + observer clients) runs the real stat,
  weapon, Ebb and damage orchestrators in public/gm/blind/self and passes all 16 cases: blind hides the card from
  the roller and observer, gm/self hide it from the observer. Every site calls `roll.toMessage` with no
  `messageMode`, so it only follows the global `core.messageMode` setting; the real gaps are no per-roll control and
  the Luck dialog's `game.dice3d.showForRoll(roll, user, true)` calls (`luck-dialog.mjs`), which pass no
  whisper/blind and so animate to everyone. DSN is not installed in the sandbox, so animation leaks are untested.
  Rule: before building a fix for "X is broken", write the two-client repro first; it turned a suspected core bug
  into a scoped feature plus one confirmed leak.
- **`createEmbeddedDocuments` does not return documents in input order, so destructuring its result by position is a latent flake.**
  `regression-roll-visibility.spec.js` created a weapon, a discipline and an Ebb formula in one call and took `[weapon, discipline, ebb]` from
  the result. The suite passed several times, then failed intermittently, in different tests each run: the weapon gate said "not equipped" and
  `executeEbbRoll` threw `Cannot read properties of undefined (reading 'toLowerCase')` because an id pointed at the wrong item (a character also
  gets an auto-created natural weapon, which is one reason the order can shift). Rule: look created items up by name or type (`created.find`),
  never by array position, and when a spec fails in a different place each run, suspect the setup before the product.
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
- **Chat text is stored, so it is both a translation problem and an injection surface.** Message content is baked at
  creation (in the roller's language, never re-rendered), and the chat templates print notes and flavor with `{{{ }}}`,
  so any actor, item or target name interpolated into those strings is raw HTML in everyone's chat log. A name like
  `<img src=x onerror=...>` was enough. Escape names at the moment they enter the string (`esc()`), and keep the helper
  `t()` tolerant of a missing `game` so the many pure functions that build this text stay unit-testable; tests that
  assert wording load the real English file instead of hard-coding it.
- **When a merge brings in a refactor of the code you just changed, redo the change on top of it, do not pick a side.**
  Main replaced the inline roll-modifier note in the stat, skill and Ebb rolls with one shared `buildRollModifierNote`;
  keeping my localized inline copies would have localized dead code. Take the refactor, then localize the shared function.
- **State that only lives in one client's memory cannot be shown to anyone else.** The once-per-turn movement lock was a
  `Map` in each browser, which is enough to block a move but made a "has moved" marker in the combat tracker impossible
  for other players. If other clients must see a state, store it on a document (a flag), let the user who changed it write
  it, let the active GM clear it, and keep the local copy only as the fast path. Also check that status icons are unique:
  Dead and Critical shared the skull, so colour and icon could not tell them apart.
- **Check that a template is rendered before you elevate it.** Four actor partials (`traits`, `bio-traits-tab`, `ebb`,
  `ebb-drop-zone`) looked like the biggest leftover: hard-coded English, dozens of inline styles, raw hex. They were only
  preloaded in `helpers/templates.mjs` and no sheet included them; two tests even carried a `LEGACY` skip list for them. A
  grep of `{{> ...}}` includes would have said so in seconds. Dead markup is deleted, not restyled, and
  `template-inline-styles.test.mjs` now fails on any template nothing references.
- **A fallback literal hides an untranslated label.** The actor tab config carried English labels and the code
  localized them with `loc !== key ? loc : t.label`, so it looked translated while the config still held English, and the
  NPC sheet's list was a copy. Put the key in the config and let the lookup be the only path. A scan test for
  `title:` / `label:` literals found the tab labels and a context-menu entry that a text search for dialog titles missed.

- **A bulk find-and-replace over stylesheets must skip comments and definitions.** The first colour pass rewrote hex
  values inside `//` comments (a contrast note became `var(--sla-gray-800) on var(--sla-bg-panel)`) and a count of "hex
  colours" included issue references like `#243`. Make the script skip comment and token-definition lines, and read the
  diff for non-code lines before committing. Mapping by value alone is also wrong for greys: the same `#888` is a text
  colour in `color:` and a line colour elsewhere, so the mapping looked at the property.
- **A `root: true` part loses its wrapper element, and a static render cannot show it.** With `PARTS.body.root: true`
  Foundry does `element.replaceChildren(...template.children)`, so the template's outer `<div class="sla-item-root
drug-theme">` never reaches the DOM. Every per-type theme rule written against it (tokens, headers, frames, stripes,
  tab layout) silently matched nothing in real Foundry, while my static HTML harness, which wrote the theme class on the
  form by hand, looked perfect. When styling depends on a class from a template's root element, check the live DOM
  (`item.sheet.element.querySelector(...)`), and add the classes in `_onRender` (`helpers/item-theme.mjs`). The local
  Foundry is drivable: join `/join` as Gamemaster (no password), create a document, render its sheet.
- **A colour merge must keep both ends of a gradient and a frame's contrast pair.** Mapping many dark tints to one token
  flattened every theme gradient (`#2a1810 -> #1a1008` became one flat colour). Gradients and frame colours that carry a
  theme's identity are kept as exact `--sla-tone-*` tokens instead of being merged.
- **Selectors that name a bare item type (`.item.ebbFormula`) match nothing on the item sheet.** The form is
  `.application.sla-industries.item`; the type is only on `.window-content` as `<type>-theme` (re-added in `_onRender`).
  The spectral theme's header rule used the bare form, so Ebb headers silently had no tint while the dossier trio used a
  different flat-black rule, and nobody noticed because each sheet looked plausible on its own. Compare all item types in
  one live screenshot grid (local Foundry, one `Item.create` per type) instead of judging a sheet alone.
  `tests/unit/item-theme-headers.test.mjs` pins the header contract and ratchets the remaining legacy selectors (23).
- **Retiring dead item-sheet selectors: convert, move to tokens, or delete, and decide with a before/after grid.** The 23
  leftover `.item.<type>` lines are gone and the ratchet in `tests/unit/item-theme-headers.test.mjs` is now an exact 0.
  Three rules came out of it. (1) `.window-content` itself carries `<type>-theme`, so write
  `form.application.sla-industries.item .window-content.<type>-theme` (compound), not a descendant selector.
  (2) The base field rules in `_fields.scss` are `!important` and read `--sla-type-input-bg` / `--sla-type-input-border`,
  so a type restyles inputs by setting those tokens in `_tokens.scss`, never with its own input rule. (3) Most of the dead
  rules were duplicates of live styling (species/package/skill/trait window and field rules, the discipline tab twins), and
  only a before/after screenshot plus a computed-style diff showed which ones changed anything; deleting them beat
  converting them. The contrast sweep also caught the Skill "Field Manual" stamp at 3.89:1 (`#f0f0f0` on a `#4a78c0`
  gradient), which no one had noticed. A UI test that only reads computed colours from the real rendered sheet
  (`regression-item-sheets.spec.js`) is what proves the Ebb rule applies.
- **A visible fade must not come from opacity alone.** Faded icon buttons at 0.55 opacity dropped to 2.2-2.6:1 against the
  black loadout rows; draining the colour to `--sla-text-dim` at rest reads as receded and stays at 4.5:1.
- **Never replace a range between two anchors in a stylesheet.** Swapping the stat-mode banner rule for a new one, I cut
  from its start to the next selector I remembered (`.sla-wound-summary`); the 129 lines between them were the whole
  Status & wounds layout (health row, HP bar, wound diagram, encumbrance warning). It passed format and unit tests and
  was only found from a screenshot. Remove exactly the rule you mean (match its closing brace), read the diff for
  deleted lines you did not intend (`git diff --stat` and a scan of `-` lines), and keep a required-selectors test
  (`tests/unit/scss-required-rules.test.mjs`) for layout nothing else covers.
- **Put dialog actions outside the scrolling part.** `PARTS.body.scrollable: ['']` made the whole dialog scroll, so the
  Commit button was just the last row of a long list and vanished on short windows; ApplicationV2 windows are also not
  resizable unless `window.resizable: true`. Wrap the long content in its own scroll container, pin the footer, and
  clamp the opening height to the viewport (`xp-dialog.mjs`, `_dialog.scss`). Other tall dialogs should follow it.
- **A red `main` e2e run hides which failures are yours.** Five different e2e specs had gone stale against the live markup
  (damage-card regex still expecting `<span>`/`<strong>` instead of `<dl>`, a toxicant card with no `dl.sla-chat-facts`,
  an NPC stat roll that now opens a dialog instead of posting a message, Foundry v14's file picker using
  `id="file-picker"` rather than a `.filepicker` class) while every PR shipped "not my failure". Reproduce each failing
  spec against a live Foundry before deciding it is flaky, and remember the sandbox serves the system from
  `/root/foundry-data` while `scripts/cloud-foundry.sh prepare` defaults to `/home/ubuntu/foundry-data` — pass
  `FOUNDRY_DATA_DIR=/root/foundry-data` or your template edits never reach the running Foundry.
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
- **A hook-driven re-render can swallow an input the user is typing into.** The Combat HUD
  (`module/apps/combat-hud.mjs`) re-renders on a 50 ms debounce whenever `updateActor`,
  `controlToken`, `targetToken` or `updateCombat` fire. Its HP inputs aren't part of a form, so
  they only save on their own `change` event. In `regression-combat-hud.spec.js` a render queued
  by the previous `actor.update` landed between `fill('12')` and `blur()`. That replaced the
  input, the `change` event never fired, and HP stayed at 20. The test passed on its own and only
  failed when run inside the longer regression batch. A GM would hit the same thing when a player
  moves a token or rolls mid-edit. The fix was to skip the refresh while an input inside the app
  has focus and run it on `focusout`. Any non-form ApplicationV2 that re-renders from world hooks
  needs the same guard. Treat a timing-dependent e2e failure like this as a real race to fix,
  not a flake.
- **`npm version` could never promote the changelog, because a prose line matched the heading search.**
  `scripts/version.mjs` located the Unreleased section with `indexOf('## [Unreleased]')`, but the changelog
  intro quotes that string in backticks on line 7, so the "section" it found was empty and it always exited with
  "[Unreleased] section is empty" (hit while preparing 2.19.0; releases 2.18.x were prepared by hand). Anchor
  heading searches to a line start (`/^## \[Unreleased\]/m`); `tests/unit/prepare-release.test.mjs` pins it for
  the new release script. It also showed that a script nobody runs end to end rots: the release-PR flow now runs
  `scripts/prepare-release.mjs` on every release.
- **Style ApplicationV2 windows with `.application`, not `.window-app`.** The Blind GM Roll header toggle's rules were all
  scoped to `.window-app .window-header`, which ApplicationV2 windows don't carry, so none of them ever applied and Foundry's
  global `button:focus` (orange outline plus glow) made a merely-clicked button look "on". Check what actually matches with
  a rendered sheet (CDP `CSS.getMatchedStylesForNode` or a screenshot), not just that the stylesheet compiles.
- **Foundry strips the `hidden` attribute from stored chat message HTML, so a card that "starts
  hidden" via `hidden` renders open.** Issue #444: the success-die breakdown in
  `generateDiceTooltip` (`module/helpers/dice.mjs`) was `<div class="dice-tooltip" hidden>`; the
  template and an e2e test that injected the template into a detached `<div>` both looked right,
  but a posted `ChatMessage` came back as `<div class="dice-tooltip">` and displayed open. Use a
  class (`is-collapsed`) for initial UI state in chat content, and test through a real
  `ChatMessage.create` rendered in `#chat`, not a detached fragment. The first attempt at this
  issue wrongly collapsed whole cards because the request was read too broadly — when a report
  says "collapsed", find the specific element that is visibly open before designing anything.
- **`npm run build` does not redeploy to the running Foundry, and the data dir the script uses may
  not be the one the container mounts.** Issue #423: the first e2e run exercised stale code (HP
  unchanged) because `scripts/cloud-foundry.sh start` copied `dist/` into `/home/ubuntu/foundry-data`
  while the already-running container mounted `/root/foundry-data` (check with `docker inspect
foundry`). Before trusting a failing or passing e2e in a cloud session, grep the _mounted_
  `Data/systems/sla-industries` for a symbol you just added. Also, don't hard-code a max HP in an
  e2e: a default character's derived `hp.max` was 11, not the 20 written into the fixture; read
  `actor.system.hp.max` back instead.
- **A theme that overrides `:root` tokens must re-declare any token built from other tokens.** The
  "New" theme (`src/scss/global/_theme-new.scss`) sets `--sla-bg-dark` and `--sla-accent` under
  `body.sla-theme-new`, but `--sla-focus-ring` is defined at `:root` as
  `0 0 0 2px var(--sla-bg-dark), 0 0 0 4px var(--sla-accent)`. A custom property that contains
  `var()` is resolved where it is declared, so the ring kept Original's colours until it was
  re-declared under the theme. Also, the raw-hex lint (`scss-colors.test.mjs`) only skips `--token:`
  definition lines, so a theme file can hold hex values without being added to its allow-list, but
  `rgba()` literals (the Original orange `208, 94, 26`) were not covered and showed through a recolour;
  tints now use `rgba(var(--sla-accent-rgb), a)` and the lint rejects the literal. A colour that
  JS bakes into an inline style has the same trap: the Edit/Play switch read `--sla-accent` once
  with `getComputedStyle(document.documentElement)`, which cannot see a class on `body`, so its
  thumb stayed orange under the New theme (the SCSS meant to colour it used the v1 `.window-app`
  selector and never matched). Inline colours must be `var()` references. To prove Original did not
  change, record computed styles before and after (a scratch Playwright probe) rather than eyeballing.
  After adding a theme, screenshot a real sheet in both themes (`regression-ui-theme.spec.js`
  asserts computed colours; it does not look at pixels).
- **A new Handlebars partial must be added to `preloadHandlebarsTemplates`, or the whole sheet fails to
  render.** The vitals strip (`templates/actor/parts/vitals-strip.hbs`) was included by
  `actor-sheet-v2.hbs` but not listed in `module/helpers/templates.mjs`, so every Operative sheet
  threw `Failed to render Application "SlaActorSheet-..."` with no mention of the missing partial.
  Unit tests that read templates passed, because they only check that a template file is referenced.
  `tests/unit/template-partials-preloaded.test.mjs` now fails when an included partial is missing from
  the preload list. When a sheet will not render after a template change, check the preload list first.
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
- **ID attributes in sheet templates must carry the document id.** Fixed ids (`id="lad-check"`,
  `id="sla-tabpanel-main"`) are fine until two sheets are open, then `aria-controls`, `aria-labelledby` and
  `<label for>` point at whichever came first. `regression-accessibility.spec.js` opens several sheets at once and
  fails on any duplicate id or dangling reference; use `-{{actor.id}}` / `-{{item.id}}` for new ids.
- **Prove a "no visible change" stylesheet cleanup with a computed-style snapshot, not by eye.** Stage 3 removed
  about 600 lines, scoped the global rules and merged 20 duplicated rules. A throwaway Playwright probe walked 84
  surfaces (every Operative, NPC and vehicle tab, 14 item types, dialogs, a chat card, the HUD, edit mode,
  wounded and critical states, hover and focus, both themes), recorded about 45 computed properties plus the
  rounded size of every element (about 9,900 elements), and diffed before against after. Run the probe twice on the
  same build first: the only noise was a 0.016px auto-margin, so the diff treats sub-0.05px differences as equal.
  Include states (a rule that only matters when a toggle is active is invisible in a default snapshot) and a few of
  Foundry's own windows (the Create Actor dialog, Configure Settings), because the point of scoping a rule is that
  those _do_ change.
- **A class that no template mentions is a dead rule, but grep for it as a whole word.** `effect-source` looked unused
  because the only match was inside `sla-effect-source`. And the reverse: a theme rule can target a class the markup
  stopped using, so it never applies. The New theme's `.header-section-title` bars and its diamond ornament were
  dead for that reason (the Finance heading is a `<summary>`), and the diamond was described in a changelog entry and
  a commit message without ever having been seen. Check a claimed visual effect with a computed-style assertion or a
  screenshot of the real element before writing it down.
- **Merge duplicated CSS rules property by property, not by pasting.** For two rules with the same selector the
  later declaration wins, except that an earlier `!important` beats a later plain one; a block that merges the
  same nested selectors (`label`, `input`) the same way, with declarations before nested rules (Sass deprecates the
  other order), keeps the result. Check it with the probe, because moving a rule later in the file can change which
  of two equal-specificity rules wins for a different selector.
- **A saturated frame colour is not a text colour, and the New theme's pale fields break forced inks.** The Threat
  sheets' maroon, the Operative orange and the chat danger red are fine as fills and frames but only 2.4 to 4.5:1 as
  text, and a contrast spec that scanned only the sheets the user had named missed the Operative sheet's rating
  fields and the chat cards. Scan every surface, in both themes, with the same function. The same scan found the
  New theme's Credits and Debt fields at 1.5 and 2.4:1: Original forced green and red ink with `!important` on a
  dark field, and New put a pale field under it. A theme that changes a field's background has to re-check every
  rule that forces an ink colour on that field (`grep '!important' ... color`). A scanner also needs to know about
  text that sits on a sibling (the Edit/Play thumb), or it reports a false 1.8:1; test that case on its own.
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
- **A delegated listener's `ev.currentTarget` is the element it is attached to, not the one that was clicked or changed.**
  `XPDialog._onRender` (`module/apps/xp-dialog.mjs`) handled `change` on the dialog root and passed the raw event to
  `_selectSkillUpgrade` and friends, which read `event.currentTarget` as the `<select>`. They got the root instead, so
  no upgrade was ever recorded and Total XP stayed 0 (#472). The click handlers beside it already passed
  `{ currentTarget: el }`. When delegating, give the handler the matched element (a shim, or read `ev.target`), and test
  through the real `<select>`/button, since calling the handler directly with a fake event hides this.
  The same test caught a second bug: choosing the blank option deleted `pendingUpgrades.skills['']` (the select's empty value) instead of the skill, so a cleared upgrade still cost XP. Key by `data-skill-id`, not `select.value`, when the value can be empty.
- **A GM cannot see player-only UI, so a GM-mode e2e test proves nothing about it.** The XP dialog's skill and
  discipline panels render only in player mode (`{{#if isGM}}` shows the ledger form instead), and the e2e user is
  a GM. The #471 spec therefore overrides `game.user.isGM` with `Object.defineProperty` before opening the dialog
  and restores it afterwards; a test that opens the dialog as the GM passes whether or not the Ebb panel is gated.
- **A workaround you repeat every session is a bug in the tooling, not a step.** Cloud e2e runs needed a temporary
  `executablePath` edit in `playwright.config.js` (to be reverted before committing) and a manual copy of `dist/` into
  Foundry's own `Data/systems/sla-industries`, because `npm run build` never touches that copy and specs ran against
  stale code. The session-start hook's `npm install` also rewrote `package-lock.json` (npm 10 drops `libc` fields),
  dirtying every session's tree. All three are now fixed in code: the config auto-falls back to the sandbox browser only
  when the pinned one is missing, `tests/e2e/global-setup.js` re-syncs Foundry's copy before each cloud run, and the hook
  uses `npm ci`. When a doc says "temporarily edit X, then revert", fix X so nobody has to.
- **Drive UI sync from the full control list, not from a sparse state map.** The XP dialog's
  `_updatePendingUpgrades` (`module/apps/xp-dialog.mjs`) looped over `pendingUpgrades.stats`, but `_decreaseStat`
  deletes a stat's key at 0, so the loop never reached it again and its "+1" badge and enabled -1 button stayed
  stale (#473). The "hide it" branch was dead code. When state is stored sparsely and entries get deleted, iterate
  the rendered rows (or a fixed key list) and default the missing value, and put the per-row decision in a pure
  helper (`xp-stat-display-pure.mjs`) a unit test can pin. Test the "undo back to empty" path, not only "add".
- **`@use` hoists CSS; a mid-file `@import` cannot just become `@use`.** Migrating SCSS off `@import` (#478), `sheets/_actor.scss` imported `actor/index` in the middle of the file, so a plain `@use` would have moved those rules to the top and changed which rule wins. `@include meta.load-css('actor/index')` at the same spot keeps the order. Also, `@use ... as *` of two modules that define the same variable is an error, and `utils/_colors` and `utils/_typography` silently duplicated `utils/_variables`; delete duplicates rather than aliasing them. Verify a Sass refactor by diffing the compiled CSS with comments stripped before and after (comments from `@use`d modules move), not by eye.
- **A `continue` in a commit loop silently drops side effects the cost loop still charges.** `XpDialog._commitChanges` skipped `isNew` skills/disciplines (`continue`) while `_calculateCosts` still billed 2 XP each, so players paid with no ledger entry and no item. When cost and commit are separate loops, handle every branch the cost loop counts, and pin the pairing (cost, ledger row, document change) in a test.
- **`TypeDataModel.migrateData` also runs on partial update data, so a "derive X from Y when X is missing" migration
  corrupts updates.** Adding `carryState` (#485) with a `migrateData` that set it from `equipped` made
  `item.update({ 'system.equipped': false })` on an Owned item turn into `carryState: 'carried'`, because the update
  looked like a legacy document. The e2e spec `regression-carry-state.spec.js` caught it; the unit tests (which called the
  pure migration directly) did not. Give the field no stored default and derive the legacy value in `prepareBaseData`,
  then write the real value on the next create/update. Also: an `initial` on the new field would have silently reset
  every previously equipped item to Carried.
- **Inside `{{#each}}` a partial's plain variable is looked up on the row, not the sheet.** `{{#unless hideEquipToggle}}`
  in `combat-loadout.hbs` read `item.hideEquipToggle` (undefined), so the loadout still rendered its equip toggle; the
  render-the-real-sheet e2e test found it, the template string test passed. Use `@root.<name>` for sheet-level flags
  used inside a loop.
- **`createEmbeddedDocuments` does not return the documents in input order.** A test that took `created[0]` as "the
  weapon" got the trait that was created in the same call. Find by type or name.
- **Do not widen one flag when the rule needs three states.** `equipped` could not say "owned but not carried" (zero
  encumbrance), so rather than overloading it the state became `carryState` with `equipped` kept as a synced, derived
  mirror written only in `SlaItem#_preUpdate`/`_preCreate` (design principles 3 and 5). Every other reader of `equipped`
  (effects, armor, hotbar, gates) kept working without edits.
