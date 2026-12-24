# Developer guide: rolls-combat

Roll system, combat flow (attack→damage→wounds), ammo, shields, armor PV, powersuits. Index: [DEVELOPER.md](../DEVELOPER.md).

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

## Damage formula resolution

- `module/helpers/static-formula.mjs` is the only resolver for damage formulas.
    - `isDiceFormula(text)` detects dice notation (`1d6`, `2d4+1`, `d6`). A letter `d` inside a variable (`@dmgMod`) is not dice.
    - `resolveStaticFormula(text, rollData)` substitutes `@` variables with `Roll.replaceFormulaData` and evaluates the result with a small `+ - * /`, unary-sign and parentheses parser. It returns a rounded number, or `null` for anything else.
    - `resolveDamageDisplay(formula, actor, minDamage)` is the damage-button label (dice shown as written; static values resolved and raised to the weapon minimum). `resolveSheetDamageDisplay` and `chat/damage.mjs` re-export it.
- Never evaluate formula text with `eval` or `Function`. Item text is editable by players and is re-rendered on other clients.
- Damage cards keep the raw die total in `roll.total`. The weapon minimum is applied to `damageTotal` in the card's template data, not by writing `roll._total`.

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

**Luck and the head wound:** a Luck reroll that brings a weapon attack to 4+ hits applies the same automatic head wound as the original roll, through the same path (`applyHeadWoundToTarget` in `sheets/actor/sheet-helpers.mjs`: the attacker writes the target when it can, otherwise the active GM applies it). The target is the first one the card recorded in the GM-written attack target ledger, not the card's editable flags. The wound is recorded once per card (`flags.sla.headWoundApplied`, set by the original roll or the first Luck recalculation that applies it), so a later reroll does not apply it again. Success Through Experience does not apply it (`headWoundDueAfterRecalc` in `helpers/mos.mjs`).

### Step 3 — Chat card

`SLAChat.executeStandardDamageRoll()` posts a damage card with:

- **Standard damage button** (`.damage-roll`) — rolls `weapon.damage + damage_bonus + ad_bonus`.
  The damage total is a `.roll-toggle` that expands a collapsed breakdown (formula, dice, roll total before the minimum, and any raise to the minimum), built by `buildDamageTooltip()` in `module/helpers/dice.mjs`. Heal cards use the same breakdown.
- **Tactical choice buttons** (MOS 2/3) — separate Damage and Wound buttons.
- **Apply Damage button** — applies final total minus target PV; posts a wound check prompt.
- **Luck button** — opens `LuckDialog` to reroll the Success Die.
- **Adjust TN button** — re-evaluates the roll against a new TN (useful for range modifiers applied after rolling).

Chat state is persisted on `ChatMessage.flags.sla`:

| Flag                        | Type               | Purpose                                                                                                                                                                                                            |
| --------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `targets`                   | `string[]`         | Token UUIDs for apply-damage buttons. The author can edit it, so wound relays do not trust it: the GM checks the attack target ledger (`helpers/chat/attack-target-ledger.mjs`), recorded when the card was posted |
| `autoApply`                 | `boolean`          | Auto-apply wound on head-shot                                                                                                                                                                                      |
| `isEbb`                     | `boolean`          | Identifies Ebb roll cards                                                                                                                                                                                          |
| `ebbRollSuccess`            | `boolean`          | Guards damage/heal buttons on failed Ebb rolls                                                                                                                                                                     |
| `ebbHealWoundMutualExclude` | `boolean`          | Heal and wound buttons are mutually exclusive                                                                                                                                                                      |
| `ebbHealWoundPathUsed`      | `"heal"\|"wounds"` | Which Ebb path was already used                                                                                                                                                                                    |
| `minDamage`                 | `number`           | Weapon minimum damage, set at attack time; all weapon card re-renders read it via `buildWeaponCardContext`                                                                                                         |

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
placeholder on render. Settings: [WORLD_SETTINGS.md](../WORLD_SETTINGS.md#roll-visibility-per-user-client-settings).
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
