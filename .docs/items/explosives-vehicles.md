# Item setup: explosives-vehicles

Sections 8–9: explosives, vehicle actors. Index: [item_setup.md](../item_setup.md).

## 8. Explosives

Explosives are thrown weapons with an inner and outer blast radius. The system partially automates area measurement and effect regions.

### Setting up an Explosive

1. Create an item of type **Explosive** (e.g., _Fragmentation Grenade_).
2. Set the fields:
    - **Damage** and **Min Damage:** Roll formula (e.g. `3d10`) and floor.
    - **AD:** Armour Damage value applied on each hit.
    - **Blast Radius Inner:** Distance in grid units for the primary zone (full effect).
    - **Blast Radius Outer:** Distance in grid units for the secondary zone.
    - **Skill:** The skill used for the throw roll (default: `Throw`).
3. Link the relevant throwing skill to the actor (the _Throw_ skill uses STR as its governing stat).

### Throwing an Explosive

1. On the Combat tab, click the roll icon next to the explosive.
2. The system posts a throw roll card using the actor's linked throw skill.
3. If the **Explosive Automation** world setting is enabled, a Foundry measured template (circle) is placed on the canvas at the target location.
4. If **Who sees blast areas** is set to **Everyone who can see the scene**, the blast region is visible to players; otherwise only owners and the GM see it.

### Inventory tracking

Explosives use the `quantity` field. One unit is consumed per throw. Stack merging applies the same rules as other consumables (see Section 6).

---

## 9. Vehicle Actors

Vehicles are a distinct actor type with their own sheet. They track HP, armor, move speed, and carry mounted weapons.

### Creating a Vehicle

1. Go to the **Actors Directory** and click **Create Actor**.
2. Choose type **Vehicle** and name it (e.g., _Manta APC_).
3. The vehicle sheet opens with the following fields:

| Field                            | Description                                                       |
| -------------------------------- | ----------------------------------------------------------------- |
| HP (current / max)               | Vehicle structural integrity                                      |
| PV                               | Protection Value against each hit                                 |
| Resist (current / max)           | Powered armor-style resistance bar (token bar)                    |
| Move                             | Speed in grid units; used for the token ruler                     |
| Drive Skill                      | The skill name used for driving checks (text reference only)      |
| Dimensions                       | Length / Width / Height (text, for reference)                     |
| Capacity                         | Crew and passenger count (text, for reference)                    |
| Provides Cover                   | Whether occupants benefit from cover                              |
| Mounted Weapons Ignore Skill Req | Operators may use mounted weapons without owning the linked skill |

### Adding Mounted Weapons

Drag any **Weapon** item onto the vehicle sheet's **WEAPONS** drop zone. Weapon attack rolls from the vehicle sheet use the vehicle as the roll source. If **Mounted Weapons Ignore Skill Req** is checked, missing skill items do not block the roll.

### Vehicle movement ruler

On the canvas, the movement ruler for a vehicle turns **green** within the Move value and **red** beyond it. If the **Combat Movement Lock** setting is active and the vehicle's movement action is spent, the ruler is entirely red.

### Compendium

A starter set of vehicle actors is available in the **Vehicles** compendium pack (`sla-industries.vehicles`). Drag entries from there to the Actors Directory as a starting point, then adjust stats as needed.
