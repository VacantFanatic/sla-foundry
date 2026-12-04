# Item setup: ebb-consumables

Sections 3–5: Ebb disciplines/formulas/effects, drugs, toxicants. Index: [item_setup.md](../item_setup.md).

## 3. Ebb & Disciplines

Ebb users (Ebonites) rely on Formulas which are governed by Disciplines. The **Ebb** tab is only visible on operative sheets where the actor's **Species** name contains "ebonite". Non-Ebonite actors see a **Combat** tab with wounds and loadout only.

### A. Creating a Discipline

1. Create an Item of type **Discipline** (e.g., _Reality Folding_).
2. Set the **Rank** (this acts as the base modifier for rolls).

### B. Creating a Formula

1. Create an Item of type **Ebb Formula** (e.g., _Fold_).
2. Set the **Formula Rating** (Target Number), **Flux Cost**, and **Effect**:
    - **Effect:** `damage` / `heal` / `effect` — controls MOS bonus rules and chat card behavior.
    - **Target:** `self` / `ally` / `enemy` — affects how the result is applied. Self-target formulas apply directly to the caster.
    - **Wounds to Remove:** 0–6 wound locations to clear on a successful roll.
    - **Attack Shape** (damage formulas): `Ranged` (default) shows Damage / Min Damage / AD / Range
      / ROF / Recoil, for weapon-style Formulas. `Blast / Area` shows Damage / Min Damage / AD /
      Kill Zone / Max Blast instead, for grenade-style AoE Formulas — matching the sourcebook's two
      different stat-block layouts for Blast/Telekinesis/Thermal Formulas.
3. **Link the Discipline:**

- Locate the **"Required Discipline"** drop zone (purple dashed box).
- Drag the _Reality Folding_ Discipline item onto it.

4. **Usage:** When you roll this Formula, the system looks up the Actor's _Reality Folding_ rank to calculate the dice pool (`1d10 + (Rank+1)d10`) and spends the configured **Flux Cost**.

### C. Ebb Formula Effects

After a successful roll, the chat card shows action buttons (GM-only for apply controls):

- **Damage formulas:** Apply damage to the targeted token; MOS grants +1/+2/+4 damage at 2/3/4 skill successes.
- **Heal formulas:** Apply healing to the targeted or selected token. When **Wounds to Remove** > 0, you can set the formula to **Heal and wounds** (both on one apply) or **Heal or wounds** (separate actions, each disables the other once used).
- **Wounds-only formulas:** Effect = `effect` with Wounds to Remove > 0 shows a **Remove wounds** button.
- **Embedded Active Effects:** The formula item supports an **Effects** tab. On a successful roll, GM buttons appear to apply those effects to the target/selected token.

### D. Ebb Critical (MOS 4+)

On a successful Ebb roll where the caster gets **4 or more skill dice successes**, the caster **regains 1 FLUX** (capped at max). This is tracked on the chat message — if the GM adjusts the TN or Luck alters the roll outcome, the flux recovery is recalculated automatically.

---

## 4. Drugs

Drugs are consumed via the **Consume** button in the Inventory tab. Quantity decreases by 1 and an effect card is posted to chat.

Drug stat modifiers and damage reduction **must be configured as embedded Active Effects** on the drug item (the old `Mod 1`/`Mod 2` fields are removed). When the drug is toggled active or consumed as a syringe, those effects transfer to the actor. When the drug wears off, the effects are removed.

Instant healing uses the **HP regained on use** and **Wounds healed on use** fields, not Active Effects: no Active Effect key restores _current_ HP (`system.hp.bonus` only raises HP Max). A rule like Kick Start's "Regain 3 Hit Points and heal 1 wound. No duration" is set up as HP regained `3`, Wounds healed `1`, and no Duration. On each dose the same heal logic as an Ebb heal runs on the user: HP is capped at max, wounds clear head-first, and a heal card with an undo button is posted. Leave both at `0` for drugs with no instant heal. Detox effects such as Kick Start's "-1 STR, -2 Hit Points" can be modelled as Active Effects (`system.stats.str.bonus` −1, `system.hp.bonus` −2), but `Detox Effects` is a text field and nothing applies it automatically; the GM adds the effect when withdrawal starts.

Fields on the drug item sheet:

- **HP regained on use / Wounds healed on use:** instant healing applied to the user when a dose is consumed (wounds 0–6). See the Kick Start example above.
- **Addiction Rating / Addiction Dose:** Reference text; addiction tests are resolved manually at the table.
- **Duration:** how long the drug's effects last. When the drug is used, each effect copied onto the actor gets this length, counted from that moment. Write it in one of these forms:

    | Write                                                        | Meaning                                                                                |
    | ------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
    | `2 hours`, `30 minutes`, `1 day`, `45 seconds`               | **Game time.** Runs out when the game clock passes that much time (see below).         |
    | `3 rounds`, `2 turns`                                        | **Combat time.** Counts combat rounds or turns while the actor is in a running combat. |
    | `Scene`, `Encounter`, `End of combat`                        | Ends when the combat ends (or, outside combat, the next time the game clock moves).    |
    | anything else (`Permanent`, a dice roll such as `1d6 hours`) | No time limit. The effect lasts until the drug is switched off.                        |

    When the time is up the effect stops applying and shows on the actor's Effects tab as **Expired** (dimmed, with a badge and an hourglass in place of the on-toggle). This happens as soon as the game clock passes it, even in the middle of a combat, whatever its Expiry Event is left on: the turn and round events (Turn Start/End, Round Start/End) are ignored for a clock-based duration, and only Combat Start or Combat End is still waited for. If the drug item has been used up (its last dose consumed), the expired effect is removed on its own. Once **all** of a drug's effects have expired the drug switches itself off and the expired effects are removed, so the sheet matches reality. A drug with no Duration text still keeps any length you set on an effect's own Duration tab, which is also how to give two effects of one drug different lengths. Game time only moves when the GM moves it: use the hourglass **Game Clock** button in the scene controls (or `game.sla.advanceTime(seconds)` in a macro), or let combat do it with the **Seconds per Combat Round** world setting. Rewinding the clock brings expired effects that are still on the actor back to life, but cannot bring back effects a drug has already dropped. To jump straight to a date (for example the start of a campaign), use the **Set date and time** panel in the Game Clock window or `game.sla.setDate({ year, month, day, hour, minute })`; the clock window also shows the current date and time.

- **Detox Effects:** Reference text for treatment information.

---

## 5. Toxicants (Infections)

Toxicants appear under the **Bio & Traits → Infections** section on operative sheets.

1. Create an item of type **Toxicant**.
2. Set the fields:
    - **Infection Rating:** The TN for the infection test (Success Die + STR).
    - **Vector / Progression / Treatment / Treatment Rating:** Reference text for the GM.
3. Embedded **Active Effects** on the toxicant are transferred to the actor on a **failed** infection test.
4. On a **successful** test, the actor becomes **immune for the current encounter** (tracked by combat id while in combat, or scene id otherwise). Immunity clears automatically when the encounter or scene changes.

**Note:** The system rolls the infection test automatically when the actor uses the infection action, but treatment rolls are resolved manually.
