# `game.sla` Public API Reference

Registered on the `game` object during Foundry's `init` hook (`module/sla-industries.mjs`).
Available to macros, hotbar scripts, and external module integrations.

## Stability

Follows this project's [Semantic Versioning](https://semver.org/) policy (see
[.docs/RELEASE.md](RELEASE.md)): a MINOR release only adds members or optional parameters; a
function is never removed or given an incompatible signature change without a MAJOR release.
Check for a member before calling it if you support older installed versions:

```js
if (game.sla?.reloadWeapon) {
    await game.sla.reloadWeapon(weaponUuid);
}
```

## Index

| Member                                                                                                      | Kind     | Added in   | Summary                                                                     |
| ----------------------------------------------------------------------------------------------------------- | -------- | ---------- | --------------------------------------------------------------------------- |
| [`rollOwnedItem(itemUuid)`](#gaslarollowneditemitemuuid)                                                    | Function | 2.0.0      | Roll/use an owned item the same way its sheet control would                 |
| [`addActorItemToHotbar(item)`](#gaslaaddactoritemtohotbaritem)                                              | Function | 2.0.0      | Create/reuse a hotbar macro for an embedded item                            |
| [`canTokenMoveThisTurn(tokenLike)`](#gaslacantokenmovethisturntokenlike)                                    | Function | 2.4.3¹     | Check the per-turn movement lock                                            |
| [`reloadWeapon(weaponUuid)`](#gaslareloadweaponweaponuuid)                                                  | Function | 2.13.0     | Reload a weapon the same way its sheet control would                        |
| [`toggleItemEquipped(itemUuid)`](#gaslatoggleitemequippeditemuuid)                                          | Function | 2.13.0     | Toggle an item's equipped state the same way its sheet control would        |
| [`advanceTime(seconds)`](#gaslaadvancetimeseconds)                                                          | Function | 2.15.0     | GM only: advance or rewind the world clock                                  |
| [`setDate(fields)`](#gaslasetdatefields)                                                                    | Function | 2.15.0     | GM only: set the world clock to an exact date and time                      |
| [`openGameClock()`](#gaslaopengameclock)                                                                    | Function | 2.15.0     | GM only: open the game-clock window                                         |
| [`openCombatHud(actorOrUuid?)` / `toggleCombatHud()`](#gaslaopencombathudactororuuid--gaslatogglecombathud) | Function | Unreleased | Open or toggle the GM Combat HUD (needs the **Use the Combat HUD** setting) |
| [`SlaActor` / `SlaItem`](#gaslaslaactor--gaslaslaitem)                                                      | Class    | 2.0.0      | Registered `Actor`/`Item` document classes                                  |

¹ Version of the Combat Movement Lock feature per `CHANGELOG.md`; this repo's shallow clone history
doesn't confirm the exact commit that first exposed it on `game.sla` specifically — verify against
full project history before treating this as authoritative.

---

## `game.sla.rollOwnedItem(itemUuid)`

**Added in:** 2.0.0

**Signature:** `rollOwnedItem(itemUuid: string): Promise<void>`

### Parameters

| Name       | Type     | Required | Description                                                    |
| ---------- | -------- | -------- | -------------------------------------------------------------- |
| `itemUuid` | `string` | Yes      | Full UUID of an actor-embedded item, e.g. `Actor.xxx.Item.yyy` |

### Returns

`Promise<void>` — resolves once the action completes (a roll, a dialog opening, a dose consumed,
etc.). Does not report success/failure; see **Errors**.

### Behavior by item type

| Type         | Action                                               |
| ------------ | ---------------------------------------------------- |
| `weapon`     | Opens the weapon attack dialog                       |
| `explosive`  | Opens the explosive throw dialog                     |
| `ebbFormula` | Rolls the formula and spends flux                    |
| `drug`       | Consumes one dose, applies its instant HP/wound heal |
| `skill`      | Executes the skill roll flow                         |
| Any other    | Opens the item sheet                                 |

### Errors

Never throws. Invalid input, a missing item, an item not on an actor, or an item you don't own
each produce a `ui.notifications.warn(...)` and the promise resolves with no further action.

### Example

```js
await game.sla.rollOwnedItem('Actor.abc123.Item.def456');
```

**Source:** `module/helpers/sla-hotbar.mjs`

---

## `game.sla.addActorItemToHotbar(item)`

**Added in:** 2.0.0

**Signature:** `addActorItemToHotbar(item: Item): Promise<void>`

### Parameters

| Name   | Type   | Required | Description                                         |
| ------ | ------ | -------- | --------------------------------------------------- |
| `item` | `Item` | Yes      | An actor-embedded item document (not a UUID string) |

### Returns

`Promise<void>`.

### Behavior

Creates a script macro (or reuses an existing one for the same item) that calls
`game.sla.rollOwnedItem(item.uuid)`, and assigns it to the first free hotbar slot.

### Errors

Never throws. Warns via `ui.notifications` and does nothing if the hotbar is full.

### Example

```js
await game.sla.addActorItemToHotbar(someOwnedItem);
```

**Source:** `module/helpers/sla-hotbar.mjs`

---

## `game.sla.canTokenMoveThisTurn(tokenLike)`

**Added in:** 2.4.3¹ (see index footnote)

**Signature:** `canTokenMoveThisTurn(tokenLike: Token | TokenDocument): boolean`

### Parameters

| Name        | Type                     | Required | Description        |
| ----------- | ------------------------ | -------- | ------------------ |
| `tokenLike` | `Token \| TokenDocument` | Yes      | The token to check |

### Returns

`boolean` — `true` if the token may move this turn.

### Behavior

Respects the **Limit movement to once per turn** world setting and the per-turn movement state tracked
for the current combat. Always returns `true` when the setting is off or no combat is active.

### Example

```js
if (game.sla.canTokenMoveThisTurn(token)) {
    // allow the move
}
```

**Source:** `module/sla-industries.mjs`

---

## `game.sla.reloadWeapon(weaponUuid)`

**Added in:** 2.13.0

**Signature:** `reloadWeapon(weaponUuid: string): Promise<boolean>`

### Parameters

| Name         | Type     | Required | Description                                                           |
| ------------ | -------- | -------- | --------------------------------------------------------------------- |
| `weaponUuid` | `string` | Yes      | Full UUID of an actor-embedded weapon item, e.g. `Actor.xxx.Item.yyy` |

### Returns

`Promise<boolean>` — `true` if a clip was found and consumed, `false` otherwise.

### Behavior

Executes the same action as clicking a weapon's Reload button on an actor sheet, without requiring
a rendered sheet. Magazine matching is name-based (`system.linkedWeapon` stores the weapon's
`.name`), same as the sheet's Reload button — renaming a weapon breaks existing magazine links
either way.

| Candidates found                      | Result                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exactly one linked, in-stock magazine | Reloads automatically                                                                                                                                                                                                                                                                        |
| Zero                                  | Warns, returns `false`                                                                                                                                                                                                                                                                       |
| More than one                         | **Prompts** with the same ammo-selection dialog the sheet's Reload button uses (a Foundry Application window, not tied to any sheet being open). Resolves once the dialog closes: `true` if a magazine was picked and consumed, `false` if the dialog was cancelled/closed without a choice. |

### Errors

Never throws. Returns `false` (with a `ui.notifications.warn`) for: an invalid/malformed UUID, a
UUID that doesn't resolve to an item, an item not on an actor, an item you don't own, an item that
isn't a `weapon`, or zero matching magazines. When more than one magazine matches, the promise
still resolves `false` if the ammo-selection dialog is dismissed without a choice — this is not an
error, just a declined prompt.

### Example

```js
const reloaded = await game.sla.reloadWeapon(weapon.uuid);
if (!reloaded) {
    // no matching magazine, or the ammo-selection dialog was dismissed without a choice
}
```

**Source:** `module/helpers/sla-hotbar.mjs`, `module/sheets/actor/reload.mjs`

---

## `game.sla.toggleItemEquipped(itemUuid)`

**Added in:** 2.13.0

**Signature:** `toggleItemEquipped(itemUuid: string): Promise<boolean | undefined>`

### Parameters

| Name       | Type     | Required | Description                                                    |
| ---------- | -------- | -------- | -------------------------------------------------------------- |
| `itemUuid` | `string` | Yes      | Full UUID of an actor-embedded item, e.g. `Actor.xxx.Item.yyy` |

### Returns

`Promise<boolean | undefined>` — the item's new `equipped` state on success, or `undefined` if the
toggle could not be performed.

### Behavior

Executes the same action as clicking an item's equip/holster toggle on an actor sheet, without
requiring a rendered sheet. Only applies to item types that have that toggle on the sheet:
`weapon`, `armor`, and `item` (Gear). Syncs the item's embedded Active Effects onto the actor to
match the new state (applied while equipped, removed when unequipped). Equipping sets the item's
`system.carryState` to `equipped`; unequipping sets it to `carried`. Equipping a weapon that would
exceed the character's hands (see the `enforceHandLimit` world setting) is refused with a warning, and
the returned `equipped` state is then `false`. See also `item.setCarryState('owned' | 'carried' |
'equipped')` in [DEVELOPER.md](DEVELOPER.md#item-carry-states-hands-and-dual-wielding).

### Errors

Never throws. Returns `undefined` (with a `ui.notifications.warn`) for: an invalid/malformed UUID,
a UUID that doesn't resolve to an item, an item not on an actor, an item you don't own, or an item
type other than `weapon`/`armor`/`item`.

### Example

```js
const nowEquipped = await game.sla.toggleItemEquipped(gear.uuid);
```

**Source:** `module/helpers/sla-hotbar.mjs`, `module/documents/item.mjs`

---

## `game.sla.advanceTime(seconds)`

**Added in:** 2.15.0

**Signature:** `advanceTime(seconds: number): Promise<number | null>`

### Parameters

| Name      | Type     | Required | Description                                                   |
| --------- | -------- | -------- | ------------------------------------------------------------- |
| `seconds` | `number` | Yes      | Seconds to advance the world clock by; negative to rewind it. |

### Returns

`Promise<number | null>` — the new world time in seconds, or `null` if nothing was changed.

### Behavior

Moves Foundry's world clock (`game.time.worldTime`) the same way the game-clock window's buttons do. Timed
Active Effects and the clock window react to the new time: an effect whose duration has passed is marked
expired and stops counting, and rewinding un-expires effects that are still on the actor. A drug whose copied
effects have all expired switches itself off and drops them; rewinding cannot bring those removed copies back.

The macro call never prompts. The clock window's own buttons (and its Set date form) additionally ask whether to end a
running combat when they move the clock forward an hour or more; `advanceTime` and `setDate` called directly do not.

### Errors

Never throws. Returns `null` (with a `ui.notifications.warn`) for a non-GM user, or for an amount that is `0`,
not a number, or not finite.

### Example

```js
await game.sla.advanceTime(2 * 3600); // two hours pass
await game.sla.advanceTime(-600); // take ten minutes back
```

**Source:** `module/apps/game-clock.mjs`

---

## `game.sla.setDate(fields)`

**Added in:** 2.15.0

**Signature:** `setDate(fields: { year: number, month: number, day: number, hour?: number, minute?: number }): Promise<number | null>`

### Parameters

| Name     | Type     | Required | Description                                          |
| -------- | -------- | -------- | ---------------------------------------------------- |
| `year`   | `number` | Yes      | Whole-number year, `0` or later.                     |
| `month`  | `number` | Yes      | **1-based** month (1 = first month of the calendar). |
| `day`    | `number` | Yes      | **1-based** day of the month.                        |
| `hour`   | `number` | No       | `0`-`23`. Defaults to `0`.                           |
| `minute` | `number` | No       | `0`-`59`. Defaults to `0`.                           |

### Returns

`Promise<number | null>` — the new world time in seconds, or `null` if nothing was changed.

### Behavior

Sets the world clock to exactly that date and time on the world calendar, the same action as the Set date button
in the game-clock window. The date is the one the calendar _displays_: Foundry's world calendar shows 29 February
in years 7, 11, ... 2199, 2203 (one year before what its own `isLeapYear` reports), and the day limit follows the
display. Timed Active Effects react as for any clock change: moving forward expires effects whose time has passed,
moving back brings still-present expired effects back. A drug that has already switched itself off and dropped its
effects cannot be restored.

### Errors

Never throws. Returns `null` (with a `ui.notifications.warn`) for a non-GM user, a missing or out-of-range field, a
day the month does not have in that year (for example 29 February in a year the calendar displays as a common year),
or a date the calendar never shows.

### Example

```js
await game.sla.setDate({ year: 2204, month: 3, day: 12, hour: 14, minute: 30 });
```

**Source:** `module/apps/game-clock.mjs`, `module/helpers/game-clock-pure.mjs`

---

## `game.sla.openGameClock()`

**Added in:** 2.15.0

**Signature:** `openGameClock(): SlaGameClock | null`

### Behavior

GM only. Opens the game-clock window (the same one the hourglass button in the scene controls opens), or brings
the open one to the front. It shows the current world time and the combat round length, with buttons to advance
or rewind by 10 minutes, 1 hour, 8 hours or 1 day, and updates whenever the world time changes from any source.

### Errors

Returns `null` (with a `ui.notifications.warn`) for a non-GM user.

### Example

```js
game.sla.openGameClock();
```

**Source:** `module/apps/game-clock.mjs`

---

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
