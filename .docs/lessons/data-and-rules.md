# Lessons: data-and-rules

Data model/schema, documents and hooks, derived data, chat, settings, i18n, rules implementation.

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
- **Stored chat messages keep their old markup.** `message.content` is baked HTML, so restyling a template only
  changes new cards; old messages still carry inline styles and the old class names. Keep old class names harmless
  when removing a rule, and don't assume a visual change reaches the existing chat log.
- **Settings text hard-coded at registration cannot be translated, and the setting's doc drifts silently.** The
  twelve visible world settings were registered with English `name`/`hint` literals (Foundry localizes a key, so the
  literals were the only thing stopping translation), every toggle started with "Enable" and repeated "When enabled /
  When disabled", and `.docs/WORLD_SETTINGS.md` had no entry at all for `packagesCompendiumId`. Put settings in a data
  table, register from it, and test the table against the language file and the doc so a new setting cannot ship
  half-described. Display names may change; keys may not (worlds store values under the key).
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
- **Chat text is stored, so it is both a translation problem and an injection surface.** Message content is baked at
  creation (in the roller's language, never re-rendered), and the chat templates print notes and flavor with `{{{ }}}`,
  so any actor, item or target name interpolated into those strings is raw HTML in everyone's chat log. A name like
  `<img src=x onerror=...>` was enough. Escape names at the moment they enter the string (`esc()`), and keep the helper
  `t()` tolerant of a missing `game` so the many pure functions that build this text stay unit-testable; tests that
  assert wording load the real English file instead of hard-coding it.
- **State that only lives in one client's memory cannot be shown to anyone else.** The once-per-turn movement lock was a
  `Map` in each browser, which is enough to block a move but made a "has moved" marker in the combat tracker impossible
  for other players. If other clients must see a state, store it on a document (a flag), let the user who changed it write
  it, let the active GM clear it, and keep the local copy only as the fast path. Also check that status icons are unique:
  Dead and Critical shared the skull, so colour and icon could not tell them apart.
- **Foundry strips the `hidden` attribute from stored chat message HTML, so a card that "starts
  hidden" via `hidden` renders open.** Issue #444: the success-die breakdown in
  `generateDiceTooltip` (`module/helpers/dice.mjs`) was `<div class="dice-tooltip" hidden>`; the
  template and an e2e test that injected the template into a detached `<div>` both looked right,
  but a posted `ChatMessage` came back as `<div class="dice-tooltip">` and displayed open. Use a
  class (`is-collapsed`) for initial UI state in chat content, and test through a real
  `ChatMessage.create` rendered in `#chat`, not a detached fragment. The first attempt at this
  issue wrongly collapsed whole cards because the request was read too broadly — when a report
  says "collapsed", find the specific element that is visibly open before designing anything.
- **A `continue` in a commit loop silently drops side effects the cost loop still charges.** `XpDialog._commitChanges` skipped `isNew` skills/disciplines (`continue`) while `_calculateCosts` still billed 2 XP each, so players paid with no ledger entry and no item. When cost and commit are separate loops, handle every branch the cost loop counts, and pin the pairing (cost, ledger row, document change) in a test.
- **`TypeDataModel.migrateData` also runs on partial update data, so a "derive X from Y when X is missing" migration
  corrupts updates.** Adding `carryState` (#485) with a `migrateData` that set it from `equipped` made
  `item.update({ 'system.equipped': false })` on an Owned item turn into `carryState: 'carried'`, because the update
  looked like a legacy document. The e2e spec `regression-carry-state.spec.js` caught it; the unit tests (which called the
  pure migration directly) did not. Give the field no stored default and derive the legacy value in `prepareBaseData`,
  then write the real value on the next create/update. Also: an `initial` on the new field would have silently reset
  every previously equipped item to Carried.
- **Do not widen one flag when the rule needs three states.** `equipped` could not say "owned but not carried" (zero
  encumbrance), so rather than overloading it the state became `carryState` with `equipped` kept as a synced, derived
  mirror written only in `SlaItem#_preUpdate`/`_preCreate` (design principles 3 and 5). Every other reader of `equipped`
  (effects, armor, hotbar, gates) kept working without edits.
- **A "single writer" for money must also catch the writers you do not own.** The money ledger (#497) owns
  `finance.credits/unis`, but Item Piles, macros and GM edits write them with a plain `actor.update`. A
  `preUpdateActor` guard appends a ledger line (drop = purchase, rise = adjustment, never an earning, so it cannot
  trigger debt repayment) to the same update, and the ledger's own writes pass the `slaLedger` update option to skip it.
  Any code that writes credits and a ledger together (the XP dialog) must pass that option too, or the line is doubled.
