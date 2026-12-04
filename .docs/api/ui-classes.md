# API: ui-classes

openCombatHud / toggleCombatHud, SlaActor / SlaItem. Index: [API.md](../API.md).

## `game.sla.openCombatHud(actorOrUuid?)` / `game.sla.toggleCombatHud()`

**Added in:** Unreleased

**Signature:** `openCombatHud(actorOrUuid?: Actor | string): Promise<SlaCombatHud | null>`; `toggleCombatHud(): Promise<SlaCombatHud | null>`

### Behavior

Opens (or toggles) the **Combat HUD** (`module/apps/combat-hud.mjs`), a docked panel that runs a combatant's turn without opening its sheet: HP, wounds and conditions, one-click stat and initiative rolls, the weapon/armor loadout and a collapsible skill list. Passing an actor (or its UUID) pins the HUD to it; with no argument it follows **pin → the one selected token → the active combatant → last shown** (`resolveHudActorId` in `combat-hud-pure.mjs`). Controls reuse the sheet's own actions through `createEphemeralSlaSheet`, so attack gates, ammo and reloads match the full sheet.

### Errors

The HUD is opt-in. When the per-user client setting `enableCombatHud` ("Use the Combat HUD") is off, both functions show a warning and return `null`.

**Source:** `module/apps/combat-hud.mjs`, `module/helpers/sla-hotbar.mjs`

---

## `game.sla.SlaActor` / `game.sla.SlaItem`

**Added in:** 2.0.0

The registered `Actor`/`Item` document classes (`CONFIG.Actor.documentClass` /
`CONFIG.Item.documentClass`). Legacy names `BoilerplateActor`/`BoilerplateItem` remain on
`game.boilerplate` and as module export aliases for backward compatibility.

**Source:** `module/sla-industries.mjs`
