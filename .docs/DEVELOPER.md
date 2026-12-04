# SLA Industries: Developer Guide

This document covers the system's architecture, public API, migration system, and patterns for contributors.

---

## Project Structure

```
sla-industries/
├── module/
│   ├── sla-industries.mjs      # Entry point: init hook, settings registration, global hooks
│   ├── config.mjs              # SLA config object (stats, skills, disciplines, ammo types, etc.)
│   ├── migration.mjs           # World data migration (versioned upgrade steps)
│   ├── apps/
│   │   ├── luck-dialog.mjs     # Luck reroll dialog (ApplicationV2)
│   │   ├── xp-dialog.mjs       # XP spend dialog (ApplicationV2)
│   │   └── sla-simple-dialog.mjs  # Reusable modal dialog (replaces legacy Dialog)
│   ├── canvas/
│   │   └── sla-ruler.mjs       # Custom TokenRuler: color-coded movement ranges
│   ├── data/
│   │   ├── actor.mjs           # TypeDataModel subclasses for character, npc, vehicle
│   │   ├── item.mjs            # TypeDataModel subclasses for all item types
│   │   ├── natural-weapons.mjs # Punch/Kick baseline definitions
│   │   ├── registry.mjs        # ACTOR_DATA_MODELS / ITEM_DATA_MODELS lookup maps
│   │   └── model-type-keys.mjs # Document type key lists (kept in sync with system.json)
│   ├── documents/
│   │   ├── derived/            # Pure derived-data calculators (encumbrance, wounds, penalties, carry-state)
│   │   ├── actor.mjs           # SlaActor — derived data, active effects, HP sync
│   │   └── item.mjs            # SlaItem
│   ├── helpers/
│   │   ├── chat.mjs            # SLAChat facade — chat card rendering and button handlers
│   │   └── chat/               # Chat split: pure.mjs, dom.mjs, damage.mjs, handlers.mjs
│   │   ├── dice.mjs            # Roll helpers: calculateRollResult, getMOS, createSLARoll
│   │   ├── dice-animation.mjs  # Dice So Nice args that follow a message's visibility (Luck rerolls)
│   │   ├── message-mode.mjs    # Roll visibility: resolveRollMode, evaluateRoll, postRollMessage, getMessageMode, badge/placeholder rules
│   │   ├── drop-handlers.mjs   # Item drop linking (weapon→magazine, skill→weapon, etc.)
│   │   ├── ebb-species.mjs     # isEbonite(actor): species name contains "ebonite" (sheet Ebb tab, XP dialog)
│   │   ├── ebb-flux.mjs        # Critical Ebb flux regain/revoke
│   │   ├── ebb-mos.mjs         # Ebb MOS damage bonus (pure function)
│   │   ├── inventory-stack.mjs # Stackable item drop merge and migration consolidation
│   │   ├── item-sheet.mjs      # Item sheet helpers
│   │   ├── items.mjs           # prepareItems(), normalizeEbbEffect(), normalizeEbbHealWoundMode()
│   │   ├── modifiers.mjs       # Stat modifier helpers
│   │   ├── sla-hotbar.mjs      # Hotbar macro creation and rollOwnedItem()
│   │   ├── templates.mjs       # Handlebars template preload list
│   │   ├── toxicant-scope.mjs  # Toxicant immunity scope tracking (combat/scene flags)
│   │   └── wound-visibility.mjs  # shouldShowMosWoundChoice()
│   └── sheets/
│       ├── actor/
│       │   ├── roll-math.mjs   # Pure skill/weapon/explosive/Ebb roll math (unit tested)
│       │   ├── skill-rolls.mjs # Skill roll execution + pre-roll dialog extracted from actor sheet
│       │   ├── stat-rolls.mjs  # Stat check execution + pre-roll dialog
│       │   ├── situational-roll-dialog.mjs # Shared "Situational Modifier (+/-)" dialog (skill/stat rolls)
│       │   ├── weapon-rolls.mjs # Weapon attack dialog and roll orchestration
│       │   ├── explosive-rolls.mjs # Explosive throw dialog and roll orchestration
│       │   ├── ebb-rolls.mjs   # Ebb formula roll orchestration
│       │   ├── reload.mjs      # Weapon magazine reload
│       │   ├── item-actions.mjs # Drug use and hotbar triggerItemRoll
│       │   ├── weapon-gates.mjs # Equipped/target checks and combat loadout damage
│       │   ├── actor-drops.mjs # Species/package/vehicle drop handling
│       │   ├── actor-drops-pure.mjs # Pure drop validation helpers (unit tested)
│       │   ├── sheet-helpers.mjs # Shared tooltip, flags, and roll helpers
│       │   ├── stat-rolls.mjs    # Stat check rolls from sheet
│       │   ├── sheet-rolls.mjs   # Routes item/stat/skill/init roll clicks
│       │   ├── sheet-actions.mjs # Sheet click/change UI delegation
│       │   ├── sheet-actions-pure.mjs # Pure species-removal helpers (unit tested)
│       │   └── sheet-ux-pure.mjs # Pure wound-count and stat/HP-bar tone helpers (unit tested)
│       ├── actor-sheet.mjs     # SlaActorSheet (operative/character, ApplicationV2)
│       ├── actor-npc-sheet.mjs # SlaNPCSheet (threat/NPC, ApplicationV2)
│       ├── actor-vehicle-sheet.mjs  # SlaVehicleSheet (vehicle, ApplicationV2)
│       ├── item-sheet.mjs      # SlaItemSheet (shared base — tabs, drop zones, ProseMirror, ApplicationV2)
│       └── item/                # One thin subclass per item type (useTwoTabs/useCataloguePart statics
│                                 # + _prepareTypeContext override), e.g. item-weapon-sheet.mjs
├── templates/                  # Handlebars templates for sheets and chat cards
├── packs/                      # Compendium source files (.db)
├── module/migration/           # World migration helpers (e.g. natural-weapons.mjs)
├── scripts/                    # Build, validation, and Foundry cloud bootstrap
├── tests/
│   ├── unit/                   # Node.js unit tests (no Foundry dependency)
│   └── e2e/                    # Playwright browser tests (require running Foundry instance)
└── src/scss/                   # SCSS source for CSS compilation
```

---

## Tech Stack

- **Foundry VTT v14** (minimum 14, verified 14.367)
- **Application V2** (`ApplicationV2` + `HandlebarsApplicationMixin`) for all sheets and dialogs.
- **TypeDataModel** (`foundry.abstract.TypeDataModel`) for all actor and item data schemas.
- **SCSS** compiled to `css/sla-industries.css` via `npm run build:css` (or `npm run watch`). Compiled CSS is a **build artifact** (not committed); run `npm run build:css` or `npm run build` before local Foundry testing. `npm run build` also assembles **`dist/`** (Foundry-installable runtime files). `npm run package` produces `sla-industries.zip` for releases.
- **Node.js test runner** for unit tests; **Playwright** for end-to-end tests.

---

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

Other keys are not honoured. Item effects reach the actor by being **copied** on explicit triggers (`SlaItem#syncEffects(actor, event)`: equip of Gear/Weapon/Armor, drug activation, trait grant, Ebb apply button, failed infection test). Copied effects are removed on unequip, drug deactivation, and when a trait, Gear, Weapon or Armor item is deleted from the actor (the `delete` event removes only `equipped`/`owned` copies; drug and manual ones are excluded because a consumed last dose's effect must outlive the item); Foundry's native `effect.transfer` flag is deliberately inert. The item sheet's Effects tab lists each effect with a one-line summary of its change rows (`summarizeActiveEffectChange` in `active-effects.mjs`) and a Disabled badge; it does not show `origin`, since on the item's own sheet that is always the item itself. `module/documents/derived/effect-triggers.mjs` holds the pure type → event → apply/remove table (stages 1–4 of [EFFECT_TRIGGERS_DESIGN.md](EFFECT_TRIGGERS_DESIGN.md)); `SlaItem#syncEffects` is the only code that copies or removes item effects, queued per item (`helpers/keyed-queue.mjs`). It is called from `rollInfectionTest`, the Ebb apply button, the drug-dose handler, and the actor's descendant hooks: `_onCreateDescendantDocuments` (`grant`, plus `equip`/`activate` for an item created in that state), `_onUpdateDescendantDocuments` (any change to `system.equipped` / `system.active`, from any writer), and `_onDeleteDescendantDocuments`. `setEquipped` and `toggleActive` just write the field and `await item.effectsSettled()`. `derived-effect-triggers.test.mjs` pins the per-type behaviour. An effect can override its item type's default trigger with `flags['sla-industries'].applyOn` (`equipped` | `owned` | `active` | `manual`; absent means the type default, so no migration). The item sheet's Effects tab edits it through a per-row dropdown that offers only the triggers that exist for that type (`APPLY_ON_CHOICES`, `buildApplyOnSelect`) and is hidden for types with a single trigger. Copies already on an actor keep the flag they were copied with. **Durations:** `parseItemDuration` / `buildCopiedEffectDuration` (`derived/effect-duration.mjs`) turn an item's `system.duration` text into a real v14 duration on each copy: game time (`2 hours` becomes `{ value: 7200, units: 'seconds' }`), combat time (`3 rounds`, `2 turns`), or the `combatEnd` expiry (`Scene`, `Encounter`, `End of combat`); anything else, including dice like `1d6 hours`, gets no time limit. The item text wins over an effect's own Duration-tab length; with no item text the effect keeps its own. A copy never carries the source's `start` or `expired`, so Foundry stamps its start at the current world time or combat round. The derived stat math skips any effect that is disabled or suppressed (`isEffectActive` in `active-effects.mjs`; core marks a timed effect suppressed once it expires). **Clock window and dates:** the game-clock window (`module/apps/game-clock.mjs`) is laid out like the other dialogs (`.sla-panel.sla-dialog-panel` sections) and includes a Set date form backed by `game.sla.setDate`. The world calendar (Foundry's simplified Gregorian) is inconsistent with itself around leap years: `timeToComponents` (what is displayed) has 29 February in years 7, 11, ... 2203 while `isLeapYear` and `componentsToTime` assume 8, 12, ... 2204, so converting a date and reading it back can land a day off. `worldTimeFromFields` (`helpers/game-clock-pure.mjs`) therefore takes month lengths from the displayed rule (`displayedLeapYear`) and searches for the day start the calendar actually displays as the requested date; `regression-game-clock.spec.js` proves it against the real calendar. Foundry's components are zero-based (`month`, `dayOfMonth`, and `day` as day-of-year); the API and form use 1-based month and day. **Clock prompt:** a forward move of at least `END_COMBAT_PROMPT_SECONDS` (1 hour) made from the clock window while a combat is started opens a DialogV2 confirm (`offerToEndCombat` in `module/apps/game-clock.mjs`, rule in `shouldOfferEndCombat`); End combat deletes the started combats. The macro API never prompts. **Clock:** world time only moves when something calls `game.time.advance`. The system provides `game.sla.advanceTime` and a GM clock window (`module/apps/game-clock.mjs`, opened from a scene-controls button or `game.sla.openGameClock`), and the `secondsPerRound` world setting is mirrored into `CONFIG.time.roundTime` (`applyRoundTime` in `sla-industries.mjs`) so combat rounds advance the clock and rounds convert to time outside combat. With a round length of 0, a rounds-based effect outside combat ends the next time the clock moves (core's registry counts an infinite remaining time as reached). **Expiry:** Foundry records `duration.expired` only when it processes an event (a clock change, a combat turn), never when an effect is created or edited, and its schema defaults `duration.expiry` to `turnStart` for any effect created with a numeric duration, so in combat a clock jump leaves a clock-based effect active until its owner's next turn. The system therefore runs its own pass, `expireOverdueEffects` (`documents/actor/effect-expiry.mjs`, active GM only, on `updateWorldTime`, `ready`, and `createActiveEffect`/`updateActiveEffect` when timing changed): a clock-based effect that is overdue and not gated by a real event (the turn and round events — `turnStart`, `turnEnd`, `roundStart`, `roundEnd` — count as none for a clock-based duration, `effectiveExpiry` in `effect-duration.mjs`) is recorded as expired; one whose clock was moved back is recorded as live again; and an expired copy whose source item is gone (a used-up drug) is deleted. The pass runs one at a time per actor (`createKeyedQueue`), re-checks that each effect id still exists before every write, records an orphaned copy as expired first and waits `CORE_REFRESH_SETTLE_MS` before deleting it, because core writes expiry for the same clock change itself and a delete that lands first makes the server reject those writes ("id … does not exist in the EmbeddedCollection"). Copies also normalise those turn/round events away and carry `flags['sla-industries'].sourceName` so the Effects tab can still name them. Rounds/turns durations and `combatStart`/`combatEnd` (and any expiry on a rounds/turns duration) stay core's. `isEffectActive` also treats an overdue effect as inactive before the expiry is recorded, and the actor Effects tab shows expired rows dimmed with an Expired badge and an hourglass instead of the on-toggle. **Drug switch-off:** `switchOffDrugWhenExpired` (`documents/actor/effect-expiry.mjs`, on `updateActiveEffect`, active GM only) sets a drug inactive once all of its copied effects have expired, and the actor's update hook then removes them. **Update side effects and permissions:** `SlaActor#_onUpdate` runs on every connected client, so everything after `super._onUpdate` (HP clamp, condition sync, wound effects, thresholds) is gated on `game.user.id === userId` and runs only for the user who made the update. The automatic head wound (`applyHeadshotSideEffect` in `sheets/actor/sheet-helpers.mjs`) writes directly when the attacker `canUserModify` the target; otherwise it emits `{ action: 'applyHeadWound', actorUuid }` on the `system.sla-industries` socket (enabled by `"socket": true` in `system.json`) and only the active GM's client applies it.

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

## Roll System

### Core dice formula

```
1d10 (Success Die) + Xd10 (Skill Dice)
```

The Success Die is always a black d10 (styled for Dice So Nice via `options.appearance`). Both dice pools are evaluated against the **Target Number (TN)**, default 10.

### `calculateRollResult(roll, baseModifier, tn, options)`

Source: `module/helpers/dice.mjs`

Takes an evaluated `Roll` object and returns:

```js
{
    (isSuccess, // boolean
        total, // Success Die total (sdRaw + modifier + luck + successDieMod)
        sdRaw, // Raw Success Die result
        skillHits, // Number of skill dice ≥ TN (+ autoSkillSuccesses)
        skillDiceData, // Array of { raw, total, borderColor, textColor }
        successThroughExperience); // boolean: failed SD but 4+ skill hits
}
```

### `getMOS(result)`

Converts `calculateRollResult` output into tactical choices:

```js
{
    (effect, // Display text (e.g. "MOS 2: Choose Effect")
        damageBonus, // Flat bonus added to the damage roll
        hasChoice, // boolean: player chooses wound vs damage
        choiceType, // "arm" | "leg" | ""
        choiceDmg); // Damage value for the choice path
}
```

---

## `game.sla` Public API

Registered on the `game` object during `init`. Available to macros and module integrations.

Full reference — signatures, parameters, return values, error behavior, and examples — lives in
[.docs/API.md](API.md). Keep that file, not this section, as the single source of truth for the
public API surface.

The **vitals strip** (`templates/actor/parts/vitals-strip.hbs`, included by `actor-sheet-v2.hbs` under the stats) is a read-only summary of HP (a `progressbar`), the wound count and `activeConditions` (`activeConditions` in `sheet-ux-pure.mjs`, filled by `buildVitalsContext` after the status-effect sync), so the Operative sheet shows vitals on every tab. It has no inputs, so it cannot clash with the Combat tab's form fields. Any new partial must also be listed in `preloadHandlebarsTemplates` (`module/helpers/templates.mjs`); `template-partials-preloaded.test.mjs` checks it. The **Combat HUD** (`module/apps/combat-hud.mjs`, `templates/apps/combat-hud.hbs`) is an opt-in docked panel (client setting `enableCombatHud`, default off; `combatHudAutoOpen` only applies once it is on). Its controls reuse the sheet's CSS-class actions and route clicks through `handleSheetClick` on an unrendered sheet from `createEphemeralSlaSheet` (`module/helpers/sla-hotbar.mjs`) — the same path hotbar macros use — so attack gates, ammo, reloads and roll flags match the full sheet. Vitals context comes from `buildVitalsContext` (`module/sheets/actor/combat-context.mjs`), shared with `SlaActorSheet._prepareContext`. Which actor it shows is decided by `resolveHudActorId` in `combat-hud-pure.mjs` (pin → single selected token → active combatant → last shown). Every entry point (tracker button, Shift+H, auto-open, `game.sla.openCombatHud`) checks `isCombatHudEnabled()`.

**Style scope:** a rule for a generic element or a class Foundry also uses (`select`, `.form-group`, `.rollable`, `.prosemirror-menu`, `.sheet-header`/`-tabs`/`-body`) must be written `#{$sla-scope} .thing` (`$sla-scope` in `src/scss/utils/_variables.scss` is a `:where()` list of the system's own roots, so it adds no specificity). Written bare, it restyles Foundry's own windows; `tests/unit/scss-scope.test.mjs` fails on those selectors. **UI theme:** the per-user client setting `uiTheme` (`original` default, `new`) is applied by `applyUiTheme` (`module/helpers/ui-theme.mjs`, pure) as one class on `document.body`: Original adds none, New adds `sla-theme-new`. It is applied on `ready` and by the setting's `onChange` (`applyCurrentUiTheme` in `sla-industries.mjs`), so it switches live. `src/scss/global/_theme-new.scss`, imported last, overrides the shared `--sla-*` tokens under `body.sla-theme-new`; custom properties that `:root` builds from other tokens (`--sla-focus-ring`) must be re-declared there, because `:root` resolves them with its own values. The theme self-hosts Josefin Sans and EB Garamond (`assets/fonts/`, OFL licences alongside) under the family names `SLA Josefin` and `SLA Garamond`, so Original's Google Fonts import is unaffected. Item inputs read per-type tokens set on `.sla-item-root` (and some type themes set their own), so a `body` token override cannot reach them; the theme re-sets `--sla-type-input-bg`, `--sla-type-input-border` and `--sla-type-panel-bg` on `body.sla-theme-new .sla-item-root`, which is more specific than the per-type rules. Per-type accent colours are kept on purpose, since they tell item types apart. Translucent tints use `rgba(var(--sla-accent-rgb), alpha)` (`--sla-accent-rgb` is the accent as bare `r, g, b`; the theme sets it, and sets ochre on `.sla-sheet.threat-sheet`), and `tests/unit/scss-colors.test.mjs` rejects a literal `rgba(208, 94, 26, …)` outside the token files. The Edit/Play switch in the window header is built in `actor-sheet.mjs` with inline layout styles (they beat core's header CSS); its colours are `var()` references to `--sla-switch-track`, `--sla-switch-ink`, `--sla-switch-ink-dim`, `--sla-switch-font` and `--sla-accent`, because a colour read once with `getComputedStyle(document.documentElement)` can never see a class on `body`. The switch's SCSS under `.window-app` (a v1 class that v14 windows lack) was dead, so the colour rules there were removed; its hover and focus rules are still dead. Dice and ruler colours in JS, and per-type item accents, are not themed on purpose. `regression-ui-theme.spec.js` flips the setting on a rendered Operative sheet and checks the switch, the tint token and the Threat sheet.

---

## Hotbar Macros

Dragging an embedded actor item onto the macro hotbar automatically creates a script macro that calls `game.sla.rollOwnedItem(uuid)`. Right-clicking any item row on a sheet and choosing **Add to hotbar** does the same.

Macro deduplication: the system stores `flags["sla-industries"].itemMacroUuid` on the macro. If a macro already exists for that item UUID, it is reused rather than duplicated.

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

---

## Hooks Used

| Hook                     | Where                | Purpose                                                            |
| ------------------------ | -------------------- | ------------------------------------------------------------------ |
| `init`                   | `sla-industries.mjs` | Register data models, sheets, settings, Handlebars helpers         |
| `ready`                  | `sla-industries.mjs` | Run migration, init chat listeners, register hotbar hook           |
| `getSceneControlButtons` | `sla-industries.mjs` | Add the GM-only game-clock button to the token controls            |
| `updateWorldTime`        | `game-clock.mjs`     | Re-render the open game-clock window when world time changes       |
| `updateActiveEffect`     | `sla-industries.mjs` | Switch a drug off once all its timed effects have expired          |
| `updateCombat`           | `sla-industries.mjs` | Reset per-turn movement state on turn/round change                 |
| `deleteCombat`           | `sla-industries.mjs` | Prune movement state map for the deleted combat                    |
| `preUpdateToken`         | `sla-industries.mjs` | Block movement if lock is active and action is used                |
| `updateToken`            | `sla-industries.mjs` | Mark movement used, or undo if options flag is set                 |
| `renderCombatTracker`    | `sla-industries.mjs` | Draw the "has moved" icon on rows whose combatant carries the flag |
| `updateCombatant`        | `sla-industries.mjs` | Clamp stunned combatant initiative to current minimum              |
| `hotbarDrop`             | `sla-hotbar.mjs`     | Create macros from embedded actor item drops                       |
| `renderChatMessageHTML`  | `chat.mjs`           | Apply heal/wound mutual-exclusion lock state to re-rendered cards  |
| `renderChatMessageHTML`  | `sla-industries.mjs` | Delegate to `SLAChat.onRenderChatMessage`                          |

---

## Running Tests

### Unit tests (no Foundry required)

```bash
npm run test:unit            # run the suite
npm run test:unit:coverage   # same, with a c8 coverage report (text + lcov)
```

One file per pure-logic module — see `tests/unit/` for the full, current list (it grows
with every TDD change, so don't rely on a hardcoded list here). Representative examples
spanning the main categories:

- Derived actor data — `derived-hp.test.mjs`, `derived-wounds.test.mjs`, `derived-encumbrance.test.mjs`.
- Combat/roll math — `dice.test.mjs`, `roll-math.test.mjs`, `modifiers.test.mjs`, `weapon-gates-pure.test.mjs`.
- Migrations — `migration-pure.test.mjs`, `natural-weapons-migration.test.mjs`.
- Sheet/UI helpers — `sheet-ux-pure.test.mjs`, `sheet-actions-pure.test.mjs`, `reload-pure.test.mjs`.
- Config/manifest — `system-manifest.test.mjs`, `data-model-registry.test.mjs`, `schema-field-conformance.test.mjs`.

### End-to-end tests (requires running Foundry instance)

```bash
npm run test:e2e              # full suite
npm run test:e2e:regression   # CI-gated suite: sheets/dialogs, damage/wound/armor pipeline, roll
                               # orchestrators (skill/stat/weapon/explosive/ebb), hotbar macros,
                               # inventory/item actions, migrations, modifiers, weapon gates,
                               # game clock / set date, timed effect durations and expiry,
                               # accessibility, and the Foundry join smoke check
npm run test:e2e:operators    # Operative CRUD, weapon items, roll integration (GM-only)
npm run test:e2e:visual       # screenshot diffing for the three actor sheet types (needs committed baselines)
npm run test:e2e:ui           # Playwright UI mode
npm run test:e2e:headed       # headed browser run
# Two-client specs (GM + a passwordless PLAYER created by the test, via `joinAs` in tests/e2e/fixtures.js)
# live in the regression suite, e.g. regression-head-wound-permissions.spec.js; they need a GM FOUNDRY_USER.
```

E2E tests require:

- A running Foundry VTT instance accessible at the configured URL.
- `FOUNDRY_USER` environment variable set to the username.
- GM-only steps skip automatically if the user is not a Gamemaster.

`test:e2e:regression`, `test:e2e:operators`, and `test:e2e:visual` all run as separate steps in
`.github/workflows/main.yml`'s `e2e` job (it fails when Foundry download credentials are missing — they must exist as
Actions secrets and as Dependabot secrets — see that job's own comments). The job runs on pushes to `main` and on same-repo pull requests, and is
skipped when the change is documentation only (every changed file is `*.md`, under `.docs/`, or
`LICENSE*`; the `changes` job decides). `build` still runs on docs-only PRs, because Prettier also checks the
markdown. The six shard checks are required by the `Main Branch protect` ruleset, so they block a merge. The job is a 6-shard matrix: each shard boots its own Foundry and runs
`test:e2e:regression -- --shard=N/6`; `test:e2e:operators` runs only on shard 1 and `test:e2e:visual` only
on shard 4, so each runs exactly once. `playwright.config.js` sets `fullyParallel: true` with `workers: 1`:
that makes `--shard` split individual tests rather than whole files (otherwise the 15-minute
`regression-item-sheets` file bounds a shard), while each Foundry still runs one test at a time. Never raise
`workers` above 1 — tests share one world, one login and one game clock. Specs therefore must not depend on
state left by an earlier test in the same file, because the tests of a file can land on different shards.
Raise `shard`/`shard_total` in the matrix to add shards. `test:e2e:operators` stays a separate step
because it's GM-only and silently skips for a non-GM user, which is easy to miss if folded into a larger bundle.
`test:e2e:visual` stays separate and keeps its own `continue-on-error: true` because it needs
committed screenshot baselines and is prone to environment-specific pixel drift — see below.

`tests/e2e/regression-visual-actor-sheets.spec.js` uses Playwright's `toHaveScreenshot`
(config in `playwright.config.js`) instead of the old manual PNG capture. Baselines aren't
generated automatically — run `npx playwright test regression-visual-actor-sheets --update-snapshots`
against a live instance and commit the resulting `*-snapshots/` directory before relying on it.

### SCSS compilation

```bash
npm run build:css   # SCSS → css/sla-industries.css (required for local Foundry dev)
npm run build       # css + dist/ (release tree)
npm run package     # dist/ → sla-industries.zip
npm run validate:dist    # assert dist/ matches system.json
npm run validate:package # also validate zip layout
npm run watch       # live SCSS recompile
```

SCSS uses the module system (`@use` / `@forward`; `@import` is deprecated). A partial that needs `$` variables or mixins starts with `@use '../utils/variables' as *;` and/or `@use '../utils/mixins' as *;` (it no longer inherits them from the entry file). `sla-industries.scss` `@use`s the CSS-emitting partials in cascade order, `global/theme-new` last. `sheets/actor/_index.scss` and `sheets/item/_index.scss` `@forward` their parts. `sheets/_actor.scss` pulls in `actor/index` with `meta.load-css` mid-file on purpose: a `@use` must be first in a file, which would move that CSS to the top and change the cascade.

### GitHub release

See [`RELEASE.md`](RELEASE.md) for the full release process, including pre-release candidates and the stable promotion checklist.

---

## Combat Flow (Weapon Attack → Damage → Wounds)

Source: `module/sheets/actor-sheet.mjs`, `module/helpers/chat.mjs`, `module/helpers/dice.mjs`

### Step 1 — Attack roll

Clicking the roll icon on a weapon in the Combat tab (or via `game.sla.rollOwnedItem`) opens an attack dialog. The system:

1. Computes the dice pool: `1d10 (Success Die) + (skill_rank + 1)d10 (Skill Dice)`.
2. Applies recoil, attack penalty, reserve dice adjustments, and the configured TN (default 10).
3. Evaluates the roll and passes it to `calculateRollResult()`.

### Step 2 — MOS resolution

`getMOS(result)` maps skill hit count to a tactical outcome:

| Skill dice hits  | MOS outcome                                     |
| ---------------- | ----------------------------------------------- |
| 0                | Fail                                            |
| Success Die only | Standard Hit                                    |
| 1                | +1 Damage                                       |
| 2                | MOS 2 — choose: +2 Damage **or** Arm Wound      |
| 3                | MOS 3 — choose: +4 Damage **or** Leg Wound      |
| 4+               | Head Shot (+6 Damage) — auto-applied, no choice |

"Success Through Experience" fires when the Success Die fails but 4+ skill dice hit; no MOS bonus, just a standard hit.

### Step 3 — Chat card

`SLAChat.executeStandardDamageRoll()` posts a damage card with:

- **Standard damage button** (`.damage-roll`) — rolls `weapon.damage + damage_bonus + ad_bonus`.
- **Tactical choice buttons** (MOS 2/3) — separate Damage and Wound buttons.
- **Apply Damage button** — applies final total minus target PV; posts a wound check prompt.
- **Luck button** — opens `LuckDialog` to reroll the Success Die.
- **Adjust TN button** — re-evaluates the roll against a new TN (useful for range modifiers applied after rolling).

Chat state is persisted on `ChatMessage.flags.sla`:

| Flag                        | Type               | Purpose                                        |
| --------------------------- | ------------------ | ---------------------------------------------- |
| `targets`                   | `string[]`         | Token UUIDs for apply-damage buttons           |
| `autoApply`                 | `boolean`          | Auto-apply wound on head-shot                  |
| `isEbb`                     | `boolean`          | Identifies Ebb roll cards                      |
| `ebbRollSuccess`            | `boolean`          | Guards damage/heal buttons on failed Ebb rolls |
| `ebbHealWoundMutualExclude` | `boolean`          | Heal and wound buttons are mutually exclusive  |
| `ebbHealWoundPathUsed`      | `"heal"\|"wounds"` | Which Ebb path was already used                |

### Roll visibility (chat message mode)

Every roll card posts through `postRollMessage()` in `module/helpers/message-mode.mjs`, never a bare
`roll.toMessage`. Each executor (`executeStatRoll`, `executeSkillRollFromItem`, `processWeaponRoll`,
`processExplosiveRoll`, `executeEbbRoll`, `executeStandardDamageRoll`) takes an optional `messageMode`
(a key of `CONFIG.ChatMessage.modes`: `public`, `gm`, `blind`, `self`). Without one,
`resolveRollMode()` falls back to the chat bar's `core.messageMode`, so default behaviour matches core.
Executors evaluate their roll before `toMessage`, so they call `evaluateRoll(roll, mode)` to keep blind
rolls non-interactive. A damage roll started from a card inherits that card's mode via
`getMessageMode(parentMessage)`. Luck rerolls edit the existing message, and their Dice So Nice
animation is limited to its recipients by `helpers/dice-animation.mjs`, which also holds the
`diceSoNiceRollStart` hook logic (`applyDiceSoNiceVisibility`, behind the `hideDiceForHiddenRolls` client
setting) that sets `context.blind` for users who may not see a roll.

Where a visibility comes from, in order: the executor's explicit `messageMode` (a dialog's **Roll
Visibility** select, including the stat/skill dialog an Alt-click preselects Blind in, or a parent card's mode for damage), then the
per-user **Blind GM Roll** toggle (`blindRollToggle` client setting, header button on character/NPC sheets),
then the chat bar. `resolveRollMode()` implements the last two, so any code path that passes no mode (hotbar
macros, the loadout damage button, toxicant tests) honours the toggle. Dialogs build their select with
`getVisibilityChoices()` (drops "Public as Character" and relabels modes by audience via `VISIBILITY_LABEL_KEYS`) and read it back with `readMessageModeFromForm()`.
`SLAChat.applyRollVisibilityMarkers` adds the GM badge and the roller's "Blind roll — result hidden"
placeholder on render. Settings: [WORLD_SETTINGS.md](WORLD_SETTINGS.md#roll-visibility-per-user-client-settings).
Spec: `tests/e2e/regression-roll-visibility.spec.js` (three clients).

### Step 4 — Damage application

`applyDamageToTarget(finalTotal, adValue, targetUuid, ...)` in `module/helpers/chat/damage.mjs`:

1. Looks up the target actor by UUID.
2. Subtracts `system.armor.pv` from `finalTotal`. Armour Piercing (AP) ammo applies an additional −2 PV.
3. Updates `system.hp.value` (clamped to 0..max).
4. If the wound button was used: toggles the relevant `system.wounds.<location>` flag.

### Step 5 — Undo

`postDamageResultChat()`/`postHealResultChat()` (`module/helpers/chat/damage.mjs`) post the
damage/heal _result_ card (`templates/chat/chat-damage-result.hbs`) with its own
`flags.sla.undo` block, enough to reverse exactly what that one application changed:

| Field        | Type                                                    | Purpose                                            |
| ------------ | ------------------------------------------------------- | -------------------------------------------------- |
| `kind`       | `"damage"\|"heal"`                                      | Which post-apply flow created this card            |
| `victimUuid` | `string`                                                | Actor to revert                                    |
| `hp`         | `{old, new}`                                            | HP values to compare/revert against                |
| `armor`      | `Array<{kind, itemUuid, resistance: {old, new}}>\|null` | Per-item armor/shield resistance degraded this hit |
| `wounds`     | `{cleared: string[]}\|null`                             | Wound fields this application cleared (Ebb)        |
| `undone`     | `boolean`                                               | Locks the Undo button once reversed                |

The result card's **Undo** button (`.undo-damage-btn`, GM-only — stripped for non-GMs the same
way `.apply-damage-btn` is in `SLAChat.onRenderChatMessage`) calls `onUndoDamage` →
`undoDamageApplication(message)`, which validates each tracked value against the actor/item's
_current_ state (via the pure `buildUndoDamageUpdates()` in `pure.mjs`) before reverting anything —
if HP, an item's resistance, or a wound field changed by any other means since the original apply,
undo aborts entirely rather than partially reverting. A successful undo goes through the actor's
normal `update()` call (not a lower-level write) so the wound-effect cascade below re-evaluates
correctly, then sets `flags.sla.undo.undone = true`, which `SLAChat.applyUndoLockFromMessage`
reads to keep the button disabled across re-renders.

### Wound cascade

`SlaActor._handleWoundEffects(changedWoundFields)` runs whenever a wound field changes, receiving
the set of wound location fields that changed in that update:

- **Head wound** → applies/removes `stunned` status effect, via the pure
  `resolveStunnedFromHeadWound()` helper in `derived/wounds.mjs`. This only re-evaluates when
  `head` itself is in `changedWoundFields` — editing an unrelated wound (e.g. a leg) must not
  silently re-apply Stunned after a GM manually clears it to represent rest/drugs/medical
  intervention without healing the head wound (see .docs/LESSONS_LEARNED.md). The displayed
  `system.conditions.stunned` flag (`_calculateWounds()`) mirrors the real Stunned effect
  (`hasEffect('stunned')`) directly — it is never force-derived from the head wound on every
  render, for the same reason.
- **Both leg wounds** → applies `immobile` status effect.
- **Any wound** → applies `bleeding` status effect. Exception: Frothermorfs with exactly **one** wound do not bleed (Feel No Pain).
- **6 wounds** → sets HP to 0 and applies `dead` overlay.

HP threshold monitoring runs separately in `_handleWoundThresholds()`:

- HP ≤ 0 → `dead`.
- `0 < HP ≤ floor(max / 2)` → `critical` (−2 STR, −2 DEX, −1 CONC, −1 COOL applied in `_applyPenalties`).

---

## Encumbrance

Source: `module/documents/actor.mjs` (`_calculateEncumbrance`)

Encumbrance applies to **character** actors only.

### Carry capacity

```
max = max(8, STR_total × 3)
```

### Item weight

- Each item contributes `weight × quantity` to the total.
- **Powered armor** that is destroyed (`resistance.value ≤ 0`) counts as **6** weight regardless of its nominal weight.

### Penalty thresholds

| Remaining capacity (`max − value`) | Penalty                     |
| ---------------------------------- | --------------------------- |
| ≥ 2                                | None                        |
| 1                                  | −1 DEX; Rushing capped at 1 |
| 0                                  | −2 DEX; Rushing capped at 1 |
| < 0 (over limit)                   | Immobile                    |

Encumbrance penalty is applied to DEX in `_applyPenalties` after stat totals are computed. The Rushing cap is enforced in `_calculateDerived`.

---

## XP and Advancement

Source: `module/apps/xp-dialog.mjs`

Open the XP dialog from the character sheet header (coin icon). The dialog has two modes based on the user role.

### GM mode

GMs can add or remove a flat XP amount with a reason. Every change appends a ledger entry to `system.xpLedger`.

### Player mode

Players spend XP to purchase upgrades during downtime. Changes are queued as pending before committing.

**Cost formulas (from source):**

| Upgrade                  | XP cost                      | Credit cost         |
| ------------------------ | ---------------------------- | ------------------- |
| New skill (rank 1)       | 2                            | —                   |
| Skill rank increase      | `2 + (3 × current_rank)`     | +500 at rank 4      |
| New discipline (rank 1)  | 2                            | —                   |
| Discipline rank increase | `2 + (3 × current_rank)`     | — (+3 XP at rank 4) |
| Stat increase (+1)       | `5 + current_value` per rank | —                   |

Each stat can increase by at most **1 rank per downtime period**. Each stat row shows a _Pending: +1 rank_ badge (`current → new`) while an increase is queued; `_updatePendingUpgrades` syncs every row from `statPendingView` (`module/helpers/xp-stat-display-pure.mjs`), enabling +1 only with nothing queued and -1 only with one queued. When STR increases, HP value and max are both incremented immediately to account for the new hit point.

### XP ledger

`system.xpLedger` is an array of entries appended (never overwritten). Each entry:

```js
{
  timestamp: Number,      // Date.now()
  type: String,           // "add" | "remove" | "stat" | "skill" | "discipline"
  description: String,    // Human-readable reason
  xpChange: Number,       // Positive = gain, negative = spend
  creditChange: Number,   // Positive = gain, negative = spend
  details: Object         // Optional: { stat, oldValue, newValue } etc.
}
```

The ledger is displayed (newest-first) in the XP dialog and is purely a historical record — it does not drive any derived values.

---

## Ammo Types and Modifiers

Source: `module/config.mjs` (`SLA.ammoTypes`, `SLA.ammoModifiers`)

| Key            | Label                   | Damage mod | AD mod | PV mod         | Clip cost |
| -------------- | ----------------------- | ---------- | ------ | -------------- | --------- |
| `standard`     | Standard                | 0          | 0      | 0              | ×1        |
| `he`           | High Explosive (HE)     | +1         | +1     | 0              | ×1.5      |
| `ap`           | Armour Piercing (AP)    | 0          | 0      | −2 (at target) | ×1.5      |
| `shotgun_std`  | Shotgun Shot (Standard) | 0          | 0      | 0              | ×1        |
| `shotgun_slug` | Shotgun Slug            | +1         | −1     | 0              | ×1.2      |

`AD` (Armour Damage) reduces the target's armor resistance on hit; the ammo AD modifier is added on top of the weapon/powersuit AD in both `executeCombatLoadoutDamageRoll` (`weapon-gates.mjs`) and `processWeaponRoll` (`weapon-rolls.mjs`), floored at 0. The AP −2 PV modifier is resolved via `getAmmoPvModifierForWeapon` and threaded through the damage-roll chat card (`pvMod`) into `computeArmorMitigation` in `helpers/chat/damage.mjs`, which applies it (via the pure `applyPvModifierToArmor` helper, floored at 0) to the target's armor PV before resistance-based mitigation — i.e. during damage resolution, not pre-roll.

`costMultiplier` is reference data only: the magazine item sheet shows it as a read-only hint next to the Ammo Type dropdown so whoever prices a magazine of that ammo type can apply it; it does not automatically modify `system.price`.

**Clip size lives on the weapon.** The book lists Clip (and Clip Cost) in a weapon's own stat block, so `SlaWeaponData.maxAmmo` is the weapon's clip size (editable on the ranged-weapon form), `ammo` is the rounds loaded, and `loadedCapacity` is the size of the clip last loaded (0 = use `maxAmmo`). The item type `magazine` is displayed as **Clip**; only the label changed, the type key did not. A clip's `ammoCapacity` is an optional override (0 = use the weapon's `maxAmmo`). `resolveReloadCapacity` / `resolveClipCapacity` (`sheets/actor/reload-pure.mjs`) do the fallback; reload never writes `maxAmmo`.

**Ammo type is snapshotted onto the weapon at reload, not looked up live.** Magazines carry an `ammoType` field that matches these keys (default `'standard'`). Reloading (`performReload` in `sheets/actor/reload.mjs`, via the pure `buildReloadWeaponUpdate` in `sheets/actor/reload-pure.mjs`) copies the magazine's `ammoType` onto the weapon's own `system.ammoType` field, defaulting to `'standard'` if the magazine has none. `resolveLoadedAmmoType` (`weapon-gates-pure.mjs`) and every ammo getter built on it read this weapon-side field directly — there is no live "which magazine is loaded" reference (an earlier `magazineId`-based design was never wired up: `SlaWeaponData`'s schema never declared that field, so nothing could persist it, and it was replaced entirely). Snapshotting also sidesteps the fact that magazines are deleted the moment their stack depletes (`reload.mjs`), which would make a live reference to the "current" magazine unreliable right after the reload that used it. A weapon that's never been reloaded has `ammoType` at its schema default (empty string, falsy) → no ammo modifier, same as before.

**Chat card visibility:** `getLoadedAmmoNameForWeapon` (`weapon-gates-pure.mjs`/`weapon-gates.mjs`) resolves the weapon's loaded ammo type's display name (e.g. `Armour Piercing (AP)`) and is threaded alongside the modifier values through both attack pipelines into the chat cards, so the ammo fix is verifiable in play rather than only in the roll math: the attack-roll card shows an "Ammo: `<name>`" line whenever the weapon has been reloaded, the damage-roll card adds a PV MOD box and ammo caption when `pvMod` is nonzero, and the hit-result card shows `Armor PV: <raw> → <adjusted> (<name>)` when `pvMod` is nonzero. Standard-ammo hits render unchanged. `onChangeDifficulty` (`helpers/chat/handlers.mjs`) also preserves `pvMod`/`ammoName` across a GM's TN adjustment on the same card — previously `pvMod` was silently dropped there.

---

## Shields

Source: `module/data/item.mjs` (`SlaArmorData`), `module/documents/derived/encumbrance.mjs`,
`module/helpers/chat/damage.mjs` (`computeArmorMitigation`)

An `armor` item with `system.isShield = true` grants a PV bonus that stacks **additively** on top of
the wearer's body armor, instead of competing with it in the usual "highest-PV-wins" comparison —
`_calculateEncumbrance` (`actor.mjs`) explicitly excludes `isShield` items from that loop, so a
shield's own `pv` field is unused (the item sheet hides it once `isShield` is checked). The bonus is
split into `pvMelee`/`pvRanged`, auto-selected by the attacking weapon's `system.attackType` at the
moment damage is resolved (never pre-computed onto the actor, since it depends on the incoming
attack — see the `attackType` threading below).

A shield's `equipped` flag only means "currently carried/raised this scene," the same scene-level
meaning it has for body armor — it is **not** sufficient by itself to make the shield block a hit.
Per the tabletop rules (e.g. the PP949 Breacher Shield, and the Ebb Telekinesis Shield/Advanced
Shield formulas), each incoming attack requires a separate Shield Craft skill roll (GM sets the TN)
to determine whether the shield actually intercepts that attack. This roll is narrated at the
table, not automated; its outcome is captured by a "Shield Craft Succeeded" checkbox on the Apply
Damage chat card (`templates/chat/chat-damage.hbs`), read live at the moment Apply is clicked
(`onApplyDamage` in `helpers/chat/handlers.mjs`, `card.querySelector('.shield-craft-success')`) and
passed as `computeArmorMitigation`'s `shieldCraftSuccess` parameter — deliberately **not** baked
into `flags.sla` at roll-render time like `pvMod`/`attackType`, since its whole point is to capture
a decision made after the card has already rendered. Only when a shield is _both_ equipped _and_
the checkbox is checked for that specific hit does it contribute PV and take AD against its own
`system.resistance` pool, independently of the wearer's body armor resistance — via the shared
`degradeArmorItemResistance` helper in `damage.mjs`, so a shield can be worn down and destroyed on
its own. Leaving the checkbox unchecked (the default) makes the hit bypass the shield entirely
without altering its equipped state.

`computeArmorMitigation(victim, ad, pvMod, attackType = 'melee', shieldCraftSuccess = false, ignorePV = false)`
now loops every equipped `armor` item on the victim rather than finding a single one: body armor keeps
the pre-existing highest-PV selection and resistance degradation, and — only when
`shieldCraftSuccess` is true — each equipped shield with a nonzero PV for the current `attackType`
adds its own contribution and degrades its own resistance independently. Its `armorData` return
value is accordingly an **array** of per-item contributions (`{kind: 'armor' | 'shield', name,
current, new, ad, effectivePV}`) rather than a single object, rendered as one row each in
`chat-damage-result.hbs`.

`attackType` (`'melee'` | `'ranged'`, read from `SlaWeaponData.attackType`) is threaded through the
damage pipeline following the exact same precedent as `pvMod`/`ammoName`: weapon roll → chat card
`data-attack-type` attribute + `flags.sla.attackType` → `onRollDamage`/`onApplyDamage` →
`applyDamageToVictim`/`applyEbbOutcomeToActor`. Non-weapon damage sources default it explicitly:
explosives and Ebb formula rolls always pass `attackType: 'ranged'` (thrown/projected delivery),
since neither item type carries its own melee/ranged field.

Attacker facing (no rear-arc protection) and per-shield STR minimums are rules-text restrictions
with no automated enforcement — left to GM judgment, same as any other narrative equipment
prerequisite.

---

## Ignoring Armor PV

Source: `module/helpers/chat/damage.mjs` (`computeArmorMitigation`), `templates/chat/chat-damage.hbs`

Some attacks bypass a target's armor entirely — e.g. the Dream's Rift Claws/Teeth (p. 202), which
treat armor PV as zero. This is exposed as an **"Ignore Armor PV" checkbox on the Apply Damage chat
card**, following the exact same pattern as the "Shield Craft Succeeded" checkbox above: a
GM-controlled, per-hit decision read live at the moment Apply is clicked (`onApplyDamage` in
`helpers/chat/handlers.mjs`, `card.querySelector('.ignore-armor-pv')`), never baked into
`flags.sla` at roll-render time.

It is deliberately **not** a weapon-item property. Modeling it as a per-attack chat-card toggle
instead of a `SlaWeaponData` field avoids touching the weapon sheet or the attack-roll
flag-threading pipeline (`pvMod`/`attackType`), and generalizes to any one-off "this hit ignores
armor" narrative call, not just this one creature.

When `ignorePV` is true, `computeArmorMitigation` returns `{ targetPV: 0, rawPv: 0, effectivePV: 0,
armorData: null }` immediately, before any armor/shield lookup — the hit doesn't interact with
armor or shields at all, so shield/armor Resistance is not degraded either. The auto-apply-wound
path (`executeStandardDamageRoll`'s direct `applyDamageToTarget` call) has no chat card to read a
checkbox from, so it always passes `ignorePV: false`, the same limitation that already applies to
`shieldCraftSuccess` there.

---

## Powersuit Mechanics

Source: `module/documents/actor.mjs` (`_applyArmorModifiers`)

Powersuits are armor items with both `system.powered = true` and `system.powersuit = true`. They interact with stats differently from standard powered armor.

### Selecting the active powersuit

If an actor has multiple equipped powered armor items flagged as `powersuit`, the system selects the one with the highest `resistance.value`. Only one powersuit applies its override effects at a time.

### Effects of the active powersuit

| Field                                     | Effect                                                     |
| ----------------------------------------- | ---------------------------------------------------------- |
| `mods.str`                                | **Replaces** the actor's STR total entirely (not additive) |
| `mods.dex`                                | **Added** to DEX total                                     |
| `dexCap`                                  | Caps DEX total to this value (applied after `mods.dex`)    |
| `initBonus`                               | Added to the initiative bonus accumulator                  |
| `mods.move.closing` / `mods.move.rushing` | Added to base movement from species item                   |

### Non-powersuit powered armor

Armor marked `powered = true` but `powersuit = false` applies STR and DEX mods **additively** (no replacement, no cap). Multiple such pieces stack.

### Resistance sync

When the token bar for `armor.resist` is edited, `_preUpdate` finds the equipped powered armor item and writes back to `system.resistance.value` on the item. The actor-level `system.armor.resist` is a derived display value and is not persisted directly.

---

## Token Ruler Colors

Source: `module/canvas/sla-ruler.mjs`

The `SLATokenRuler` colors the movement ruler in real-time as a token is dragged.

### Characters and NPCs

| Color             | Meaning                           |
| ----------------- | --------------------------------- |
| Green (`#39ff14`) | Within Closing speed              |
| Yellow            | Between Closing and Rushing speed |
| Red               | Exceeds Rushing speed             |

### Vehicles

| Color             | Meaning              |
| ----------------- | -------------------- |
| Green (`#39ff14`) | Within `move.value`  |
| Red               | Exceeds `move.value` |

### Template rules

Templates carry no static inline styles (use a class in `src/scss`; only render-time values such as a
gauge width may stay inline) and every template must be included or loaded by code.
`tests/unit/template-inline-styles.test.mjs` enforces both.

### Item sheet quantity

The shared `item-weight-cost-qty.hbs` partial renders Weight, Cost and Qty. Armor and weapon pass `hideQty=true` because they are single items (not in `STACKABLE_ITEM_TYPES`); `system.quantity` stays in their schema and still multiplies encumbrance. Clips pass `qtyLabel` so the field reads "Clips in stack".

### Item sheet theme classes

The item sheet part is mounted with `root: true`, so Foundry drops the template's wrapper `div`. The sheet re-adds
`sla-item-root` and `<type>-theme` (plus `data-item-type`) to `.window-content` in `_onRender` via
`helpers/item-theme.mjs`; all `.sla-item-root` / `.<type>-theme` CSS depends on it.

Every item theme shares the header contract in `sheets/item/_base.scss` (10px padding, 4px frame in
`--sla-type-frame`); a theme's `.sheet-header` rule sets only the gradient (and an optional `::after` motif).
Theme classes are `.<type>-theme` on `.window-content`; do not write `.item.<type>` selectors (a unit test enforces zero).
Style the window itself with `form.application.sla-industries.item .window-content.<type>-theme`, and restyle a type's
inputs by setting `--sla-type-input-bg` / `--sla-type-input-border` in `_tokens.scss` (the base field rules are `!important`).

### Colours

Stylesheets use `var(--sla-*)` tokens from `src/scss/global/_variables.scss` (and the item-theme tokens in
`sheets/item/_tokens.scss`); a raw hex is only allowed there, plus pure `#000` / `#fff`. Surfaces and lines use the
neutral ramp (`--sla-gray-900` darkest to `-200`), text uses `--sla-text-*`. Pick the nearest existing token before adding
one. `tests/unit/scss-colors.test.mjs` fails on any other hex.

### Labels in code

Window titles, sheet-registration labels, tab and group labels and context-menu names are language keys
(`SLA.*`), never English literals; Foundry localizes `title`, `label` and menu `name` itself, and code that
builds a label at render time uses `t()` from `helpers/chat/text.mjs`. `tests/unit/ui-labels.test.mjs`
fails on a literal in a `title:` or `label:` position (stat abbreviations and stored fire-mode names are exempt).

### Combat movement lock

If the **Limit movement to once per turn** world setting is active and the actor has already used their movement action this turn, the entire ruler is rendered **red** regardless of distance.

The lock itself is per-client memory, so it is also mirrored onto the combatant as the flag
`flags.sla-industries.movementUsed` (`helpers/combat-movement.mjs`). The user who moved writes it, the
active GM clears it on turn/round change, and the `renderCombatTracker` hook draws a
`.sla-moved-marker` icon (tooltip and `aria-label` from `SLA.Combat.HasMoved`) so every client sees
who has moved. The flag is display only; the block still uses the in-memory state.

Status effect names (`SLA.statusEffects` in `config.mjs`) are language keys (`SLA.Status.*`), and each
status has its own icon (a test enforces unique icons).

---

## Common Tasks

Step-by-step file checklists for the most frequent contribution types.

### Add a new actor type

1. `system.json` — add the type key under `documentTypes.Actor` (e.g. `"drone": {}`).
2. `module/data/actor.mjs` — add a `Sla<Type>Data extends foundry.abstract.TypeDataModel` subclass with a `defineSchema()`.
3. `module/data/model-type-keys.mjs` — add the key to `ACTOR_DATA_MODEL_TYPE_KEYS`.
4. `module/data/registry.mjs` — import the new class and add it to `ACTOR_DATA_MODELS`.
5. Add a sheet class under `module/sheets/` (or reuse an existing one) and register it in `module/sla-industries.mjs` via `foundry.documents.collections.Actors.registerSheet('sla-industries', <SheetClass>, { types: ['<type>'], makeDefault: true })`.
6. Add the Handlebars template under `templates/actor/` and list it in `module/helpers/templates.mjs` (`preloadHandlebarsTemplates`).
7. Add a unit test in `tests/unit/` for any new pure derived-data logic (see Test-driven development in [CLAUDE.md](../CLAUDE.md)).

### Add a new item type

1. `system.json` — add the type key under `documentTypes.Item`.
2. `module/data/item.mjs` — add a `Sla<Type>Data extends foundry.abstract.TypeDataModel` subclass with a `defineSchema()`.
3. `module/data/model-type-keys.mjs` — add the key to `ITEM_DATA_MODEL_TYPE_KEYS`.
4. `module/data/registry.mjs` — import the new class and add it to `ITEM_DATA_MODELS`.
5. Add a `module/sheets/item/item-<type>-sheet.mjs` subclass extending `SlaItemSheet`, setting `static useTwoTabs`/`static useCataloguePart`, and overriding `_prepareTypeContext(context)` for any type-specific fields the partial needs (see `item-weapon-sheet.mjs` for an example). Register it in `module/sla-industries.mjs` via `foundry.documents.collections.Items.registerSheet('sla-industries', <SheetClass>, { types: ['<type>'], makeDefault: true })`, and add both statics + the registration to `EXPECTED` in `tests/unit/item-sheet-registration.test.mjs`.
6. Add the Handlebars partial under `templates/item/` and list it in `module/helpers/templates.mjs`.
7. If the type needs drop-linking behaviour (like weapon→magazine), extend `module/helpers/drop-handlers.mjs`.
8. Add a unit test in `tests/unit/` for any new pure logic.

### Add a new hook

1. Add the `Hooks.on(...)`/`Hooks.once(...)` registration in `module/sla-industries.mjs` (or a dedicated helper file under `module/helpers/` for chat-specific hooks, following the `chat.mjs` pattern).
2. Document the hook in the **Hooks Used** table above (event name, file, purpose).
3. If the hook drives derived data or pure logic, extract that logic into a testable pure function and cover it in `tests/unit/`.

### Add a new `game.sla` public API function

1. Implement the function in the relevant helper module (e.g. `module/helpers/sla-hotbar.mjs`).
2. Register it on the `game.sla` object during the `init` hook in `module/sla-industries.mjs`.
3. Document it in [.docs/API.md](API.md), following that file's existing entry template (Added in /
   Signature / Parameters / Returns / Behavior / Errors / Example / Source).
4. Add a unit test in `tests/unit/` if the function contains non-trivial logic.

### Add a new migration step

See **Adding a new migration step** under Migration System above.

---

## Coding Conventions

- **Application V2 only:** All new sheets and dialogs use `ApplicationV2` + `HandlebarsApplicationMixin`. No `Dialog`, no jQuery-based V1 sheets.
- **Dialog flavors:** every roll/confirm dialog (`SlaSimpleContentDialog`, `LuckDialog`, `XPDialog`) shares one visual
  shell (`.sla-dialog-window.dialog` in `src/scss/components/_dialog.scss`) and carries a `flavor-<name>` class —
  `action` (Attack/Throw/Reload, orange), `confirm` (neutral yes/no, blue), `danger` (destructive confirms, red), or
  `resource` (Luck/XP spend, green) — that drives `--sla-dialog-accent`, the header icon (`DIALOG_FLAVOR_ICONS` in
  `module/apps/sla-simple-dialog.mjs`), and the `.sla-dialog-btn--primary` button color. `SlaSimpleContentDialog`
  takes `flavor` as a constructor option (default `'action'`); `LuckDialog`/`XPDialog` are always `resource`. Reuse
  the shared `.sla-dialog-row`/`.sla-dialog-btn`/`.sla-dialog-checks` classes for a new dialog's body instead of
  inline `style="..."` attributes. Dialog templates (`tests/unit/dialog-templates.test.mjs`) have **no inline styles and
  no hard-coded text** (strings live under `SLA.AttackDialog.*`, `SLA.XPDialog.*`, `SLA.Dialog.*` in `en.json`),
  group controls in `<fieldset class="sla-panel sla-dialog-panel"><legend class="sla-header-bar-small">`, and name every
  control by wrapping it in its `<label>` (no ids, so two dialogs can be open) or with `aria-label`. Show a rule effect as
  `<span class="sla-dialog-mod">`. Toggle visibility with the `hidden` attribute (dialog CSS honours it), never
  `style.display`. `SlaSimpleContentDialog` shows Cancel by default (`showCancel: false` only when the window close
  control must be the sole exit), picks the primary-button icon from `DIALOG_ACTION_ICONS`, and, like `LuckDialog` and
  `XPDialog`, uses `helpers/dialog-keyboard.mjs` to focus the first field on first render and restore focus on close.
- **Chat cards:** every card is `.sla-chat-card` plus a state modifier (`is-success`, `is-fail`, `is-warn`,
  `is-heal`) that sets `--sla-chat-accent` (see `src/scss/components/_chat.scss`). Templates under
  `templates/chat/` carry **no `style=` attributes and no hex colours** (`tests/unit/chat-templates.test.mjs`
  fails otherwise). Roll code passes a state flag (`outcome: 'success' | 'fail' | 'warn'`; skill dice carry
  `isHit`), never a colour string. Buttons use `.sla-chat-btn` plus one variant (`--primary`, `--damage`,
  `--heal`, `--danger`, `--success`, `--info`, `--ebb`, `--ghost`, `--chip`); keep one solid action per card
  state. Inline emphasis in generated HTML uses `.sla-text-success|warning|danger|info`. Theme tokens
  (`--sla-text-muted`, `--sla-text-dim`, `--sla-heal*`, `--sla-ebb*`, `--sla-warning`, `--sla-focus-ring`) live in
  `src/scss/global/_variables.scss`. The roll total is a `<button class="roll-toggle" aria-expanded>`;
  `onToggleRoll` keeps `aria-expanded` in sync. Icon colour coding uses the same tokens, and colour is never
  the only signal (every icon keeps its glyph and name).
- **Actor sheet icons** (`src/scss/sheets/actor/_icons.scss`, loaded after `_density`): the sheet stays icon-first, so
  meaning comes from one tone per verb/state using the shared `--sla-*` tokens (Attack accent, Damage danger,
  Reload info/warning, equipped success, Ebb purple, Critical danger). Colour is never the only signal: every icon
  keeps a distinct glyph (carry state = `fa-warehouse` owned / `fa-suitcase` carried / `fa-check-circle` equipped; weapon-type = `fa-gun`/
  `fa-hand-fist`, Attack = `fa-crosshairs`), an `aria-label` on its control, and `aria-hidden` on the `<i>`
  (`tests/unit/actor-icon-templates.test.mjs`). Purple is reserved for Ebb. Resting icons use `--sla-text-muted`/
  `--sla-text-dim`, not raw greys below 3:1.
- **Keyboard access for sheet icon actions:** actor-sheet actions are `<a>`/SVG controls handled by one delegated
  `click` listener (`handleSheetClick`). `module/helpers/action-keyboard.mjs` makes them operable without changing
  that handler: `makeSheetActionsKeyboardOperable(root)` (called from `SlaActorSheet#_onRender`) adds
  `tabindex="0"`, `role="button"` and a name fallback to every control matching `SHEET_ACTION_SELECTOR` that is not
  natively activatable, and `bindSheetActionKeyboard` turns Enter/Space into a real `click`. After a keyboard
  activation the next render restores focus to the same control (keyed by action class, item id and identity
  attributes). **When you add a new clickable sheet control, add its selector to `SHEET_ACTION_PARTS`** (or use a real
  `<button>`); derived read-only indicators (e.g. `.condition-automatic`) must stay out of it.
- **Actor sheet text labels** (`src/scss/sheets/actor/_labels.scss`, loaded last): three roles. _Field label_ =
  accent text (`--sla-accent-text`, or `--sla-threat-accent-text` on `.threat-sheet`; never the frame accent
  `--sla-accent` for small text), _meta text_ (hints, empty states, column heads, base-value captions) =
  `--sla-text-muted`, _badge_ = no smaller than `--sla-text-label-min` (11px). Visible text in
  `templates/actor/**` must come from `lang/en.json` (`SLA.Label.*` for sheet labels), abbreviations use
  `<abbr title="{{localize ...}}">`, and every `<input>` needs an `aria-label` (or a wrapping `<label>`/`for`+`id`;
  avoid fixed ids, which collide when two sheets are open). Both rules are enforced by
  `tests/unit/actor-label-templates.test.mjs`. Only `en.json` was extended: other languages fall back to English.
- **Contrast is measured, not eyeballed.** `tests/e2e/regression-contrast.spec.js` computes the WCAG ratio of every
  visible piece of text (4.5:1, or 3:1 for large text) on the Operative, NPC and vehicle sheets, in the Combat HUD,
  in the attack and Ebb cast dialogs and on the chat cards, in both themes. Any text colour that comes from a
  saturated fill colour (`--sla-accent`, `--sla-danger`, `--sla-chat-accent`) must use its `-text` variant
  (`--sla-accent-text`, `--sla-danger-text`, `--sla-chat-accent-text`); the fill colour is for frames, fills and
  borders. The spec skips the Edit/Play switch labels (they sit on a thumb that is not an ancestor) and checks them in
  its own test.
- **Item sheet labels and text** (`src/scss/sheets/item/_labels.scss`, loaded after the themes): type themes tint
  text with `--sla-type-accent`, but a theme must not dim labels with `opacity` (that put them under 4.5:1); use a
  token, not a lower opacity. Meta text (drop hints, empty states, separators) uses `--sla-text-muted`. Label/field
  pairing in item partials is `<label for="sla-{{item.id}}-system-<field>">` with a matching `id` on the control: the
  item id keeps ids unique when several item sheets are open; controls with no adjacent label (min/max pairs, firing
  modes, resistance) take a localized `aria-label`. Icon-only buttons need `aria-label` plus `title`, icons need
  `aria-hidden`. All enforced by `tests/unit/item-templates.test.mjs`. The portrait (`img[data-edit]`) is made
  keyboard-operable by `helpers/action-keyboard.mjs`, like the actor sheet actions.
- **Game Clock** (`module/apps/game-clock.mjs`, `templates/dialogs/game-clock.hbs`): the date and time share one
  `role="status" aria-live="polite" aria-atomic="true"` region (`.sla-clock-reading`), because `#followClock()` updates
  both in place and a live region only announces changes inside it. Error handling goes through `#showError`, which
  uses `fieldForClockError` (`helpers/game-clock-pure.mjs`) to mark the offending input `aria-invalid` and focus it, so a
  new error code from `worldTimeFromFields` must be added to that map (a unit test enforces it). Ids in the template are
  fixed (`sla-clock-error`, `sla-clock-advance-label`, `sla-clock-rewind-label`) because only one clock window can exist. Preset buttons show `short` text (`SLA.GameClock.Short.*`, e.g. `+10m`) and carry the full wording (`SLA.GameClock.Advance.*` / `Rewind.*`) in `aria-label` and `title`; add a `Short` key whenever a preset is added. Row captions are icons whose words are visually hidden (`.sla-clock-sr`).
- **World settings** are defined once in `module/settings-definitions.mjs` (key, topic group, type, default) and
  registered by `registerWorldSettings()` in `sla-industries.mjs`. **Adding a setting:** add a row in its topic group,
  add `SLA.Settings.<key>.name` / `.hint` (and `.choice.<value>` for a choice) to `lang/en.json`, add its
  `### <name>` section with a `**Key:**` line to `.docs/WORLD_SETTINGS.md`, and if it must react to a change add a
  handler in `SETTING_CHANGE_HANDLERS`. `tests/unit/settings-definitions.test.mjs` fails if any of those is missing.
  Names state the effect and do not start with "Enable"; hints lead with what the setting does and what turning it
  off does (no "When enabled / When disabled" boilerplate). Never rename a key: worlds store values under it.
- **Notifications:** show every toast with `notify.info|warn|error('SLA.Notify.<Area>.<Name>', { placeholders })` from
  `module/helpers/notify.mjs`, never `ui.notifications` directly and never literal text. Add the message to
  `lang/en.json`. Level: `info` confirms something that happened, `warn` means the action was not done and the user can
  fix it (rules block it, no permission, nothing selected), `error` is for an unexpected failure (also
  `console.error` the details). Wording: sentence case, ends with a full stop, says what happened and what to do, no
  "SLA |" prefix and no "see the console". The unit test `tests/unit/notify.test.mjs` enforces all of this and checks
  that every `{placeholder}` is supplied. Dynamic keys (`SLA.Notify.Unequipped.<n>`, `SLA.GameClock.Error.<code>`,
  the undo reasons) must have all their variants in the language file.
- **Chat message text:** build every phrase that ends up in a chat card (outcome lines, notes, flavor, roll modifier
  labels, the dice breakdown) with `t('SLA.Chat.<Group>.<Name>', { placeholders })` from
  `module/helpers/chat/text.mjs`, never as an English literal, and pass every name that came from the world (actors,
  items, targets) through `esc()` first: the chat templates print notes, flavor and effect text with `{{{ }}}`, so an
  unescaped name is an HTML injection. `strong()` and `tone()` add the shared `sla-text-*` emphasis. `t()` returns the
  key when there is no Foundry, so pure helpers still run in unit tests; tests that assert text import
  `tests/unit/support/i18n.mjs`, which serves the real English strings. Label/value pairs in a card are
  `<dl class="sla-chat-facts">`. Message content is built when the message is created, so it is in the roller's language
  and existing messages keep their text. `tests/unit/chat-text.test.mjs` enforces the keys, the no-literal rule and the
  escaping.
- **No jQuery in new code:** Event delegation uses native DOM (`closest`, `addEventListener`). `AbortController` is used for `_onRender` cleanup.
- **Active Effects targeting:** Target `system.stats.<key>.bonus` (mode Add), never `.value`, so base stats are not overwritten by effects.
- **Foundry v14 constants:** Use `CONST.ACTIVE_EFFECT_CHANGE_TYPES` (not deprecated `ACTIVE_EFFECT_MODES`).
- **Circular dependencies:** Sheet classes are loaded via dynamic `import()` in `sla-hotbar.mjs` to break the `actor-sheet → sla-hotbar → actor-npc-sheet → actor-sheet` cycle.
- **Prettify:** All new code must pass Prettier (`npm run format:check`). Run `npm run format` before committing. Handlebars templates under `templates/` are excluded.
