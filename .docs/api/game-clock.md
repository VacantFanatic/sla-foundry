# API: game-clock

advanceTime, setDate, openGameClock. Index: [API.md](../API.md).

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
