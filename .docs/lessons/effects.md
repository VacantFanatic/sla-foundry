# Lessons: effects

Active Effects: copy-to-actor, durations, world time, suppression, cleanup paths.

## Reimplementing core's apply logic

- **A hand-rolled summation must cover core's full vocabulary and eligibility test.** #359: the actor summed only Add
  rows (`sumActiveEffectAddsForStat`), so Foundry v14's stock Subtract type contributed `0`, with no error. It is now
  `computeActiveEffectFieldValue`, a priority-ordered apply mirroring `Actor#applyActiveEffects` for all six types
  (Custom stays a no-op, as in core). The same function must also honour `ActiveEffect#isSuppressed`, not just `disabled`:
  an expired timed effect still counted its +2 STR (`isEffectActive` now mirrors core's `active`). A stock dropdown
  option your code ignores is a bug waiting to be filed.
- **`CONST.ACTIVE_EFFECT_CHANGE_TYPES` is `{ custom: 0, multiply: 10, add: 20, subtract: 20, ... }`: lowercase keys mapping
  to default _priorities_.** There is no `.ADD`/`.SUBTRACT` (that is the deprecated `ACTIVE_EFFECT_MODES` shape); the
  `change.type` strings are literals (`'add'`, `'subtract'`). Two earlier fixes and three e2e specs assumed otherwise and
  "worked" because hand-built fixtures hit a `?? 'add'` fallback (confirmed live on v14.367). When a CONST's shape
  matters, read it from a running instance (`page.evaluate(() => CONST.X)`); the shipped source and analogy are not enough.
- **Merging an unknown key into a DataModel is silently discarded.** `mergeObject(data.duration, { seconds })` never
  reached v14's `ActiveEffectDuration` (`value`/`units`/`expiry`/`expired`), so a drug's "2 hours" was lost. After any
  Foundry compatibility bump, compare persisted data with `effect.schema.fields.duration.fields` and assert on the stored
  result (`toObject()`), not on the call.

## Copying item effects onto the actor

- **`effect.transfer` is inert here; every item type with an Effects tab needs a real trigger, or the tab is a lie.**
  #363: `SlaActor._computeCoreStatBonus` reads only the actor's own `this.effects`, and the only copy path is
  `SlaItem.applyItemEffectsToActor()`, wired for Drug, Toxicant and Ebb Formula alone, yet every type showed the tab. Fix:
  `SlaItem#setEquipped()` for the equip toggle, a Trait grant/revoke in the actor descendant hooks, and remove the tab
  from types with no wiring. When a sheet offers a generic capability, audit every type it is shown on for a consumer.
- **Hook on the Actor's `_onCreateDescendantDocuments`/`_onDeleteDescendantDocuments`, not on one UI entry point.** It
  fires for drag-drop, the Create button, compendium import and macros (Species already used it). A fix scoped to the
  drop handler would miss the rest, which is the class of gap #363 was about.
- **A field with a side-effecting setter has other writers.** `createEquippedItem` (`actor-drops.mjs`) wrote
  `system.equipped: true` directly and skipped the effect sync (#369). Grep for every place that writes the field, not
  just the helper.
- **Every way the source goes away needs a cleanup path:** unequip, delete, consume. Deleting an equipped weapon/armor/Gear
  left its effect on the actor until cleanup was widened (now the `delete` event in `derived/effect-triggers.mjs`).
  Drugs are the exception, since using the last dose deletes the item right after applying an effect that must outlive
  it, so check whether a type is deleted as part of its own success path.

## Durations, world time, calendar

- **World time is not a real-time clock.** `game.time.worldTime` only moves when something calls `game.time.advance`
  (a macro, a calendar module, or combat with nonzero `CONFIG.time.roundTime`/`turnTime`, both default 0). Real-time
  durations need a decided clock source, and an expiry e2e must advance the clock itself and restore it in `finally`.
- **Read core's whole flow, then run the case.** A rounds effect with no round length, outside combat, I expected
  never to expire (`remaining: Infinity`); `ActiveEffectRegistry#refresh` computes
  `durationReached = remaining <= 0 || !Number.isFinite(remaining)`, so it expires at the first clock tick.
- **A prepared `ActiveEffect#duration` is not the stored one.** Outside combat with a round length, core reframes rounds
  as seconds (`duration.value` reads `Infinity` where stored is `null`). Assert on `toObject()` for what was written, on
  the live object for how it behaves.
- **Creation path decides behaviour.** Foundry fills `duration.expiry = 'turnStart'` for any effect created with a numeric
  duration, and core then expires it only at the owner's next turn start in combat, so a "1 hour" drug survived +8h. The
  system treats the default as "no event" (`effectiveExpiry`), normalises it on copy and runs its own expiry pass. When
  a symptom depends on how a document was created, probe both creation paths.
- **Build date controls on what the calendar displays, and never hard-code leap years in e2e.** Before v14 build 370,
  `timeToComponents` showed 29 Feb in years 7, 11, ... 2203 while `isLeapYear` assumed 8, 12, ... 2204; build 370 fixed it
  and broke three game-clock specs that hard-coded 2203 (#428). Look leap years up from the live calendar, probe a range
  of years, and round-trip through the real UI. Month names are localization keys; `componentsToTime` takes a zero-based
  day-of-year.
- **Deleting an effect in the same tick as a clock change races core's own expiry writes.** Core marks effects expired
  with its own updates; our pass deleted the orphaned copies of a used-up drug at the same moment, so the server rejected
  core's updates (`undefined id ... does not exist in the EmbeddedCollection`, stack ending in
  `ServerDatabaseBackend._updateDocuments`, none of our code). Let core write first and delete a moment later
  (`CORE_REFRESH_SETTLE_MS`), serialize passes per owner (`createKeyedQueue`), re-check ids before each write, and capture
  the console error stack in the e2e to see which layer throws. Only the used-up-drug case reproduced it
  (`regression-effect-expiry.spec.js`).
