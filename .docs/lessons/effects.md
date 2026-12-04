# Lessons: effects

Active Effects: copy-to-actor, durations, world time, suppression, cleanup paths.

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
