# Item setup: skills-weapons

Sections 1–2: skills (creating, species/packages, weapon links), weapons, clips, reloading. Index: [item_setup.md](../item_setup.md).

## 1. Creating & Linking Skills

Skills are the foundation of the system. You can link them to Species, Packages, and Weapons.

### A. Creating a Skill

1. Go to the **Items Directory** (right sidebar).
2. Click **Create Item**, name it (e.g., _Pistol_), and select type **Skill**.
3. In the sheet, select the **Related Stat** (e.g., _Dexterity_).
4. **Rank** is usually left at `0` or `1` for the base item; it will be upgraded when added to an Actor.

### B. Granting Skills via Species & Packages

You can create a "Package" (e.g., _Kick Murder Squad_) that automatically gives a list of skills to an operative.

1. Create an Item of type **Species** or **Package**.
2. Open the Item Sheet. You will see a large **"Granted Skills"** drop zone.
3. Drag a **Skill Item** from the sidebar and drop it onto this zone.
4. The skill will appear in the list. You can click the **Rank** number to modify it (e.g., set _Pistol_ to Rank 3).
5. **Usage:** When you drop this Package onto an Actor, all listed skills are automatically added to that Actor at the specified ranks.

### C. Linking a Skill to a Weapon

Weapons need to know which skill they use for attack rolls.

1. Open a **Weapon** item sheet.
2. Locate the **Required Skill** box (dashed outline).
3. Drag a **Skill Item** (e.g., _Pistol_) from the sidebar and drop it into the box.
4. The box will update to show the linked skill name.
5. **Usage:** When you roll an attack with this weapon, the system automatically checks the Actor for that specific skill rank.

---

## 2. Weapons & Ammunition

The system handles ammo tracking by linking specific Clip items (item type `magazine`) to Weapon items.

### A. Setting up a Weapon

1. Create a **Weapon** item (e.g., _FEN 603_).
2. Set the **Stats**: Damage, Rate of Fire (ROF), and Recoil.
3. For a **Ranged** weapon, set **Clip Size** (the book's "Clip" stat, e.g. `30`) and, optionally, how many rounds are currently **Loaded**.
4. **Important:** Link the Required Skill (see section 1C above).

### B. Setting up a Clip

1. Create a **Clip** item (e.g., _FEN 603 Clip_). Set its **Price** to the book's Clip Cost.
2. Leave **Clip Size (override)** at `0` to use the weapon's Clip Size. Set it only for a clip that holds a different number of rounds (e.g., an extended `50`-round clip).
3. **Link to Weapon:**

- Look for the **"Linked Weapon"** drop zone.
- Drag your _FEN 603_ Weapon item onto this box.
- The Clip now knows it belongs to the _FEN 603_.

### C. Reloading in Combat

1. Give an Actor both the **Weapon** and several **Clips**.
2. On the Actor Sheet **Combat Tab**, click the **Reload** (Cycle) icon next to the gun.
3. The system will search the inventory for any Clip linked to that gun.

- If one type is found, it reloads instantly.
- If multiple types are found (e.g., _Standard Clip_ vs _Hollow Point_), a dialog asks you which one to load.

4. The Clip is consumed (Quantity -1) and the Weapon's ammo count is refilled to the clip's size (its override, else the weapon's Clip Size). The weapon's own Clip Size is never overwritten; the size of the clip just loaded is tracked separately (`loadedCapacity`), so loading a standard clip after an extended one returns to the book size.
