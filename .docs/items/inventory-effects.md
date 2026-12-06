# Item setup: inventory-effects

Section 6: inventory organization, stackables, which item types apply Active Effects and when. Index: [item_setup.md](../item_setup.md).

## 6. Inventory Organization

The Actor Sheet automatically sorts items into the following categories based on their **Item Type**. You do not need to do anything manually; just create the item with the correct type.

| Type         | Tab                       | Notes                                            |
| ------------ | ------------------------- | ------------------------------------------------ |
| `weapon`     | Combat / Inventory        | Attack rolls, ammo tracking                      |
| `armor`      | Combat / Inventory        | PV and Resistance                                |
| `explosive`  | Combat / Inventory        | Throw automation, quantity tracking              |
| `magazine`   | Inventory                 | Shown as **Clip**; links to a weapon; reloading  |
| `drug`       | Inventory                 | Consume action; Active Effects                   |
| `item`       | Inventory                 | Generic gear                                     |
| `toxicant`   | Bio & Traits → Infections | Infection test action                            |
| `skill`      | Skills tab                | Sorted by stat                                   |
| `trait`      | Bio & Traits              | Reference; Advantage/Disadvantage points balance |
| `discipline` | Ebb tab (Ebonites only)   | Nested with formulas                             |
| `ebbFormula` | Ebb tab (Ebonites only)   | Rolls, flux, wounds                              |

`species`, `package`, and `blueprintNews` are non-physical reference items (no weight/price/
quantity) and are not sorted into any inventory tab — manage them from the Items directory or a
compendium.

### Stackable Items

Dragging **gear**, **explosives**, **clips**, or **drugs** onto an actor sheet **merges** into an existing stack when the system considers it the same item:

- Items with a compendium source ID match by that ID.
- Other items match by type + name (case-insensitive), and clips also require matching `ammoType` and `ammoCapacity`.
- Items with embedded Active Effects are **never** merged automatically.

### Active Effects — which item types apply them, and when

Only some item types have an **Effects** tab, and only for those types does putting a Change
row there actually do anything — every one of them has a real, specific trigger that copies the
item's embedded effects onto the actor:

| Type                                                           | Effects tab? | Applies to the actor...                                       |
| -------------------------------------------------------------- | ------------ | ------------------------------------------------------------- |
| `item`, `weapon`, `armor`                                      | Yes          | While **Equipped** (toggle on the sheet)                      |
| `trait`                                                        | Yes          | While the actor **owns** the trait (grant/revoke — see below) |
| `drug`                                                         | Yes          | While **Active** (Consume/toggle)                             |
| `toxicant`                                                     | Yes          | On a **failed** infection test (§5)                           |
| `ebbFormula`                                                   | Yes          | Via the post-roll chat button (§3C)                           |
| `explosive`, `magazine`, `species`, `package`, `blueprintNews` | No           | —                                                             |

The last row has no Effects tab at all — nothing in the system ever reads an embedded effect
on those types, so the tab was removed rather than leaving a control on the sheet that silently
does nothing (issue #363). Weapons and armor got their tab back once the equip toggle was wired
to copy effects onto the actor: the effect is applied while the item is **Equipped**, removed when
it is unequipped, and also removed if the item is deleted from the actor. Powered armor's own
values still come from the dedicated Mods/DEX Cap/Init Bonus fields — see §7B/C — and an Active
Effect on the same armor stacks on top of them rather than replacing them.

**Gear (`item`) and Traits (`trait`)** are the two types most likely to need a plain stat bonus
(a bought perk, a piece of flavor gear like a gang-colors bonus, a character-creation trait like
Natural Aptitude): add a Change on `system.stats.<stat>.bonus` (type Add) or
`system.rollModifier.bonus` on the item's Effects tab. For gear, the bonus is live exactly while
the item's **Equipped** checkbox is on. For a trait, the bonus is live exactly while the actor
owns that trait item — granted the moment it's added to the actor (drag-drop, the sidebar
**Create Item** button, or a compendium import all work), removed the moment it's deleted from
the actor. Traits with a conditional or GM-adjudicated effect (a phobia only triggering near its
stimulus, an illness only causing a penalty during a flare-up) are still resolved manually at the
table — only attach an Active Effect to a trait whose rule is a flat, always-on modifier.

Supported keys are `system.stats.<stat>.bonus`, `system.rollModifier.bonus`, `system.hp.bonus`, and (characters only) `system.move.closing` / `system.move.rushing`; see "Active Effects and stats" in [DEVELOPER.md](../DEVELOPER.md). Effects are copied onto the actor when the item is equipped, activated or granted, and removed when it is unequipped, deactivated or deleted.

**Choosing when an effect applies.** On gear, weapons, armor, drugs and Ebb formulas, each row of the Effects tab has a "when this effect applies" dropdown, so one item can carry effects with different triggers (for example a bonus **While equipped** next to one that is always **While owned**). "Default" follows the item type: gear/weapon/armor while equipped, drugs while active, Ebb formulas when applied from the chat card. Traits and toxicants have a single trigger, so they show no dropdown. A change affects the next time the trigger fires; effects already copied onto an actor are not rewritten.
