# Developer guide: architecture

Project structure and tech stack. Index: [DEVELOPER.md](../DEVELOPER.md).

## Project Structure

```
sla-industries/
├── module/
│   ├── sla-industries.mjs      # Entry point: init hook, settings registration, global hooks
│   ├── config.mjs              # SLA config object (stats, skills, disciplines, ammo types, etc.)
│   ├── migration.mjs           # World data migration (versioned upgrade steps)
│   ├── apps/
│   │   ├── luck-dialog.mjs     # Luck reroll dialog (ApplicationV2)
│   │   ├── xp-dialog.mjs       # XP spend dialog (ApplicationV2)
│   │   └── sla-simple-dialog.mjs  # Reusable modal dialog (replaces legacy Dialog)
│   ├── canvas/
│   │   └── sla-ruler.mjs       # Custom TokenRuler: color-coded movement ranges
│   ├── data/
│   │   ├── actor.mjs           # TypeDataModel subclasses for character, npc, vehicle
│   │   ├── item.mjs            # TypeDataModel subclasses for all item types
│   │   ├── natural-weapons.mjs # Punch/Kick baseline definitions
│   │   ├── registry.mjs        # ACTOR_DATA_MODELS / ITEM_DATA_MODELS lookup maps
│   │   └── model-type-keys.mjs # Document type key lists (kept in sync with system.json)
│   ├── documents/
│   │   ├── derived/            # Pure derived-data calculators (encumbrance, wounds, penalties, carry-state)
│   │   ├── actor.mjs           # SlaActor — derived data, active effects, HP sync
│   │   └── item.mjs            # SlaItem
│   ├── helpers/
│   │   ├── chat.mjs            # SLAChat facade — chat card rendering and button handlers
│   │   └── chat/               # Chat split: pure.mjs, dom.mjs, damage.mjs, handlers.mjs
│   │   ├── dice.mjs            # Roll helpers: calculateRollResult, getMOS, createSLARoll
│   │   ├── dice-animation.mjs  # Dice So Nice args that follow a message's visibility (Luck rerolls)
│   │   ├── message-mode.mjs    # Roll visibility: resolveRollMode, evaluateRoll, postRollMessage, getMessageMode, badge/placeholder rules
│   │   ├── drop-handlers.mjs   # Item drop linking (weapon→magazine, skill→weapon, etc.)
│   │   ├── ebb-species.mjs     # isEbonite(actor): species name contains "ebonite" (sheet Ebb tab, XP dialog)
│   │   ├── ebb-flux.mjs        # Critical Ebb flux regain/revoke
│   │   ├── ebb-mos.mjs         # Ebb MOS damage bonus (pure function)
│   │   ├── inventory-stack.mjs # Stackable item drop merge and migration consolidation
│   │   ├── item-sheet.mjs      # Item sheet helpers
│   │   ├── items.mjs           # prepareItems(), normalizeEbbEffect(), normalizeEbbHealWoundMode()
│   │   ├── modifiers.mjs       # Stat modifier helpers
│   │   ├── sla-hotbar.mjs      # Hotbar macro creation and rollOwnedItem()
│   │   ├── templates.mjs       # Handlebars template preload list
│   │   ├── toxicant-scope.mjs  # Toxicant immunity scope tracking (combat/scene flags)
│   │   └── wound-visibility.mjs  # shouldShowMosWoundChoice()
│   └── sheets/
│       ├── actor/
│       │   ├── roll-math.mjs   # Pure skill/weapon/explosive/Ebb roll math (unit tested)
│       │   ├── skill-rolls.mjs # Skill roll execution + pre-roll dialog extracted from actor sheet
│       │   ├── stat-rolls.mjs  # Stat check execution + pre-roll dialog
│       │   ├── situational-roll-dialog.mjs # Shared "Situational Modifier (+/-)" dialog (skill/stat rolls)
│       │   ├── weapon-rolls.mjs # Weapon attack dialog and roll orchestration
│       │   ├── explosive-rolls.mjs # Explosive throw dialog and roll orchestration
│       │   ├── ebb-rolls.mjs   # Ebb formula roll orchestration
│       │   ├── reload.mjs      # Weapon magazine reload
│       │   ├── item-actions.mjs # Drug use and hotbar triggerItemRoll
│       │   ├── weapon-gates.mjs # Equipped/target checks and combat loadout damage
│       │   ├── actor-drops.mjs # Species/package/vehicle drop handling
│       │   ├── actor-drops-pure.mjs # Pure drop validation helpers (unit tested)
│       │   ├── sheet-helpers.mjs # Shared tooltip, flags, and roll helpers
│       │   ├── stat-rolls.mjs    # Stat check rolls from sheet
│       │   ├── sheet-rolls.mjs   # Routes item/stat/skill/init roll clicks
│       │   ├── sheet-actions.mjs # Sheet click/change UI delegation
│       │   ├── sheet-actions-pure.mjs # Pure species-removal helpers (unit tested)
│       │   └── sheet-ux-pure.mjs # Pure wound-count and stat/HP-bar tone helpers (unit tested)
│       ├── actor-sheet.mjs     # SlaActorSheet (operative/character, ApplicationV2)
│       ├── actor-npc-sheet.mjs # SlaNPCSheet (threat/NPC, ApplicationV2)
│       ├── actor-vehicle-sheet.mjs  # SlaVehicleSheet (vehicle, ApplicationV2)
│       ├── item-sheet.mjs      # SlaItemSheet (shared base — tabs, drop zones, ProseMirror, ApplicationV2)
│       └── item/                # One thin subclass per item type (useTwoTabs/useCataloguePart statics
│                                 # + _prepareTypeContext override), e.g. item-weapon-sheet.mjs
├── templates/                  # Handlebars templates for sheets and chat cards
├── packs/                      # Compendium source files (.db)
├── module/migration/           # World migration helpers (e.g. natural-weapons.mjs)
├── scripts/                    # Build, validation, and Foundry cloud bootstrap
├── tests/
│   ├── unit/                   # Node.js unit tests (no Foundry dependency)
│   └── e2e/                    # Playwright browser tests (require running Foundry instance)
└── src/scss/                   # SCSS source for CSS compilation
```

---

## Tech Stack

- **Foundry VTT v14** (minimum 14, verified 14.367)
- **Application V2** (`ApplicationV2` + `HandlebarsApplicationMixin`) for all sheets and dialogs.
- **TypeDataModel** (`foundry.abstract.TypeDataModel`) for all actor and item data schemas.
- **SCSS** compiled to `css/sla-industries.css` via `npm run build:css` (or `npm run watch`). Compiled CSS is a **build artifact** (not committed); run `npm run build:css` or `npm run build` before local Foundry testing. `npm run build` also assembles **`dist/`** (Foundry-installable runtime files). `npm run package` produces `sla-industries.zip` for releases.
- **Node.js test runner** for unit tests; **Playwright** for end-to-end tests.
