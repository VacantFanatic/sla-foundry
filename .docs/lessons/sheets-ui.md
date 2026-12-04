# Lessons: sheets-ui

Sheet/dialog templates, ApplicationV2 parts, accessibility, partials, ids, listeners.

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
- **A control that only has a click listener is invisible to keyboard users.** The actor sheet's rolls, edit/delete,
  equip, condition toggles and chip-remove were `<a>` elements without `href` (not in the Tab order) behind a single
  delegated `click` handler, and the wound slots had `role="button"` and `tabindex="0"` but no key handler, so the
  focus styles written for them could never appear. Styling a control for focus does not make it focusable. Rule:
  use a real `<button>`, or run it through `action-keyboard.mjs`; verify by tabbing to it and pressing Enter/Space.
  Also: SVG elements have no `.click()` method, so synthesize `new MouseEvent('click', { bubbles: true })`; and a
  sheet re-render after an action drops focus to the body, so restore it or keyboard users lose their place.
- **Unique ids for label pairing must embed something unique to the document.** Fixed ids (`for="weight"`) collide
  as soon as two sheets of the same type are open and silently pair the label with the first sheet's field. Item
  partials use `sla-{{item.id}}-<field>`; actor sheets use `aria-label` for the same reason.
- **A live region only announces changes inside it, so it has to wrap everything that changes.** The Game Clock put
  `aria-live` on the date element only, while `#followClock()` rewrote the date and the time (and the time is the part
  that changes most), so a screen-reader user advancing time heard nothing for the time. Wrap the whole reading in one
  `role="status"` element with `aria-atomic="true"`. Likewise an error shown in a separate `role="alert"` paragraph does
  not tell the user which field caused it: mark that field `aria-invalid` and move focus to it.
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
- **Check that a template is rendered before you elevate it.** Four actor partials (`traits`, `bio-traits-tab`, `ebb`,
  `ebb-drop-zone`) looked like the biggest leftover: hard-coded English, dozens of inline styles, raw hex. They were only
  preloaded in `helpers/templates.mjs` and no sheet included them; two tests even carried a `LEGACY` skip list for them. A
  grep of `{{> ...}}` includes would have said so in seconds. Dead markup is deleted, not restyled, and
  `template-inline-styles.test.mjs` now fails on any template nothing references.
- **A fallback literal hides an untranslated label.** The actor tab config carried English labels and the code
  localized them with `loc !== key ? loc : t.label`, so it looked translated while the config still held English, and the
  NPC sheet's list was a copy. Put the key in the config and let the lookup be the only path. A scan test for
  `title:` / `label:` literals found the tab labels and a context-menu entry that a text search for dialog titles missed.
- **A `root: true` part loses its wrapper element, and a static render cannot show it.** With `PARTS.body.root: true`
  Foundry does `element.replaceChildren(...template.children)`, so the template's outer `<div class="sla-item-root
drug-theme">` never reaches the DOM. Every per-type theme rule written against it (tokens, headers, frames, stripes,
  tab layout) silently matched nothing in real Foundry, while my static HTML harness, which wrote the theme class on the
  form by hand, looked perfect. When styling depends on a class from a template's root element, check the live DOM
  (`item.sheet.element.querySelector(...)`), and add the classes in `_onRender` (`helpers/item-theme.mjs`). The local
  Foundry is drivable: join `/join` as Gamemaster (no password), create a document, render its sheet.
- **Put dialog actions outside the scrolling part.** `PARTS.body.scrollable: ['']` made the whole dialog scroll, so the
  Commit button was just the last row of a long list and vanished on short windows; ApplicationV2 windows are also not
  resizable unless `window.resizable: true`. Wrap the long content in its own scroll container, pin the footer, and
  clamp the opening height to the viewport (`xp-dialog.mjs`, `_dialog.scss`). Other tall dialogs should follow it.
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
- **A new Handlebars partial must be added to `preloadHandlebarsTemplates`, or the whole sheet fails to
  render.** The vitals strip (`templates/actor/parts/vitals-strip.hbs`) was included by
  `actor-sheet-v2.hbs` but not listed in `module/helpers/templates.mjs`, so every Operative sheet
  threw `Failed to render Application "SlaActorSheet-..."` with no mention of the missing partial.
  Unit tests that read templates passed, because they only check that a template file is referenced.
  `tests/unit/template-partials-preloaded.test.mjs` now fails when an included partial is missing from
  the preload list. When a sheet will not render after a template change, check the preload list first.
- **ID attributes in sheet templates must carry the document id.** Fixed ids (`id="lad-check"`,
  `id="sla-tabpanel-main"`) are fine until two sheets are open, then `aria-controls`, `aria-labelledby` and
  `<label for>` point at whichever came first. `regression-accessibility.spec.js` opens several sheets at once and
  fails on any duplicate id or dangling reference; use `-{{actor.id}}` / `-{{item.id}}` for new ids.
- **A delegated listener's `ev.currentTarget` is the element it is attached to, not the one that was clicked or changed.**
  `XPDialog._onRender` (`module/apps/xp-dialog.mjs`) handled `change` on the dialog root and passed the raw event to
  `_selectSkillUpgrade` and friends, which read `event.currentTarget` as the `<select>`. They got the root instead, so
  no upgrade was ever recorded and Total XP stayed 0 (#472). The click handlers beside it already passed
  `{ currentTarget: el }`. When delegating, give the handler the matched element (a shim, or read `ev.target`), and test
  through the real `<select>`/button, since calling the handler directly with a fake event hides this.
  The same test caught a second bug: choosing the blank option deleted `pendingUpgrades.skills['']` (the select's empty value) instead of the skill, so a cleared upgrade still cost XP. Key by `data-skill-id`, not `select.value`, when the value can be empty.
- **Drive UI sync from the full control list, not from a sparse state map.** The XP dialog's
  `_updatePendingUpgrades` (`module/apps/xp-dialog.mjs`) looped over `pendingUpgrades.stats`, but `_decreaseStat`
  deletes a stat's key at 0, so the loop never reached it again and its "+1" badge and enabled -1 button stayed
  stale (#473). The "hide it" branch was dead code. When state is stored sparsely and entries get deleted, iterate
  the rendered rows (or a fixed key list) and default the missing value, and put the per-row decision in a pure
  helper (`xp-stat-display-pure.mjs`) a unit test can pin. Test the "undo back to empty" path, not only "add".
- **Inside `{{#each}}` a partial's plain variable is looked up on the row, not the sheet.** `{{#unless hideEquipToggle}}`
  in `combat-loadout.hbs` read `item.hideEquipToggle` (undefined), so the loadout still rendered its equip toggle; the
  render-the-real-sheet e2e test found it, the template string test passed. Use `@root.<name>` for sheet-level flags
  used inside a loop.
