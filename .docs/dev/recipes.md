# Developer guide: recipes

Common-task recipes and coding conventions. Index: [DEVELOPER.md](../DEVELOPER.md).

## Common Tasks

Step-by-step file checklists for the most frequent contribution types.

### Add a new actor type

1. `system.json` — add the type key under `documentTypes.Actor` (e.g. `"drone": {}`).
2. `module/data/actor.mjs` — add a `Sla<Type>Data extends foundry.abstract.TypeDataModel` subclass with a `defineSchema()`.
3. `module/data/model-type-keys.mjs` — add the key to `ACTOR_DATA_MODEL_TYPE_KEYS`.
4. `module/data/registry.mjs` — import the new class and add it to `ACTOR_DATA_MODELS`.
5. Add a sheet class under `module/sheets/` (or reuse an existing one) and register it in `module/sla-industries.mjs` via `foundry.documents.collections.Actors.registerSheet('sla-industries', <SheetClass>, { types: ['<type>'], makeDefault: true })`.
6. Add the Handlebars template under `templates/actor/` and list it in `module/helpers/templates.mjs` (`preloadHandlebarsTemplates`).
7. Add a unit test in `tests/unit/` for any new pure derived-data logic (see Test-driven development in [CLAUDE.md](../../CLAUDE.md)).

### Add a new item type

1. `system.json` — add the type key under `documentTypes.Item`.
2. `module/data/item.mjs` — add a `Sla<Type>Data extends foundry.abstract.TypeDataModel` subclass with a `defineSchema()`.
3. `module/data/model-type-keys.mjs` — add the key to `ITEM_DATA_MODEL_TYPE_KEYS`.
4. `module/data/registry.mjs` — import the new class and add it to `ITEM_DATA_MODELS`.
5. Add a `module/sheets/item/item-<type>-sheet.mjs` subclass extending `SlaItemSheet`, setting `static useTwoTabs`/`static useCataloguePart`, and overriding `_prepareTypeContext(context)` for any type-specific fields the partial needs (see `item-weapon-sheet.mjs` for an example). Register it in `module/sla-industries.mjs` via `foundry.documents.collections.Items.registerSheet('sla-industries', <SheetClass>, { types: ['<type>'], makeDefault: true })`, and add both statics + the registration to `EXPECTED` in `tests/unit/item-sheet-registration.test.mjs`.
6. Add the Handlebars partial under `templates/item/` and list it in `module/helpers/templates.mjs`.
7. If the type needs drop-linking behaviour (like weapon→magazine), extend `module/helpers/drop-handlers.mjs`.
8. Add a unit test in `tests/unit/` for any new pure logic.

### Add a new hook

1. Add the `Hooks.on(...)`/`Hooks.once(...)` registration in `module/sla-industries.mjs` (or a dedicated helper file under `module/helpers/` for chat-specific hooks, following the `chat.mjs` pattern).
2. Document the hook in the **Hooks Used** table above (event name, file, purpose).
3. If the hook drives derived data or pure logic, extract that logic into a testable pure function and cover it in `tests/unit/`.

### Add a new `game.sla` public API function

1. Implement the function in the relevant helper module (e.g. `module/helpers/sla-hotbar.mjs`).
2. Register it on the `game.sla` object during the `init` hook in `module/sla-industries.mjs`.
3. Document it in [.docs/API.md](../API.md), following that file's existing entry template (Added in /
   Signature / Parameters / Returns / Behavior / Errors / Example / Source).
4. Add a unit test in `tests/unit/` if the function contains non-trivial logic.

### Add a new migration step

See **Adding a new migration step** under Migration System above.

---

## Coding Conventions

- **Application V2 only:** All new sheets and dialogs use `ApplicationV2` + `HandlebarsApplicationMixin`. No `Dialog`, no jQuery-based V1 sheets.
- **Dialog flavors:** every roll/confirm dialog (`SlaSimpleContentDialog`, `LuckDialog`, `XPDialog`) shares one visual
  shell (`.sla-dialog-window.dialog` in `src/scss/components/_dialog.scss`) and carries a `flavor-<name>` class —
  `action` (Attack/Throw/Reload, orange), `confirm` (neutral yes/no, blue), `danger` (destructive confirms, red), or
  `resource` (Luck/XP spend, green) — that drives `--sla-dialog-accent`, the header icon (`DIALOG_FLAVOR_ICONS` in
  `module/apps/sla-simple-dialog.mjs`), and the `.sla-dialog-btn--primary` button color. `SlaSimpleContentDialog`
  takes `flavor` as a constructor option (default `'action'`); `LuckDialog`/`XPDialog` are always `resource`. Reuse
  the shared `.sla-dialog-row`/`.sla-dialog-btn`/`.sla-dialog-checks` classes for a new dialog's body instead of
  inline `style="..."` attributes. Dialog templates (`tests/unit/dialog-templates.test.mjs`) have **no inline styles and
  no hard-coded text** (strings live under `SLA.AttackDialog.*`, `SLA.XPDialog.*`, `SLA.Dialog.*` in `en.json`),
  group controls in `<fieldset class="sla-panel sla-dialog-panel"><legend class="sla-header-bar-small">`, and name every
  control by wrapping it in its `<label>` (no ids, so two dialogs can be open) or with `aria-label`. Show a rule effect as
  `<span class="sla-dialog-mod">`. Toggle visibility with the `hidden` attribute (dialog CSS honours it), never
  `style.display`. `SlaSimpleContentDialog` shows Cancel by default (`showCancel: false` only when the window close
  control must be the sole exit), picks the primary-button icon from `DIALOG_ACTION_ICONS`, and, like `LuckDialog` and
  `XPDialog`, uses `helpers/dialog-keyboard.mjs` to focus the first field on first render and restore focus on close.
- **Chat cards:** every card is `.sla-chat-card` plus a state modifier (`is-success`, `is-fail`, `is-warn`,
  `is-heal`) that sets `--sla-chat-accent` (the frame) and `--sla-chat-accent-text` (the heading and roll total text, a
  `-text` token per outcome; see `src/scss/components/_chat.scss`). Templates under
  `templates/chat/` carry **no `style=` attributes and no hex colours** (`tests/unit/chat-templates.test.mjs`
  fails otherwise). Roll code passes a state flag (`outcome: 'success' | 'fail' | 'warn'`; skill dice carry
  `isHit`), never a colour string. Buttons use `.sla-chat-btn` plus one variant (`--primary`, `--damage`,
  `--heal`, `--danger`, `--success`, `--info`, `--ebb`, `--ghost`, `--chip`); keep one solid action per card
  state. Inline emphasis in generated HTML uses `.sla-text-success|warning|danger|info`. Theme tokens
  (`--sla-text-muted`, `--sla-text-dim`, `--sla-heal*`, `--sla-ebb*`, `--sla-warning`, `--sla-focus-ring`) live in
  `src/scss/global/_variables.scss`. The roll total is a `<button class="roll-toggle" aria-expanded>`;
  `onToggleRoll` keeps `aria-expanded` in sync. Icon colour coding uses the same tokens, and colour is never
  the only signal (every icon keeps its glyph and name).
- **Actor sheet icons** (`src/scss/sheets/actor/_icons.scss`, loaded after `_density`): the sheet stays icon-first, so
  meaning comes from one tone per verb/state using the shared `--sla-*` tokens (Attack accent, Damage danger,
  Reload info/warning, equipped success, Ebb purple, Critical danger). Colour is never the only signal: every icon
  keeps a distinct glyph (carry state = `fa-warehouse` owned / `fa-suitcase` carried / `fa-check-circle` equipped; weapon-type = `fa-gun`/
  `fa-hand-fist`, Attack = `fa-crosshairs`), an `aria-label` on its control, and `aria-hidden` on the `<i>`
  (`tests/unit/actor-icon-templates.test.mjs`). Purple is reserved for Ebb. Resting icons use `--sla-text-muted`/
  `--sla-text-dim`, not raw greys below 3:1.
- **Keyboard access for sheet icon actions:** actor-sheet actions are `<a>`/SVG controls handled by one delegated
  `click` listener (`handleSheetClick`). `module/helpers/action-keyboard.mjs` makes them operable without changing
  that handler: `makeSheetActionsKeyboardOperable(root)` (called from `SlaActorSheet#_onRender`) adds
  `tabindex="0"`, `role="button"` and a name fallback to every control matching `SHEET_ACTION_SELECTOR` that is not
  natively activatable, and `bindSheetActionKeyboard` turns Enter/Space into a real `click`. After a keyboard
  activation the next render restores focus to the same control (keyed by action class, item id and identity
  attributes). **When you add a new clickable sheet control, add its selector to `SHEET_ACTION_PARTS`** (or use a real
  `<button>`); derived read-only indicators (e.g. `.condition-automatic`) must stay out of it.
- **Actor sheet text labels** (`src/scss/sheets/actor/_labels.scss`, loaded last): three roles. _Field label_ =
  accent text (`--sla-accent-text`, or `--sla-threat-accent-text` on `.threat-sheet`; never the frame accent
  `--sla-accent` for small text), _meta text_ (hints, empty states, column heads, base-value captions) =
  `--sla-text-muted`, _badge_ = no smaller than `--sla-text-label-min` (11px). Visible text in
  `templates/actor/**` must come from `lang/en.json` (`SLA.Label.*` for sheet labels), abbreviations use
  `<abbr title="{{localize ...}}">`, and every `<input>` needs an `aria-label` (or a wrapping `<label>`/`for`+`id`;
  avoid fixed ids, which collide when two sheets are open). Both rules are enforced by
  `tests/unit/actor-label-templates.test.mjs`. Only `en.json` was extended: other languages fall back to English.
- **Contrast is measured, not eyeballed.** `tests/e2e/regression-contrast.spec.js` computes the WCAG ratio of every
  visible piece of text (4.5:1, or 3:1 for large text) on the Operative, NPC and vehicle sheets, in the Combat HUD,
  in the attack and Ebb cast dialogs and on the chat cards, in both themes. Any text colour that comes from a
  saturated fill colour (`--sla-accent`, `--sla-danger`, `--sla-chat-accent`) must use its `-text` variant
  (`--sla-accent-text`, `--sla-danger-text`, `--sla-chat-accent-text`); the fill colour is for frames, fills and
  borders. The spec skips the Edit/Play switch labels (they sit on a thumb that is not an ancestor) and checks them in
  its own test.
- **Item sheet labels and text** (`src/scss/sheets/item/_labels.scss`, loaded after the themes): type themes tint
  text with `--sla-type-accent`, but a theme must not dim labels with `opacity` (that put them under 4.5:1); use a
  token, not a lower opacity. Meta text (drop hints, empty states, separators) uses `--sla-text-muted`. Label/field
  pairing in item partials is `<label for="sla-{{item.id}}-system-<field>">` with a matching `id` on the control: the
  item id keeps ids unique when several item sheets are open; controls with no adjacent label (min/max pairs, firing
  modes, resistance) take a localized `aria-label`. Icon-only buttons need `aria-label` plus `title`, icons need
  `aria-hidden`. All enforced by `tests/unit/item-templates.test.mjs`. The portrait (`img[data-edit]`) is made
  keyboard-operable by `helpers/action-keyboard.mjs`, like the actor sheet actions.
- **Game Clock** (`module/apps/game-clock.mjs`, `templates/dialogs/game-clock.hbs`): the date and time share one
  `role="status" aria-live="polite" aria-atomic="true"` region (`.sla-clock-reading`), because `#followClock()` updates
  both in place and a live region only announces changes inside it. Error handling goes through `#showError`, which
  uses `fieldForClockError` (`helpers/game-clock-pure.mjs`) to mark the offending input `aria-invalid` and focus it, so a
  new error code from `worldTimeFromFields` must be added to that map (a unit test enforces it). Ids in the template are
  fixed (`sla-clock-error`, `sla-clock-advance-label`, `sla-clock-rewind-label`) because only one clock window can exist. Preset buttons show `short` text (`SLA.GameClock.Short.*`, e.g. `+10m`) and carry the full wording (`SLA.GameClock.Advance.*` / `Rewind.*`) in `aria-label` and `title`; add a `Short` key whenever a preset is added. Row captions are icons whose words are visually hidden (`.sla-clock-sr`).
- **World settings** are defined once in `module/settings-definitions.mjs` (key, topic group, type, default) and
  registered by `registerWorldSettings()` in `sla-industries.mjs`. **Adding a setting:** add a row in its topic group,
  add `SLA.Settings.<key>.name` / `.hint` (and `.choice.<value>` for a choice) to `lang/en.json`, add its
  `### <name>` section with a `**Key:**` line to `.docs/WORLD_SETTINGS.md`, and if it must react to a change add a
  handler in `SETTING_CHANGE_HANDLERS`. `tests/unit/settings-definitions.test.mjs` fails if any of those is missing.
  Names state the effect and do not start with "Enable"; hints lead with what the setting does and what turning it
  off does (no "When enabled / When disabled" boilerplate). Never rename a key: worlds store values under it.
- **Notifications:** show every toast with `notify.info|warn|error('SLA.Notify.<Area>.<Name>', { placeholders })` from
  `module/helpers/notify.mjs`, never `ui.notifications` directly and never literal text. Add the message to
  `lang/en.json`. Level: `info` confirms something that happened, `warn` means the action was not done and the user can
  fix it (rules block it, no permission, nothing selected), `error` is for an unexpected failure (also
  `console.error` the details). Wording: sentence case, ends with a full stop, says what happened and what to do, no
  "SLA |" prefix and no "see the console". The unit test `tests/unit/notify.test.mjs` enforces all of this and checks
  that every `{placeholder}` is supplied. Dynamic keys (`SLA.Notify.Unequipped.<n>`, `SLA.GameClock.Error.<code>`,
  the undo reasons) must have all their variants in the language file.
- **Chat message text:** build every phrase that ends up in a chat card (outcome lines, notes, flavor, roll modifier
  labels, the dice breakdown) with `t('SLA.Chat.<Group>.<Name>', { placeholders })` from
  `module/helpers/chat/text.mjs`, never as an English literal, and pass every name that came from the world (actors,
  items, targets) through `esc()` first: the chat templates print notes, flavor and effect text with `{{{ }}}`, so an
  unescaped name is an HTML injection. `strong()` and `tone()` add the shared `sla-text-*` emphasis. `t()` returns the
  key when there is no Foundry, so pure helpers still run in unit tests; tests that assert text import
  `tests/unit/support/i18n.mjs`, which serves the real English strings. Label/value pairs in a card are
  `<dl class="sla-chat-facts">`. Message content is built when the message is created, so it is in the roller's language
  and existing messages keep their text. `tests/unit/chat-text.test.mjs` enforces the keys, the no-literal rule and the
  escaping.
- **No jQuery in new code:** Event delegation uses native DOM (`closest`, `addEventListener`). `AbortController` is used for `_onRender` cleanup.
- **Active Effects targeting:** Target `system.stats.<key>.bonus` (mode Add), never `.value`, so base stats are not overwritten by effects.
- **Foundry v14 constants:** Use `CONST.ACTIVE_EFFECT_CHANGE_TYPES` (not deprecated `ACTIVE_EFFECT_MODES`).
- **Circular dependencies:** Sheet classes are loaded via dynamic `import()` in `sla-hotbar.mjs` to break the `actor-sheet → sla-hotbar → actor-npc-sheet → actor-sheet` cycle.
- **Prettify:** All new code must pass Prettier (`npm run format:check`). Run `npm run format` before committing. Handlebars templates under `templates/` are excluded.
