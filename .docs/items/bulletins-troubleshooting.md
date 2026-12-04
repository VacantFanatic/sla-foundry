# Item setup: bulletins-troubleshooting

Sections 10–11: Blueprint News bulletins, quick troubleshooting. Index: [item_setup.md](../item_setup.md).

## 10. Blueprint News (Mission Bulletins)

`blueprintNews` items model BPNs — the mission bulletins operatives pick up to get assigned (and
rewarded for) a job. Like `species` and `package`, it's a non-physical reference item: create one
per mission and keep it in a world compendium, or hand a copy to the party.

1. Create an item of type **Blueprint News**.
2. Fill in the Details tab:
    - **Departmental Authorisation** — which department issued it.
    - **Training Package Recommended** — free text (e.g. "Any", a specific package name).
    - **Colour Code** — one of the eleven canonical tiers (Blue, White, Yellow, Green, Red, Grey,
      Jade, Orange, Black, Silver, Platinum), each with its own risk profile and typical reward
      range per the rulebook.
    - **Station Analysis** / **Third Eye News** — flags noting whether the mission was flagged by
      Station Analysis and/or covered by Third Eye News.
    - **Credits Reward** / **SCL Increase** — free text, since rulebook ranges aren't always plain
      numbers (e.g. "300-1200c", "0.5 upwards", "[D-NOTICE]" for classified Platinum-tier jobs).
    - **Rating** — the BPN's numeric rating/reference number.
3. Use the **Description** tab for the mission briefing text itself.

This is reference-only: nothing on this item automatically writes Credits or SCL to any actor.
Apply rewards manually (e.g. editing an operative's SCL field, or a future ledger feature) once
the mission resolves.

---

## 11. Quick Troubleshooting

- **"Skill Not Found" during Attack:** Ensure the Weapon has a skill linked in the "Required Skill" box, and that the Actor actually possesses that skill.
- **Reload Button Missing:** The reload button only appears for **ranged** weapons. Ensure the weapon's `Required Skill` is not `melee` or `unarmed`, and that `Max Ammo` is greater than 0.
- **Ebb Tab Missing:** The Ebb tab only appears if the Actor's **Species** item name contains "ebonite" (case-insensitive).
- **Drug effects not applying:** Drug stat changes must be modeled as **embedded Active Effects** on the drug item, not in text fields.
- **Toxicant immunity not clearing:** Immunity scope changes when combat ends or the active scene changes. Start a new combat or navigate to a different scene to reset.
- **Wound apply button hidden:** If the target is an **NPC** and the world setting **Track wounds on NPCs** is off, the wound button is hidden on chat cards (the +Damage option remains available).
