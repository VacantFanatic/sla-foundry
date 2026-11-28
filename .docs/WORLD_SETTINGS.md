# SLA Industries: World Settings Reference

All settings are under **Game Settings → System Settings** and are scoped to **world** (GM only).

---

Settings are grouped by topic below, in the order Foundry lists them. Each heading is the setting's name as it appears in the settings window (it comes from the language file under `SLA.Settings.<key>.name`); the **Key** is what macros and worlds store, and it never changes.

---

## Combat

### Limit movement to once per turn

**Key:** `enableCombatMovementLock` | **Default:** on

When enabled, the active combatant can move **once per turn**. A second movement attempt is blocked with a warning. Undoing movement (Ctrl+Z) clears the lock so the combatant can move again. Disable this setting to allow multiple movement updates per turn (e.g. for fast narrative play or vehicles).

**How it works:** The system tracks movement state in memory per `combatId:combatantId`. State resets at the start of each new turn via the `updateCombat` hook.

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
