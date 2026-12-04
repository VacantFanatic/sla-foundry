# Developer guide: data-models

Actor/item data models, Active Effects stats, derived data, migrations. Index: [DEVELOPER.md](../DEVELOPER.md).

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
| `trait`       | `SlaTraitData`      | rank, type                                                                                                                                         |
| `ebbFormula`  | `SlaEbbFormulaData` | cost, formulaRating, ebbEffect, ebbTarget, removeWounds, ebbHealWoundMode                                                                          |
| `discipline`  | `SlaDisciplineData` | rank, cost                                                                                                                                         |
| `drug`        | `SlaDrugData`       | active, addiction, quantity, `healHp`/`healWounds` (instant heal on use, via `applyEbbOutcomeToActor`); no built-in stat mods — use Active Effects |
| `toxicant`    | `SlaToxicantData`   | infectionRating, vector, progression, treatment, treatmentRating                                                                                   |
| `species`     | `SlaSpeciesData`    | hp, luck, flux, move, stats (min/max per stat), skills                                                                                             |
| `package`     | `SlaPackageData`    | requirements (stat min values), skills                                                                                                             |
| `item` (gear) | `SlaItemData`       | weight, price, quantity, equipped                                                                                                                  |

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

Other keys are not honoured. Item effects reach the actor by being **copied** on explicit triggers (`SlaItem#syncEffects(actor, event)`: equip of Gear/Weapon/Armor, drug activation, trait grant, Ebb apply button, failed infection test). Copied effects are removed on unequip, drug deactivation, and when a trait, Gear, Weapon or Armor item is deleted from the actor (the `delete` event removes only `equipped`/`owned` copies; drug and manual ones are excluded because a consumed last dose's effect must outlive the item); Foundry's native `effect.transfer` flag is deliberately inert. The item sheet's Effects tab lists each effect with a one-line summary of its change rows (`summarizeActiveEffectChange` in `active-effects.mjs`) and a Disabled badge; it does not show `origin`, since on the item's own sheet that is always the item itself. `module/documents/derived/effect-triggers.mjs` holds the pure type → event → apply/remove table (stages 1–4 of [EFFECT_TRIGGERS_DESIGN.md](../EFFECT_TRIGGERS_DESIGN.md)); `SlaItem#syncEffects` is the only code that copies or removes item effects, queued per item (`helpers/keyed-queue.mjs`). It is called from `rollInfectionTest`, the Ebb apply button, the drug-dose handler, and the actor's descendant hooks: `_onCreateDescendantDocuments` (`grant`, plus `equip`/`activate` for an item created in that state), `_onUpdateDescendantDocuments` (any change to `system.equipped` / `system.active`, from any writer), and `_onDeleteDescendantDocuments`. `setEquipped` and `toggleActive` just write the field and `await item.effectsSettled()`. `derived-effect-triggers.test.mjs` pins the per-type behaviour. An effect can override its item type's default trigger with `flags['sla-industries'].applyOn` (`equipped` | `owned` | `active` | `manual`; absent means the type default, so no migration). The item sheet's Effects tab edits it through a per-row dropdown that offers only the triggers that exist for that type (`APPLY_ON_CHOICES`, `buildApplyOnSelect`) and is hidden for types with a single trigger. Copies already on an actor keep the flag they were copied with. **Durations:** `parseItemDuration` / `buildCopiedEffectDuration` (`derived/effect-duration.mjs`) turn an item's `system.duration` text into a real v14 duration on each copy: game time (`2 hours` becomes `{ value: 7200, units: 'seconds' }`), combat time (`3 rounds`, `2 turns`), or the `combatEnd` expiry (`Scene`, `Encounter`, `End of combat`); anything else, including dice like `1d6 hours`, gets no time limit. The item text wins over an effect's own Duration-tab length; with no item text the effect keeps its own. A copy never carries the source's `start` or `expired`, so Foundry stamps its start at the current world time or combat round. The derived stat math skips any effect that is disabled or suppressed (`isEffectActive` in `active-effects.mjs`; core marks a timed effect suppressed once it expires). **Clock window and dates:** the game-clock window (`module/apps/game-clock.mjs`) is laid out like the other dialogs (`.sla-panel.sla-dialog-panel` sections) and includes a Set date form backed by `game.sla.setDate`. The world calendar (Foundry's simplified Gregorian) is inconsistent with itself around leap years: `timeToComponents` (what is displayed) has 29 February in years 7, 11, ... 2203 while `isLeapYear` and `componentsToTime` assume 8, 12, ... 2204, so converting a date and reading it back can land a day off. `worldTimeFromFields` (`helpers/game-clock-pure.mjs`) therefore takes month lengths from the displayed rule (`displayedLeapYear`) and searches for the day start the calendar actually displays as the requested date; `regression-game-clock.spec.js` proves it against the real calendar. Foundry's components are zero-based (`month`, `dayOfMonth`, and `day` as day-of-year); the API and form use 1-based month and day. **Clock prompt:** a forward move of at least `END_COMBAT_PROMPT_SECONDS` (1 hour) made from the clock window while a combat is started opens a DialogV2 confirm (`offerToEndCombat` in `module/apps/game-clock.mjs`, rule in `shouldOfferEndCombat`); End combat deletes the started combats. The macro API never prompts. **Clock:** world time only moves when something calls `game.time.advance`. The system provides `game.sla.advanceTime` and a GM clock window (`module/apps/game-clock.mjs`, opened from a scene-controls button or `game.sla.openGameClock`), and the `secondsPerRound` world setting is mirrored into `CONFIG.time.roundTime` (`applyRoundTime` in `sla-industries.mjs`) so combat rounds advance the clock and rounds convert to time outside combat. With a round length of 0, a rounds-based effect outside combat ends the next time the clock moves (core's registry counts an infinite remaining time as reached). **Expiry:** Foundry records `duration.expired` only when it processes an event (a clock change, a combat turn), never when an effect is created or edited, and its schema defaults `duration.expiry` to `turnStart` for any effect created with a numeric duration, so in combat a clock jump leaves a clock-based effect active until its owner's next turn. The system therefore runs its own pass, `expireOverdueEffects` (`documents/actor/effect-expiry.mjs`, active GM only, on `updateWorldTime`, `ready`, and `createActiveEffect`/`updateActiveEffect` when timing changed): a clock-based effect that is overdue and not gated by a real event (the turn and round events — `turnStart`, `turnEnd`, `roundStart`, `roundEnd` — count as none for a clock-based duration, `effectiveExpiry` in `effect-duration.mjs`) is recorded as expired; one whose clock was moved back is recorded as live again; and an expired copy whose source item is gone (a used-up drug) is deleted. The pass runs one at a time per actor (`createKeyedQueue`), re-checks that each effect id still exists before every write, records an orphaned copy as expired first and waits `CORE_REFRESH_SETTLE_MS` before deleting it, because core writes expiry for the same clock change itself and a delete that lands first makes the server reject those writes ("id … does not exist in the EmbeddedCollection"). Copies also normalise those turn/round events away and carry `flags['sla-industries'].sourceName` so the Effects tab can still name them. Rounds/turns durations and `combatStart`/`combatEnd` (and any expiry on a rounds/turns duration) stay core's. `isEffectActive` also treats an overdue effect as inactive before the expiry is recorded, and the actor Effects tab shows expired rows dimmed with an Expired badge and an hourglass instead of the on-toggle. **Drug switch-off:** `switchOffDrugWhenExpired` (`documents/actor/effect-expiry.mjs`, on `updateActiveEffect`, active GM only) sets a drug inactive once all of its copied effects have expired, and the actor's update hook then removes them. **Update side effects and permissions:** `SlaActor#_onUpdate` runs on every connected client, so everything after `super._onUpdate` (HP clamp, condition sync, wound effects, thresholds) is gated on `game.user.id === userId` and runs only for the user who made the update. The automatic head wound (`applyHeadshotSideEffect` in `sheets/actor/sheet-helpers.mjs`) writes directly when the attacker `canUserModify` the target; otherwise it emits `{ action: 'applyHeadWound', actorUuid }` on the `system.sla-industries` socket (enabled by `"socket": true` in `system.json`) and only the active GM's client applies it.

Skill/stat/Ebb rolls fold `rollModifier.total` straight into their modifier math via `computeSkillRollModifier`/`calculateEbbModifier` (`roll-math.mjs`), and call out its contribution as an explicit `Roll Modifier (±N)` chat-card note when nonzero. Each of the three opens a small pre-roll dialog with a one-off **Situational Modifier (+/-)** field (`renderSkillRollDialog`, `renderStatRollDialog`, `renderEbbCastDialog`; the skill/stat pair share `situational-roll-dialog.mjs` and `templates/dialogs/roll-modifier-dialog.hbs`). The value is parsed by `parseSituationalModifier`, added on top of everything else (`situationalModifier` param of `computeSkillRollModifier` / `buildSkillRollModifierBreakdown`), noted on the card as `Situational Modifier (±N)` via `buildRollModifierNote`, and baked into the roll's `baseModifier` flag so Luck re-rolls reuse the same total. Every sheet click and hotbar macro (`rollOwnedItem` → `triggerItemRoll`) goes through the dialog; `executeSkillRollFromItem(sheet, item, { situationalModifier, messageMode })` and `executeStatRoll(sheet, key, { situationalModifier, messageMode })` stay the immediate, dialog-free entry points for code that already knows the values (the dialog also carries a **Roll Visibility** select that supplies `messageMode`, see Roll visibility below); the weapon/explosive attack dialog (`attack-dialog.hbs`) instead prefills its "Generic Modifier" field from it, since that field otherwise defaults to `0` and is read fresh from the DOM per roll with no link to actor data.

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

`CURRENT_MIGRATION_VERSION` is the target version. On the `ready` hook, the system compares it to the `systemMigrationVersion` world setting. If the world is older, `migrateWorld()` runs.

### Migration steps (in order)

1. `migrateTo200` — normalize missing HTML fields to `""` on actors/items (required for ProseMirror / ApplicationV2 sheets).
2. `migrateTo210` — strip legacy drug `system.mods` and `system.damageReduction` keys.
3. **Per-document loop:**
    - World items: weapon attackType/firingModes, armor powered fields, species stats, ebbFormula schema changes.
    - Actor embedded items: same per type.
    - Actor data: armor resist schema, xpLedger init, NPC wound/condition fields, vehicle fields, luck/flux max init.
4. External script: `migrateNaturalWeapons` (deduplicates Punch/Kick embedded items).
5. Updates `systemMigrationVersion` setting so the migration does not run again.

### Adding a new migration step

1. Increment `CURRENT_MIGRATION_VERSION` (semver).
2. Write a named async function `migrateTo<Version>()` with clear console logging.
3. Add a call to it inside `migrateWorld()`, before the per-document loop if it is structural, or inside the loop if it targets individual documents.
4. Update the JSDoc comment block at the top of `migration.mjs`.
