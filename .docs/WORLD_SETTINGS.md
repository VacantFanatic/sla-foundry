# SLA Industries: World Settings Reference

All settings are under **Game Settings → System Settings** and are scoped to **world** (GM only), except the per-user client settings under [Roll Visibility](#roll-visibility-per-user-client-settings).

---

Settings are grouped by topic below, in the order Foundry lists them. Each heading is the setting's name as it appears in the settings window (it comes from the language file under `SLA.Settings.<key>.name`); the **Key** is what macros and worlds store, and it never changes.

---

## Combat

### Limit movement to once per turn

**Key:** `enableCombatMovementLock` | **Default:** on

When enabled, the active combatant can move **once per turn**. A second movement attempt is blocked with a warning. Undoing movement (Ctrl+Z) clears the lock so the combatant can move again. Disable this setting to allow multiple movement updates per turn (e.g. for fast narrative play or vehicles).

**How it works:** A move sets a `movementUsed` flag and a `movementTurn` (round and turn) flag on the combatant, so every client sees it and a reload does not lift the lock. A flag from an earlier turn does not lock the current one. The active GM clears the flags when the turn changes (`updateCombat`), and undoing the move clears them too.

---

### Wounds reduce dice rolls

**Key:** `enableAutomaticWoundPenalties` | **Default:** on

Applies wound count as a negative modifier to all dice rolls. Each wound reduces the effective skill dice pool. Disable to track wounds visually without mechanical penalty (useful for simple NPC encounters or narrative scenes).

---

### Track wounds on NPCs

**Key:** `enableNPCWoundTracking` | **Default:** on

When enabled, Threat/NPC actor sheets display wound location checkboxes and the system applies wound logic (bleeding, critical, etc.) to NPCs. When disabled:

- The wounds section is hidden on NPC sheets.
- The **Inflict Wound** button is hidden on weapon chat cards when the target is an NPC (the +Damage button remains).

---

### Seconds per combat round

**Key:** `secondsPerRound` | **Default:** 5

How much game time one combat round lasts (5 seconds in SLA Industries; change it if your table differs). It is mirrored into Foundry's `CONFIG.time.roundTime`, which does two things:

- Each new combat round advances the **game clock** by this many seconds, so a long fight can run out a "2 hours" effect.
- An effect with a duration in **rounds** (a drug set to `3 rounds`) counts down on the clock when its owner is not in a running combat, instead of only inside one.

Set it to `0` to keep combat and the clock separate. Outside combat a rounds-based effect then has no way to convert rounds to time, so it ends the next time the game clock moves. Existing worlds start advancing the clock by this setting's value after upgrading; set it to `0` to opt out. See also [item_setup.md](item_setup.md) for how item durations are written.

---

### Limit equipped weapons to hands

**Key:** `enforceHandLimit` | **Default:** on

A character can have **two one-handed weapons** (a pistol and a knife) or **one two-handed weapon** Equipped, never more than their hands allow. Each weapon's **Hands** field (one- or two-handed) is on the weapon sheet, and the character's **Hands** (2 by default, editable on the Inventory tab) is the limit. Equipping past it is blocked with a warning, from every path (sheet toggle, drop, macro). A weapon created already Equipped with no free hands is added Carried instead. **Natural weapons** (Punch/Kick, Teeth/Claws, or any weapon marked **Natural weapon**) never use a hand. Only characters are limited; NPCs and vehicles are not. Turn it off to allow any number of equipped weapons.

---

### Automatic dual wielding

**Key:** `enableAutomaticDualWielding` | **Default:** on

Dual wielding fires two weapons as one action. The rulebook penalty is **-2 to all dice on both rolls** against the same target and **-4** against different targets. With this on, the attack dialog preselects "same target" when the attacker and a second equipped weapon both use the **Pistol** skill, and the dropdown shows the penalty for that character (an **Ambidextrous** trait reduces it to **0 / -2**). Dual wielding is refused for non-Pistol weapons, and with suppressive fire or aiming. Turn it off to get the plain dropdown (-2 / -4, nothing preselected, no Ambidextrous reduction, no restrictions) and apply the rules by hand.

---

## Ranged attacks and ammo

### Require a target to attack

**Key:** `enableTargetRequiredFeatures` | **Default:** on

When enabled, ranged attacks require a token target. The system calculates range, applies long-range penalties, and gates attack options on target selection. When disabled, attacks can be made without a target and range calculations are skipped — useful for narrative rolls or theater-of-the-mind play.

---

### Apply the long range penalty

**Key:** `enableLongRangeFeature` | **Default:** on

When enabled, ranged attacks at targets **beyond half** the weapon's maximum range apply a **−1 Skill Die** penalty. Disable for simplified range handling.

---

### Use ammo automatically

**Key:** `enableAutomaticAmmoConsumption` | **Default:** on

When enabled, the system reduces weapon ammo automatically on each ranged attack based on the selected firing mode's `rounds` value. Disable to track ammo manually.

---

### Enforce low-ammo rules

**Key:** `enableLowAmmoValidation` | **Default:** on

When enabled:

- Prevents firing high-ammo-cost firing modes when current ammo is insufficient.
- Applies a **−2 Damage** penalty when firing the lowest available mode on a near-empty clip (some rounds left, but fewer than the mode needs).

Disable to remove these restrictions (ammo tracking must still be on for the penalty to apply).

A clip with **0 rounds** always blocks a ranged attack, regardless of this setting — reload first.

---

## Explosives

### Automate explosive throws

**Key:** `enableExplosiveThrowAutomation` | **Default:** on

When enabled, explosive throws:

1. Prompt the GM/player to click a canvas aim point.
2. Check the throw path for wall collisions and clamp to the nearest wall hit.
3. Apply random deviation scaled to throw distance.
4. Check the deviation path for wall collisions.
5. Display a live dashed preview before confirming placement.
6. Place two blast **Region** templates (kill zone and max blast) at the detonation point.

When disabled, the throw still rolls dice and decrements quantity, but placement is handled manually.

---

### Who sees blast areas

**Key:** `blastRegionVisibility` | **Default:** `observer`

Controls who sees the blast `Region` documents created by explosive automation.

| Option     | Who sees it                    |
| ---------- | ------------------------------ |
| `observer` | Owners and GM only             |
| `always`   | Any user who can see the scene |

The `always` option (shown as **Everyone who can see the scene**) aligns with Foundry v14.360+ measured-template visibility behavior. Use it for player-visible blast zones in open combat.

---

## Content and data

### Training packages compendium

**Key:** `packagesCompendiumId` | **Default:** empty

The compendium opened when you click the **Training Package** field on an actor sheet. Leave it empty to use the system's own packages compendium.

System-owned compendiums are replaced on every update, so keep your own packages in a **world** compendium: Compendium tab → **Create Compendium** (type **Item**), add your package items to it, then enter its ID here, for example `world.packages`. World compendiums live in your world folder and are never overwritten by system updates.

If the ID does not exist, or the compendium is not an Item compendium, the GM gets a warning when the setting is saved, and clicking the Training Package field shows a warning instead of opening a compendium (it does not fall back to the system packages), so fix or clear the ID.

---

### Back up before migration

**Key:** `enableMigrationWorldBackup` | **Default:** on

When the system detects that world data needs to be migrated to a newer version, the active GM's browser automatically downloads a JSON snapshot of the world (actors, items, scenes, journal entries, macros, playlists, roll tables, combats, folders, users, and cards). Chat messages and fog exploration are excluded to keep the file smaller.

Disable only if the download is problematic (e.g. very large worlds where the browser download hangs). The migration will still run; you lose the safety net of the backup file.

The backup file name format is:

```
sla-migration-backup_<world-id>_<timestamp>.json
```

---

## Money

### Automatic debt repayment

**Key:** `moneyDebtAutoPay` | **Default:** on

When on, every **credit** earning written to a character's money ledger (BPN payouts, GM-added earnings) has the Debt percentage deducted automatically: the ledger records the earning and a separate debt-payment line for the deducted share, and only the rest is deposited. A character with the Debt trait at rank 2 (20%) who earns 75 credits receives 60. Earnings in **unis** (cash) are always deposited in full. Purchases, adjustments and reversals never trigger a deduction.

The **Debt field** on the character sheet is not an amount owed: it is the percentage of income deducted (0 to 30%) and is worked out from the rank of the Debt trait, so it is read-only. There is no balance that runs out; the trait is removed by hand when the character is free of it.

Turn off for tables that manage debt by hand: earnings are deposited in full and any payment is recorded as a manual "pay debt" ledger entry. The ledger window has a toggle for this setting; character sheets show it read-only. It applies to every character.

---

### Manage SCL manually

**Key:** `sclManual` | **Default:** off

Off: a character's SCL is shown read-only on the sheet, completing a BPN advances each payee's SCL by the BPN's SCL award, and only the GM can override it (click the value). On: BPN payouts never touch SCL and anyone who can edit the character may type any valid SCL (`10`, `10.4`, `9A.2`, `1`) on the sheet. Invalid values are rejected either way.

---

### Debt repayment per rank (%)

**Key:** `moneyDebtPercentPerRank` | **Default:** 10

The share of each credit earning deducted per rank of the Debt trait, and the value shown in the Debt field. With the default, rank 1 deducts 10%, rank 2 20% and rank 3 30%.

---

## Combat HUD (per-user client settings)

These settings are scoped to **client** (each user sets their own, in **Game Settings → System Settings**) and are not world settings.

### Use the Combat HUD

**Key:** `enableCombatHud` | **Default:** off

Turns on the **Combat HUD**: one docked window showing the active combatant's HP, wounds, conditions, quick stat rolls, and weapons with Attack / Damage / Reload / Equip. It follows the turn order, switches to a single selected token, and has a pin button to lock it to one actor. While this is off there is no crosshairs button in the combat tracker header, **Shift+H** does nothing, and `game.sla.openCombatHud()` / `toggleCombatHud()` only show a notice. Turning it off closes an open HUD; the tracker button appears or disappears at once.

### Open Combat HUD when combat starts

**Key:** `combatHudAutoOpen` | **Default:** on

GM only, and only while **Use the Combat HUD** is on. When an encounter begins (round 1), opens the HUD. Turn this off if you prefer to open it yourself, via the crosshairs button in the combat tracker header or **Shift+H** (rebindable under **Configure Controls**).

---

## Appearance (per-user client settings)

This setting is scoped to **client** (each user sets their own, in **Game Settings → System Settings**) and is not a world setting.

### Sheet and chat theme

**Key:** `uiTheme` | **Default:** `original`

Picks the look of SLA sheets, dialogs, chat cards and the Combat HUD for you only. **Original** is the classic look and changes nothing. **New** adds the class `sla-theme-new` to `<body>`, and the overrides in `src/scss/global/_theme-new.scss` are scoped under it. It switches at once, with no reload. An unknown stored value is treated as Original.

---

## Roll Visibility (per-user client settings)

These settings are scoped to **client** (each user sets their own, in **Game Settings → System Settings**) and are not world settings.

### Who sees each roll

| Choice in the dialog              | Foundry name    | Roller sees it | GM sees it | Other players see it | GM badge                    |
| --------------------------------- | --------------- | -------------- | ---------- | -------------------- | --------------------------- |
| Everyone sees it                  | Public Roll     | yes            | yes        | yes                  | none                        |
| GM and me (players do not see it) | Private GM Roll | yes            | yes        | no                   | GM and roller               |
| GM only (I do not see the result) | Blind GM Roll   | no             | yes        | no                   | GM only — roller cannot see |
| Only me                           | Self Roll       | yes            | no         | no                   | Only roller (GM rolls only) |

The difference between the two GM choices is whether the roller sees their own result. Use _GM and me_ for a secret roll you still want to read, and _GM only_ when the GM should rule on a result you must not see. A player who rolls GM only sees "Blind roll — result hidden" on their own card.

### Show roll visibility in stat and skill roll dialogs

**Key:** `askRollVisibility` | **Default:** on

Clicking a stat or skill roll on a sheet opens a pre-roll dialog with a Situational Modifier and, with this setting on, a **Roll Visibility** select (see [Who sees each roll](#who-sees-each-roll)), preselected to the chat bar's current mode. **Alt-click** a stat or skill roll to preselect _GM only_. Turning this setting off removes the select (the dialog and its modifier stay) and the roll uses the default visibility. Hotbar macros open the same dialog. Weapon, explosive and Ebb dialogs always carry a **Roll Visibility** select.

### Hide Dice So Nice dice on rolls you cannot see

**Key:** `hideDiceForHiddenRolls` | **Default:** on

Only matters with the optional **Dice So Nice** module. When on, the system listens for Dice So Nice's `diceSoNiceRollStart` hook and sets `context.blind` on your screen for any roll you are not allowed to see: blind rolls (unless you are a GM), and GM-only or self rolls that were not sent to you. It never un-blinds a roll Dice So Nice already blinded. Turn it off if Dice So Nice already hides those dice for you. The system does **not** change the dice faces to "?"; Dice So Nice documents no way to do that.

### Blind GM Roll toggle

**Key:** `blindRollToggle` | **Default:** off | not listed in the settings window

The **Blind** button in the character and NPC sheet header turns it on and off. While on, every roll that does not ask for a specific visibility (sheet, hotbar, dialogs, toxicant tests) is blind, and dialogs preselect Blind. A roll or dialog that chooses a visibility explicitly wins. The roller of a blind roll sees "Blind roll — result hidden"; the GM sees the result and a badge on non-public cards saying who else can see it. As in core Foundry, the hiding is client-side.

---
