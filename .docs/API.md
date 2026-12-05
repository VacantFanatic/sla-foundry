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

| Member                                                                                                                       | Kind      | Added in   | Summary                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | --------- | ---------- | --------------------------------------------------------------------------- |
| [`rollOwnedItem(itemUuid)`](api/items-combat.md#gaslarollowneditemitemuuid)                                                  | Function  | 2.0.0      | Roll/use an owned item the same way its sheet control would                 |
| [`addActorItemToHotbar(item)`](api/items-combat.md#gaslaaddactoritemtohotbaritem)                                            | Function  | 2.0.0      | Create/reuse a hotbar macro for an embedded item                            |
| [`canTokenMoveThisTurn(tokenLike)`](api/items-combat.md#gaslacantokenmovethisturntokenlike)                                  | Function  | 2.4.3¹     | Check the per-turn movement lock                                            |
| [`reloadWeapon(weaponUuid)`](api/items-combat.md#gaslareloadweaponweaponuuid)                                                | Function  | 2.13.0     | Reload a weapon the same way its sheet control would                        |
| [`toggleItemEquipped(itemUuid)`](api/items-combat.md#gaslatoggleitemequippeditemuuid)                                        | Function  | 2.13.0     | Toggle an item's equipped state the same way its sheet control would        |
| [`advanceTime(seconds)`](api/game-clock.md#gaslaadvancetimeseconds)                                                          | Function  | 2.15.0     | GM only: advance or rewind the world clock                                  |
| [`setDate(fields)`](api/game-clock.md#gaslasetdatefields)                                                                    | Function  | 2.15.0     | GM only: set the world clock to an exact date and time                      |
| [`openGameClock()`](api/game-clock.md#gaslaopengameclock)                                                                    | Function  | 2.15.0     | GM only: open the game-clock window                                         |
| [`ledger.*`](api/ledger.md#gaslaledger)                                                                                      | Namespace | 2.25.0     | Money ledger: earnings, purchases, debt, reversals                          |
| [`openGmLedger()`](api/ledger.md#gaslaopengmledger)                                                                          | Function  | 2.25.0     | GM only: open the money-ledger window                                       |
| [`openCombatHud(actorOrUuid?)` / `toggleCombatHud()`](api/ui-classes.md#gaslaopencombathudactororuuid--gaslatogglecombathud) | Function  | Unreleased | Open or toggle the GM Combat HUD (needs the **Use the Combat HUD** setting) |
| [`SlaActor` / `SlaItem`](api/ui-classes.md#gaslaslaactor--gaslaslaitem)                                                      | Class     | 2.0.0      | Registered `Actor`/`Item` document classes                                  |

¹ Version of the Combat Movement Lock feature per `CHANGELOG.md`; this repo's shallow clone history
doesn't confirm the exact commit that first exposed it on `game.sla` specifically — verify against
full project history before treating this as authoritative.

Entries live in `.docs/api/` (one file per area); each follows the same template (Parameters, Returns, Behavior, Errors, Example). New functions go in the matching file and the index above.
