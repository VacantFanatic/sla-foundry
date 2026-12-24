# Developer guide: api-hooks

`game.sla` API summary, hotbar macros, hooks used. Index: [DEVELOPER.md](../DEVELOPER.md).

## `game.sla` Public API

Registered on the `game` object during `init`. Available to macros and module integrations.

Full reference — signatures, parameters, return values, error behavior, and examples — lives in
[.docs/API.md](../API.md). Keep that file, not this section, as the single source of truth for the
public API surface.

The **vitals strip** (`templates/actor/parts/vitals-strip.hbs`, included by `actor-sheet-v2.hbs` under the stats) is a read-only summary of HP (a `progressbar`), the wound count and `activeConditions` (`activeConditions` in `sheet-ux-pure.mjs`, filled by `buildVitalsContext` after the status-effect sync), so the Operative sheet shows vitals on every tab. It has no inputs, so it cannot clash with the Combat tab's form fields. Any new partial must also be listed in `preloadHandlebarsTemplates` (`module/helpers/templates.mjs`); `template-partials-preloaded.test.mjs` checks it. The **Combat HUD** (`module/apps/combat-hud.mjs`, `templates/apps/combat-hud.hbs`) is an opt-in docked panel (client setting `enableCombatHud`, default off; `combatHudAutoOpen` only applies once it is on). Its controls reuse the sheet's CSS-class actions and route clicks through `handleSheetClick` on an unrendered sheet from `createEphemeralSlaSheet` (`module/helpers/sla-hotbar.mjs`) — the same path hotbar macros use — so attack gates, ammo, reloads and roll flags match the full sheet. Vitals context comes from `buildVitalsContext` (`module/sheets/actor/combat-context.mjs`), shared with `SlaActorSheet._prepareContext`. Which actor it shows is decided by `resolveHudActorId` in `combat-hud-pure.mjs` (pin → single selected token → active combatant → last shown). Every entry point (tracker button, Shift+H, auto-open, `game.sla.openCombatHud`) checks `isCombatHudEnabled()`.

**Style scope:** a rule for a generic element or a class Foundry also uses (`select`, `.form-group`, `.rollable`, `.prosemirror-menu`, `.sheet-header`/`-tabs`/`-body`) must be written `#{$sla-scope} .thing` (`$sla-scope` in `src/scss/utils/_variables.scss` is a `:where()` list of the system's own roots, so it adds no specificity). Written bare, it restyles Foundry's own windows; `tests/unit/scss-scope.test.mjs` fails on those selectors. **UI theme:** the per-user client setting `uiTheme` (`original` default, `new`) is applied by `applyUiTheme` (`module/helpers/ui-theme.mjs`, pure) as one class on `document.body`: Original adds none, New adds `sla-theme-new`. It is applied on `ready` and by the setting's `onChange` (`applyCurrentUiTheme` in `sla-industries.mjs`), so it switches live. `src/scss/global/_theme-new.scss`, imported last, overrides the shared `--sla-*` tokens under `body.sla-theme-new`; custom properties that `:root` builds from other tokens (`--sla-focus-ring`) must be re-declared there, because `:root` resolves them with its own values. The theme self-hosts Josefin Sans and EB Garamond (`assets/fonts/`, OFL licences alongside) under the family names `SLA Josefin` and `SLA Garamond`, so Original's Google Fonts import is unaffected. Item inputs read per-type tokens set on `.sla-item-root` (and some type themes set their own), so a `body` token override cannot reach them; the theme re-sets `--sla-type-input-bg`, `--sla-type-input-border` and `--sla-type-panel-bg` on `body.sla-theme-new .sla-item-root`, which is more specific than the per-type rules. Per-type accent colours are kept on purpose, since they tell item types apart. Translucent tints use `rgba(var(--sla-accent-rgb), alpha)` (`--sla-accent-rgb` is the accent as bare `r, g, b`; the theme sets it, and sets ochre on `.sla-sheet.threat-sheet`), and `tests/unit/scss-colors.test.mjs` rejects a literal `rgba(208, 94, 26, …)` outside the token files. The Edit/Play switch in the window header is built in `actor-sheet.mjs` with inline layout styles (they beat core's header CSS); its colours are `var()` references to `--sla-switch-track`, `--sla-switch-ink`, `--sla-switch-ink-dim`, `--sla-switch-font` and `--sla-accent`, because a colour read once with `getComputedStyle(document.documentElement)` can never see a class on `body`. The switch's SCSS under `.window-app` (a v1 class that v14 windows lack) was dead, so the colour rules there were removed; its hover and focus rules are still dead. Dice and ruler colours in JS, and per-type item accents, are not themed on purpose. `regression-ui-theme.spec.js` flips the setting on a rendered Operative sheet and checks the switch, the tint token and the Threat sheet.

---

## Hotbar Macros

Dragging an embedded actor item onto the macro hotbar automatically creates a script macro that calls `game.sla.rollOwnedItem(uuid)`. Right-clicking any item row on a sheet and choosing **Add to hotbar** does the same.

Macro deduplication: the system stores `flags["sla-industries"].itemMacroUuid` on the macro. If a macro already exists for that item UUID, it is reused rather than duplicated.

---

## Hooks Used

| Hook                     | Where                | Purpose                                                                                      |
| ------------------------ | -------------------- | -------------------------------------------------------------------------------------------- |
| `init`                   | `sla-industries.mjs` | Register data models, sheets, settings, Handlebars helpers, the attack target ledger setting |
| `ready`                  | `sla-industries.mjs` | Run migration, init chat listeners, register hotbar hook                                     |
| `getSceneControlButtons` | `sla-industries.mjs` | Add the GM-only game-clock button to the token controls                                      |
| `updateWorldTime`        | `game-clock.mjs`     | Re-render the open game-clock window when world time changes                                 |
| `updateActiveEffect`     | `sla-industries.mjs` | Switch a drug off once all its timed effects have expired                                    |
| `updateCombat`           | `sla-industries.mjs` | Reset per-turn movement state on turn/round change                                           |
| `deleteCombat`           | `sla-industries.mjs` | Prune movement state map for the deleted combat                                              |
| `preUpdateToken`         | `sla-industries.mjs` | Block movement if lock is active and action is used                                          |
| `updateToken`            | `sla-industries.mjs` | Mark movement used, or undo if options flag is set                                           |
| `renderCombatTracker`    | `sla-industries.mjs` | Draw the "has moved" icon on rows whose combatant carries the flag                           |
| `updateCombatant`        | `sla-industries.mjs` | Clamp stunned combatant initiative to current minimum                                        |
| `hotbarDrop`             | `sla-hotbar.mjs`     | Create macros from embedded actor item drops                                                 |
| `renderChatMessageHTML`  | `chat.mjs`           | Apply heal/wound mutual-exclusion lock state to re-rendered cards                            |
| `renderChatMessageHTML`  | `sla-industries.mjs` | Delegate to `SLAChat.onRenderChatMessage`                                                    |
