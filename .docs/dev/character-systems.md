# Developer guide: character-systems

Encumbrance, XP and advancement. Index: [DEVELOPER.md](../DEVELOPER.md).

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
