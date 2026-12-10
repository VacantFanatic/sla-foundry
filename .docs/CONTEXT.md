# Project context

A short orientation for a new contributor or a Claude session. It names the essentials and points to the
area docs for detail. Read it first, then open only the area file your change needs.

## What this is

SLA Industries: a Foundry VTT game system (`system.json`) for the SLA Industries tabletop RPG. It targets
Foundry **v14** (minimum 14, verified against 14.367). Run as a system, not a module.

## Architecture and key files

Full tree: [dev/architecture.md](dev/architecture.md). The entry point is `module/sla-industries.mjs`
(init hook, settings, global hooks, sheet registration).

| Area            | Where                                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Config          | `module/config.mjs` (stats, skills, disciplines, ammo types, status effects)                                               |
| Data schemas    | `module/data/actor.mjs`, `module/data/item.mjs`; lookup in `module/data/registry.mjs`                                      |
| Documents       | `module/documents/actor.mjs` (`SlaActor`), `module/documents/item.mjs` (`SlaItem`)                                         |
| Pure derived    | `module/documents/derived/*.mjs` (encumbrance, wounds, effects, carry state, trait points)                                 |
| Sheets          | `module/sheets/actor-sheet.mjs`, `actor-npc-sheet.mjs`, `actor-vehicle-sheet.mjs`, `item-sheet.mjs`, `item/*`              |
| Sheet logic     | `module/sheets/actor/*` (roll orchestration, reload, drops, actions; most `-pure.mjs` helpers are unit tested)             |
| Chat and damage | `module/helpers/chat.mjs` (`SLAChat` facade), `module/helpers/chat/` (`pure.mjs`, `dom.mjs`, `damage.mjs`, `handlers.mjs`) |
| Dice and rolls  | `module/helpers/dice.mjs`, `module/helpers/message-mode.mjs`, `module/helpers/dice-animation.mjs`                          |
| Apps            | `module/apps/` (Luck, XP, game clock, combat HUD, simple dialog, SCL)                                                      |
| Migrations      | `module/migration.mjs`, `module/migration/`                                                                                |
| Templates, SCSS | `templates/` (Handlebars), `src/scss/` (compiled to `css/sla-industries.css`, a build artifact, not committed)             |
| Tests           | `tests/unit/` (Node test runner, no Foundry), `tests/e2e/` (Playwright, needs a running Foundry)                           |

The compiled CSS and `dist/` are build outputs. Run `npm run build:css` (or `npm run build`) before testing in a live
Foundry.

## Data models and versioning

- Actors: `character`, `npc`, `vehicle`. Items: `weapon`, `armor`, `explosive`, `magazine`, `skill`, `trait`,
  `ebbFormula`, `discipline`, `drug`, `toxicant`, `species`, `package`, and the gear `item` type. Every schema is a
  `TypeDataModel` in `module/data/`. Details: [dev/data-models.md](dev/data-models.md).
- A field that is not declared in `defineSchema()` does not exist. `TypeDataModel` drops undeclared keys silently, so
  check the schema before trusting `system.<field>` in code or in a form `name=` binding.
- Item carry state: `system.carryState` (`owned` / `carried` / `equipped`) is the source of truth. `system.equipped`
  is a mirror kept equal to `carryState === 'equipped'` in `SlaItem#_preUpdate`. Do not write `system.equipped` from
  anywhere else, and do not give `carryState` an `initial` or a `migrateData` hook.
- Active Effects: only a fixed set of keys take effect, because derived fields are recomputed in `prepareDerivedData`
  (stat `.bonus`, `rollModifier.bonus`, `hp.bonus`, and character movement). Item effects reach an actor by being
  copied on explicit triggers (`SlaItem#syncEffects`), not through Foundry's `transfer` flag. Details:
  [dev/data-models.md](dev/data-models.md) and [EFFECT_TRIGGERS_DESIGN.md](EFFECT_TRIGGERS_DESIGN.md).
- World migrations: `CURRENT_MIGRATION_VERSION` in `module/migration.mjs` is the target. On `ready`, if the world's
  `systemMigrationVersion` setting is older, `migrateWorld()` runs its steps in order. To add a step, bump the version,
  add a named `migrateTo<Version>()`, call it from `migrateWorld()`, and update the header comment in `migration.mjs`.
- Pure data-model changes that affect `prepareBaseData` or `migrateData` need tests that cover partial updates too.

## Sheets and ApplicationV2

- Every sheet and dialog is ApplicationV2 (`ApplicationV2` + `HandlebarsApplicationMixin`). Sheets are registered in
  `sla-industries.mjs` through `foundry.documents.collections.*.registerSheet`, after unregistering the core V1 sheets.
- Item sheets share `SlaItemSheet`. Each type has a thin subclass in `module/sheets/item/` that sets `useTwoTabs` /
  `useCataloguePart` and overrides `_prepareTypeContext`.
- A `root: true` part loses its wrapper element. Foundry replaces the element's children, so theme classes on the
  template's outer div never reach the DOM. The item sheet re-adds `sla-item-root` and `<type>-theme` in `_onRender`
  (`helpers/item-theme.mjs`). Put theme classes there, not in the template.
- A new Handlebars partial must be listed in `preloadHandlebarsTemplates` (`helpers/templates.mjs`), or the whole sheet
  fails to render with no mention of the partial. Templates must not carry inline `style=` attributes; use SCSS classes.
- Inside `{{#each}}`, a plain variable resolves on the row. Use `@root.<name>` for sheet-level values.
- Labels in code are language keys (`SLA.*`), never English literals in `title:` or `label:`.
- Colours in SCSS come from `var(--sla-*)` tokens (`src/scss/global/_variables.scss`). Raw hex is allowed only in the
  token files, plus pure `#000` and `#fff`.
- Style generic element selectors with `#{$sla-scope}` so they do not restyle Foundry's own windows. Details:
  [dev/sheets-ui.md](dev/sheets-ui.md).

## Rolls, chat and sockets

- Core dice: a black Success Die (1d10) plus `(rank + 1)d10` skill dice, against a TN (default 10). `calculateRollResult`
  in `helpers/dice.mjs` scores it, and `getMOS` turns the skill-dice hits into outcomes (+1 damage, MOS 2 and 3
  choices, head shot at 4+). Details: [dev/rolls-combat.md](dev/rolls-combat.md).
- Every roll card posts through `postRollMessage()` in `helpers/message-mode.mjs`, never a bare `roll.toMessage`. Pass a
  `messageMode` through the executor. Without one, `resolveRollMode()` applies the per-user blind-roll toggle, then the
  chat bar's mode.
- Chat state lives on `ChatMessage.flags.sla` (targets, `attackType`, `pvMod`, Ebb flags). Values the GM sets on the card
  at click time (Shield Craft checkbox, Ignore Armor PV) are read from the DOM at Apply and are never baked into flags.
- Damage pipeline: `applyDamageToTarget` and `computeArmorMitigation` in `helpers/chat/damage.mjs`. Armour PV is
  reduced by ammo PV modifiers and the shield pass, then by the item's resistance, which degrades on AD. Every damage
  application writes an `undo` block on its result card (`undoDamageApplication` in `pure.mjs` checks state first).
- Wounds: `SlaActor._handleWoundEffects` runs only when the changed wound field is the one that matters, so a manual
  GM clear of Stunned is not undone. HP thresholds run separately in `_handleWoundThresholds`.
- Sockets: `system.json` sets `"socket": true`. Only the active GM applies changes to documents a player cannot modify.
  Players relay a narrow `{ action, actorUuid }` message on the `system.sla-industries` socket. See
  [dev/api-hooks.md](dev/api-hooks.md).
- Public API: `game.sla`, documented in full in [API.md](API.md). Any addition to it must be documented there in the same
  change.

## Testing and formatting

| Command                                   | What it runs                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run test:unit`                       | Unit tests in `tests/unit/` (no Foundry needed)                                  |
| `npm run format:check` / `npm run format` | Prettier, enforced in CI for all code and docs                                   |
| `npm run build:css`                       | Compiles SCSS to `css/sla-industries.css`                                        |
| `npm run test:e2e:regression`             | CI-gated Playwright suite (needs Foundry; also `test:e2e:operators`, `test:e2e`) |
| `bash scripts/cloud-foundry.sh status`    | Cloud sessions: check Foundry; `start` then `bootstrap` if needed                |

- Logic changes follow TDD. Write the expectation from the rulebook text, not from the code's output.
- A passing test must exercise the real path: render the real template or call the real producing API, not a
  hand-built fixture. Verify a hand-built shape against the live schema before trusting it.
- When markup, selectors or `data-*` attributes change, update every test that touches them in the same change.
- Changes to data or document classes update the matching `.docs/dev/` file. Changes to `game.sla` update `API.md`.
- Every spec must be reachable from a `test:e2e:*` script (`tests/e2e/*.spec.js` is diffed against the scripts).
- Playwright: keep `workers: 1`. Tests share one world, one login and one game clock. Do not depend on state left by an
  earlier test in the same file.
- Cloud Foundry: set `FOUNDRY_DATA_DIR=/root/foundry-data` outside the session hook. A stale install looks like a
  missing feature. Check with `diff -rq dist /root/foundry-data/Data/systems/sla-industries`. Details:
  [.docs/CLOUD_ENVIRONMENT.md](CLOUD_ENVIRONMENT.md).

Prettier settings (`.prettierrc`): 4-space indent, single quotes, no trailing commas, print width 120.

## Conventions

- Keep pure logic in `-pure.mjs` files or `documents/derived/*.mjs`, with no `game`, `canvas` or `ChatMessage` calls.
  Dialogs, chat cards and hooks are a thin layer on top of that.
- Foundry's own lifecycle and APIs are the source of truth. When Foundry has a mechanism, use it or mirror its full
  behaviour, not a subset.
- One field, one meaning. Add a new signal rather than overloading `equipped`, `pvMod` or similar.
- Set up per-type side effects in the actor's descendant-document hooks, so every add path is covered.
- A control that can do nothing must say why, or be hidden.
- Changelog entries go under `## [Unreleased]` in `CHANGELOG.md`. Merge features to `main` with no version bump. The
  release flow is in [RELEASE.md](RELEASE.md).
- Workflow and PR rules: [CONTRIBUTING.md](../CONTRIBUTING.md) and [WORKFLOW_RULES.md](WORKFLOW_RULES.md).

## Known gotchas

These come from [LESSONS_LEARNED.md](LESSONS_LEARNED.md). Each area file has more detail.

- **Lifecycle hooks run on every client.** `SlaActor#_onUpdate` runs on all connected clients. Guard writes with
  `game.user.id === userId`, and use the GM socket relay for players.
- **`TypeDataModel.migrateData` also runs on partial updates.** Do not derive stored values there, or an update to one
  field can overwrite another.
- **`Number(x) ?? 0` is wrong.** `NaN` is not nullish, so use `Number(x) || 0`.
- **Foundry's calendar is inconsistent around leap years.** Use `worldTimeFromFields` (`helpers/game-clock-pure.mjs`)
  for date conversions. Expiry is not recorded by Foundry when an effect is edited, so the system runs its own pass
  (`expireOverdueEffects`).
- **Async sync in hooks is not awaited.** Use `item.effectsSettled()` when a caller needs the effect sync to finish.
  Use a per-key queue (`helpers/keyed-queue.mjs`) for syncs that can overlap.
- **Selectors that match nothing fail silently.** Check selectors against the real rendered markup, and assert computed
  style rather than `toHaveClass`.
- **Foundry platform builds change.** Pin or check the Foundry build when every authenticated e2e test fails at login.
- **Dialog confirms.** `showCancel: false` leaves a destructive confirm with no Cancel. Escape HTML in item names.

## Out of scope for this doc

- The drag ruler (`module/canvas/sla-ruler.mjs`) is being removed in favour of Foundry v14's native ruler functions. Do
  not treat it as a feature. Some older area docs still describe it.
