# Developer guide: data-models

Actor/item data models, Active Effects stats, derived data, migrations. Index: [DEVELOPER.md](DEVELOPER.md).

## Data Models

All schema definitions live in `module/data/actor.mjs` and `module/data/item.mjs`.

### Actor types

| Type        | Data class         | Notes                                                     |
| ----------- | ------------------ | --------------------------------------------------------- |
| `character` | `SlaCharacterData` | Operative; has biography, appearance, stats, xpLedger     |
| `npc`       | `SlaNPCData`       | Threat; similar to character but with NPC-specific fields |
| `vehicle`   | `SlaVehicleData`   | Vehicle actor; HP, armor, move, mounted weapons           |

### Item types

| Type          | Data class          | Key fields                                                                                                                                         |
| ------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `weapon`      | `SlaWeaponData`     | damage, firingModes, attackType, skill, powersuitAttack, maxAmmo, ammo, loadedCapacity                                                             |
| `armor`       | `SlaArmorData`      | pv, resistance, powered, powersuit, dexCap, initBonus, mods, isShield, pvMelee, pvRanged                                                           |
| `explosive`   | `SlaExplosiveData`  | damage, blastRadiusInner, blastRadiusOuter, skill                                                                                                  |
| `magazine`    | `SlaMagazineData`   | ammoType, ammoCapacity (override, 0 = weapon's maxAmmo), linkedWeapon                                                                              |
| `skill`       | `SlaSkillData`      | rank, stat                                                                                                                                         |
| `trait`       | `SlaTraitData`      | rank, type (`advantage`/`disadvantage`), points (gain/cost per rank), xpCost                                                                       |
| `ebbFormula`  | `SlaEbbFormulaData` | cost, formulaRating, ebbEffect, ebbTarget, removeWounds, ebbHealWoundMode                                                                          |
| `discipline`  | `SlaDisciplineData` | rank, cost                                                                                                                                         |
| `drug`        | `SlaDrugData`       | active, addiction, quantity, `healHp`/`healWounds` (instant heal on use, via `applyEbbOutcomeToActor`); no built-in stat mods — use Active Effects |
| `toxicant`    | `SlaToxicantData`   | infectionRating, vector, progression, treatment, treatmentRating                                                                                   |
| `species`     | `SlaSpeciesData`    | hp, luck, flux, move, stats (min/max per stat), skills                                                                                             |
| `package`     | `SlaPackageData`    | requirements (stat min values), skills                                                                                                             |
| `item` (gear) | `SlaItemData`       | weight, price, quantity, carryState, equipped                                                                                                      |

### Item carry states, hands and dual wielding

Source: `module/documents/derived/carry-state.mjs` (pure), `SlaItem#setCarryState` / `_preCreate` / `_preUpdate`
(`module/documents/item.mjs`), `module/data/item.mjs`, `module/sheets/actor/weapon-rolls.mjs`

Every `item`, `weapon`, `armor`, `explosive` and `drug` item has `system.carryState`: `owned` (not on the
character: no encumbrance, never in the Combat loadout), `carried` (on them, not in use: encumbrance) or `equipped`
(in use: encumbrance, listed in the Combat loadout). **`carryState` is the source of truth; `system.equipped` is kept
equal to `carryState === 'equipped'`** so effect triggers, damage maths, the hotbar and the public API keep working.
`SlaItem#_preUpdate` reconciles every writer (an update naming `carryState` wins over one naming `equipped`; clearing
`equipped` on an Owned item leaves it Owned), so `setEquipped(bool)`, a macro's `update({ 'system.equipped': true })`
and the sheet all agree. The schema field has no stored default: documents saved before it existed derive it in
`prepareBaseData` (`equipped: true` becomes Equipped, anything else Carried, so encumbrance totals do not change) and
the real value is written the first time the item is created or updated. Do not give it an `initial` or a
`migrateData` hook: the first would reset equipped items to Carried and the second also runs on partial updates.
The effect-trigger `applyOn: 'owned'` means "while the actor has the item at all"; it is unrelated to the Owned state.

- **Inventory tab** is the only place a character changes gear. The main control (`.item-toggle`) moves Owned ->
  Carried -> Equipped -> Carried (`nextCarryState`); `.item-stash` leaves an item behind as Owned. Each state has its
  own glyph (`fa-warehouse` / `fa-suitcase` / `fa-check-circle`), row text colour (`sla-carry-row--<state>`), tooltip
  and `data-carry-state`. The loadout toggle remains only for NPCs (`hideEquipToggle`, read as `@root.` inside the
  `{{#each}}`).
- **Item rows are display data.** `prepareItems` adds the display fields the templates read (damage, clip size, labels) to the rows it returns. Rendering a sheet or the Combat HUD never writes to Item documents.
- **Combat loadout** (character sheet and Combat HUD) is built by `prepareItems(items, rollData, { loadoutOnly })`:
  equipped weapons and armor, plus thrown explosives that are Carried or Equipped (`isInCombatLoadout`). NPCs and
  vehicles keep every weapon and armor piece.
- **Encumbrance**: `computeCarriedItemWeight` returns 0 for Owned items.
- **Hands**: `system.hands` on a character (default 2, editable on the Inventory tab), `system.hands` on a weapon (1 or 2) and `system.natural` (or a built-in natural weapon name) exempt a weapon. `SlaItem#checkHandLimit` is enforced in
  `_preUpdate` (the equip is refused with a warning) and `_preCreate` (the weapon is created Carried) for character
  actors only, while the `enforceHandLimit` world setting is on.
- **Dual wielding** (`weapon-rolls.mjs`): the attack dialog's `dual` select is `none | same | different`.
  `dualWieldPenalty` gives -2 / -4 (0 / -2 with an item named Ambidextrous of type `trait`) applied to **all dice**
  (`mods.allDice`); with `enableAutomaticDualWielding` on it also refuses non-Pistol weapons, suppressive fire and
  aiming (`validateDualWield`) before any ammo is spent, preselects `same` when a second equipped Pistol weapon exists
  (`canDualWield`) and applies Ambidextrous. Off, it is the plain manual dropdown. Each of the two weapons is rolled as
  its own attack; the system does not yet roll both shots from one click.

### Active Effects and stats

Core stats (`str`, `dex`, `know`, `conc`, `cha`, `cool`) each have a `value` (sheet base) and a `bonus` field. Active Effects should target `system.stats.<key>.bonus` to apply temporary modifiers without overwriting the base. `system.rollModifier.bonus` is the same pattern applied to a single standing modifier for _every_ roll type (skill, stat check, weapon, explosive, Ebb), summed into `system.rollModifier.total` the same way — unlike the core stats it has no player-editable `value`, so Active Effects are the only way to set it.

Both fields support all 6 of Foundry v14's native Active Effect change types — Add, Subtract, Multiply, Downgrade, Upgrade, Override (Custom is a documented no-op: this system registers no custom handler, matching Foundry's own default). This is a real, unmodified Foundry Active Effect Config dropdown — the system does not customize it — so a GM can pick any of the 6. `module/documents/derived/active-effects.mjs`'s `computeActiveEffectFieldValue` pools every enabled effect's matching change rows across all effects, sorts them by ascending `priority` (Foundry's own per-type default when a row has none explicitly set), and applies each in turn against the field's stored base value — mirroring Foundry's own `Actor#applyActiveEffects` sequential-apply semantics rather than a simple sum. Note: Multiply against a base of `0` (the common starting value for both fields) always yields `0`, same as real Foundry apply would produce — this is expected, not a bug.

**Supported keys.** Foundry applies any `system.*` key natively, but the system recomputes derived fields in `prepareDerivedData`, so only these keys are re-resolved from `this.effects` and actually take effect:

| Key                                                                     | Result                                        | Resolved in                          |
| ----------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------ |
| `system.stats.<str\|dex\|know\|conc\|cha\|cool>.bonus` (`.value` alias) | Stat total                                    | `computeActiveEffectStatBonus`       |
| `system.rollModifier.bonus`                                             | `system.rollModifier.total` (every roll type) | `SlaActor.prepareDerivedData`        |
| `system.hp.bonus`                                                       | Flat addition to HP Max                       | `SlaActor.prepareDerivedData`        |
| `system.move.closing` / `system.move.rushing` (characters only)         | Movement values                               | `SlaActor.prepareDerivedData` (#373) |

Other keys are not honoured. Item effects reach the actor by being **copied** on explicit triggers (`SlaItem#syncEffects(actor, event)`: equip of Gear/Weapon/Armor, drug activation, trait grant, Ebb apply button, failed infection test). Copied effects are removed on unequip, drug deactivation, and when a trait, Gear, Weapon or Armor item is deleted from the actor (the `delete` event removes only `equipped`/`owned` copies; drug and manual ones are excluded because a consumed last dose's effect must outlive the item); Foundry's native `effect.transfer` flag is deliberately inert. The item sheet's Effects tab lists each effect with a one-line summary of its change rows (`summarizeActiveEffectChange` in `active-effects.mjs`) and a Disabled badge; it does not show `origin`, since on the item's own sheet that is always the item itself. `module/documents/derived/effect-triggers.mjs` holds the pure type → event → apply/remove table (stages 1–4 of [EFFECT_TRIGGERS_DESIGN.md](../EFFECT_TRIGGERS_DESIGN.md)); `SlaItem#syncEffects` is the only code that copies or removes item effects, queued per item (`helpers/keyed-queue.mjs`). It is called from `rollInfectionTest`, the Ebb apply button, the drug-dose handler, and the actor's descendant hooks: `_onCreateDescendantDocuments` (`grant`, plus `equip`/`activate` for an item created in that state), `_onUpdateDescendantDocuments` (any change to `system.equipped` / `system.active`, from any writer), and `_onDeleteDescendantDocuments`. `setEquipped` and `toggleActive` just write the field and `await item.effectsSettled()`. `derived-effect-triggers.test.mjs` pins the per-type behaviour. An effect can override its item type's default trigger with `flags['sla-industries'].applyOn` (`equipped` | `owned` | `active` | `manual`; absent means the type default, so no migration). The item sheet's Effects tab edits it through a per-row dropdown that offers only the triggers that exist for that type (`APPLY_ON_CHOICES`, `buildApplyOnSelect`) and is hidden for types with a single trigger. Copies already on an actor keep the flag they were copied with. **Durations:** `parseItemDuration` / `buildCopiedEffectDuration` (`derived/effect-duration.mjs`) turn an item's `system.duration` text into a real v14 duration on each copy: game time (`2 hours` becomes `{ value: 7200, units: 'seconds' }`), combat time (`3 rounds`, `2 turns`), or the `combatEnd` expiry (`Scene`, `Encounter`, `End of combat`); anything else, including dice like `1d6 hours`, gets no time limit. The item text wins over an effect's own Duration-tab length; with no item text the effect keeps its own. A copy never carries the source's `start` or `expired`, so Foundry stamps its start at the current world time or combat round. The derived stat math skips any effect that is disabled or suppressed (`isEffectActive` in `active-effects.mjs`; core marks a timed effect suppressed once it expires). **Clock window and dates:** the game-clock window (`module/apps/game-clock.mjs`) is laid out like the other dialogs (`.sla-panel.sla-dialog-panel` sections) and includes a Set date form backed by `game.sla.setDate`. The world calendar (Foundry's simplified Gregorian) is inconsistent with itself around leap years: `timeToComponents` (what is displayed) has 29 February in years 7, 11, ... 2203 while `isLeapYear` and `componentsToTime` assume 8, 12, ... 2204, so converting a date and reading it back can land a day off. `worldTimeFromFields` (`helpers/game-clock-pure.mjs`) therefore takes month lengths from the displayed rule (`displayedLeapYear`) and searches for the day start the calendar actually displays as the requested date; `regression-game-clock.spec.js` proves it against the real calendar. Foundry's components are zero-based (`month`, `dayOfMonth`, and `day` as day-of-year); the API and form use 1-based month and day. **Clock prompt:** a forward move of at least `END_COMBAT_PROMPT_SECONDS` (1 hour) made from the clock window while a combat is started opens a DialogV2 confirm (`offerToEndCombat` in `module/apps/game-clock.mjs`, rule in `shouldOfferEndCombat`); End combat deletes the started combats. The macro API never prompts. **Clock:** world time only moves when something calls `game.time.advance`. The system provides `game.sla.advanceTime` and a GM clock window (`module/apps/game-clock.mjs`, opened from a scene-controls button or `game.sla.openGameClock`), and the `secondsPerRound` world setting is mirrored into `CONFIG.time.roundTime` (`applyRoundTime` in `sla-industries.mjs`) so combat rounds advance the clock and rounds convert to time outside combat. With a round length of 0, a rounds-based effect outside combat ends the next time the clock moves (core's registry counts an infinite remaining time as reached). **Expiry:** Foundry records `duration.expired` only when it processes an event (a clock change, a combat turn), never when an effect is created or edited, and its schema defaults `duration.expiry` to `turnStart` for any effect created with a numeric duration, so in combat a clock jump leaves a clock-based effect active until its owner's next turn. The system therefore runs its own pass, `expireOverdueEffects` (`documents/actor/effect-expiry.mjs`, active GM only, on `updateWorldTime`, `ready`, and `createActiveEffect`/`updateActiveEffect` when timing changed): a clock-based effect that is overdue and not gated by a real event (the turn and round events — `turnStart`, `turnEnd`, `roundStart`, `roundEnd` — count as none for a clock-based duration, `effectiveExpiry` in `effect-duration.mjs`) is recorded as expired; one whose clock was moved back is recorded as live again; and an expired copy whose source item is gone (a used-up drug) is deleted. The pass runs one at a time per actor (`createKeyedQueue`), re-checks that each effect id still exists before every write, records an orphaned copy as expired first and waits `CORE_REFRESH_SETTLE_MS` before deleting it, because core writes expiry for the same clock change itself and a delete that lands first makes the server reject those writes ("id … does not exist in the EmbeddedCollection"). Copies also normalise those turn/round events away and carry `flags['sla-industries'].sourceName` so the Effects tab can still name them. Rounds/turns durations and `combatStart`/`combatEnd` (and any expiry on a rounds/turns duration) stay core's. `isEffectActive` also treats an overdue effect as inactive before the expiry is recorded, and the actor Effects tab shows expired rows dimmed with an Expired badge and an hourglass instead of the on-toggle. **Drug switch-off:** `switchOffDrugWhenExpired` (`documents/actor/effect-expiry.mjs`, on `updateActiveEffect`, active GM only) sets a drug inactive once all of its copied effects have expired, and the actor's update hook then removes them. **Update side effects and permissions:** `SlaActor#_onUpdate` runs on every connected client, so everything after `super._onUpdate` (HP clamp, condition sync, wound effects, thresholds) is gated on `game.user.id === userId` and runs only for the user who made the update. The automatic head wound (`applyHeadshotSideEffect` in `sheets/actor/sheet-helpers.mjs`) writes directly when the attacker `canUserModify` the target; otherwise it emits `{ action: 'applyHeadWound', actorUuid }` on the `system.sla-industries` socket (enabled by `"socket": true` in `system.json`) and only the active GM's client applies it. Tactical wound flags (MOS wound choices, `system.wounds.*` set to `true`) follow the same rule: `decideWoundWrite` (`module/helpers/chat/wound-relay.mjs`) writes directly when the rolling user `canUserModify` the target, relays through `relayWoundUpdates` on the `system.sla-industries` socket (`applyWoundUpdates`, sanitised to `true` wound flags only) when they cannot, and is blocked with a notice when no GM is online (#524).

Skill/stat/Ebb rolls fold `rollModifier.total` straight into their modifier math via `computeSkillRollModifier`/`calculateEbbModifier` (`roll-math.mjs`), and call out its contribution as an explicit `Roll Modifier (±N)` chat-card note when nonzero. Each of the three opens a small pre-roll dialog with a one-off **Situational Modifier (+/-)** field (`renderSkillRollDialog`, `renderStatRollDialog`, `renderEbbCastDialog`; the skill/stat pair share `situational-roll-dialog.mjs` and `templates/dialogs/roll-modifier-dialog.hbs`). The value is parsed by `parseSituationalModifier`, added on top of everything else (`situationalModifier` param of `computeSkillRollModifier` / `buildSkillRollModifierBreakdown`), noted on the card as `Situational Modifier (±N)` via `buildRollModifierNote`, and baked into the roll's `baseModifier` flag so Luck re-rolls reuse the same total. Every sheet click and hotbar macro (`rollOwnedItem` → `triggerItemRoll`) goes through the dialog; `executeSkillRollFromItem(sheet, item, { situationalModifier, messageMode })` and `executeStatRoll(sheet, key, { situationalModifier, messageMode })` stay the immediate, dialog-free entry points for code that already knows the values (the dialog also carries a **Roll Visibility** select that supplies `messageMode`, see Roll visibility below); the weapon/explosive attack dialog (`attack-dialog.hbs`) instead prefills its "Generic Modifier" field from it, since that field otherwise defaults to `0` and is read fresh from the DOM per roll with no link to actor data.

---

## Trait points (#501)

`trait.system.points` is the Gain (Disadvantage) or Cost (Advantage) per rank; a trait's total is `points x rank`. `SlaActor.prepareDerivedData` sets `system.traitBalance = { gained, spent, balance, balanced }` via `computeTraitBalance` (`module/documents/derived/trait-points.mjs`): balance = Disadvantage totals - Advantage totals, target 0. The Traits tab shows it and highlights when not 0 (display and warning only, no enforcement). `xpCost` remains in the schema (legacy; the migration reads it) but is no longer shown on the trait item or the Traits tab. `SlaTraitData.migrateData` normalises legacy free-text `type`; DATA_MODEL_VERSION 7 persists that and seeds `points` from `|xpCost|`.

---

## Derived Data (`SlaActor.prepareDerivedData`)

`module/documents/actor.mjs` handles all derived calculations, including:

- Core stat totals (base `_source` value + stored bonus + live Active Effect rows (all six change types)).
- HP max from species base + STR total.
- Critical condition (HP < half max HP).
- Wound-based condition cascades (bleeding, stunned, immobile, dead).
- Powersuit STR/DEX/movement overrides when armor with `system.powered = true` is equipped.

---

## Migration System

Source: `module/migration.mjs`

`DATA_MODEL_VERSION` (in `module/migration.mjs`) is the target version. On the `ready` hook, the system compares it to the `schemaVersion` world setting (`game.settings` `sla-industries`). If the world is older, `migrateWorld()` runs.

### Migration steps (in order)

1. `migrateTo200` — normalize missing HTML fields to `""` on actors/items (required for ProseMirror / ApplicationV2 sheets).
2. `migrateTo210` — strip legacy drug `system.mods` and `system.damageReduction` keys.
3. **Per-document loop:**
    - World items: weapon attackType/firingModes, armor powered fields, species stats, ebbFormula schema changes.
    - Actor embedded items: same per type.
    - Actor data: armor resist schema, xpLedger init, NPC wound/condition fields, vehicle fields, luck/flux max init.
4. External script: `migrateNaturalWeapons` (deduplicates Punch/Kick embedded items).
5. Stores `schemaVersion` so the migration does not run again. If any step failed, the version is left behind, so the next load runs the migration again.

Each document in the per-document loop is migrated on its own. A failure is recorded and the rest still update. The GM gets a partial-failure notice naming the failed documents.

### Adding a new migration step

1. Increment `CURRENT_MIGRATION_VERSION` (semver).
2. Write a named async function `migrateTo<Version>()` with clear console logging.
3. Add a call to it inside `migrateWorld()`, before the per-document loop if it is structural, or inside the loop if it targets individual documents.
4. Update the JSDoc comment block at the top of `migration.mjs`.

## Money ledger

`SlaCharacterData.moneyLedger` is an array of `{id, timestamp, type, currency, amount, category, description, sourceUuid, balanceAfter, reversedBy}`. `amount` is signed in the line's `currency` (`credits`|`unis`); types are earning, purchase, debt-payment, adjustment, reversal, convert. `finance.credits/unis` are only written through `module/apps/money-ledger.mjs`; `finance.debt` is the **percentage of credit income deducted** (0 to 30%), derived from the Debt trait's rank in `SlaActor#prepareDerivedData`, not an amount owed and never written by the ledger. Pure rules live in `module/helpers/money-ledger-pure.mjs`; a `preUpdateActor` guard ledgers any other write. Priced item types carry `priceCurrency`; `blueprintNews` has `reward`, `payoutCurrency`, `completed` (free-text `creditsReward` is kept). NPCs have `finance.credits/unis` for Item Piles merchants. World settings: `moneyDebtAutoPay`, `moneyDebtPercentPerRank`. Item Piles config: `module/integrations/item-piles-pure.mjs`. UI: `module/apps/ledger-dialog.mjs` (one window per character, GM and player views), opened from the header finance box or the GM scene control.

## SCL (Security Clearance Level)

`character.bio.scl` is a canonical string (`10`, `10.2`, `9A.4`; default `10`). NPCs have no SCL. Rules live in `module/helpers/scl-pure.mjs` (`SCL_RUNGS`, `parseScl`, `advanceScl`, `isValidScl`): tenths 0–9 carry into the next rung (`10 → 10A → 9 → 9A → 9B → 8 …`); BPN advancement clamps at `2F.9`, rung `1` is GM-override only. `blueprintNews.sclAward` is the integer tenths applied by `completeBpn` (noted in the ledger entry description). A stored SCL that is set but invalid (`isStoredSclInvalid`) is never overwritten: `completeBpn` skips the SCL change, warns and records it on the ledger line; the migration (`getInvalidCharacterScl`) leaves it and warns once; the sheet shows a warning icon. `module/apps/scl.mjs` holds the `preUpdateActor` guard (only the GM, or owners when world setting `sclManual` is on, may change SCL; invalid values rejected) and the click-to-edit prompt.
