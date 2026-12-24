# Developer guide: sheets-ui

Token ruler colors, template rules, item sheet themes, colours, labels, movement lock. Index: [DEVELOPER.md](../DEVELOPER.md).

## Token Ruler Colors

Source: `module/canvas/sla-ruler.mjs`

The `SLATokenRuler` colors the movement ruler in real-time as a token is dragged.

### Characters and NPCs

| Color             | Meaning                           |
| ----------------- | --------------------------------- |
| Green (`#39ff14`) | Within Closing speed              |
| Yellow            | Between Closing and Rushing speed |
| Red               | Exceeds Rushing speed             |

### Vehicles

| Color             | Meaning              |
| ----------------- | -------------------- |
| Green (`#39ff14`) | Within `move.value`  |
| Red               | Exceeds `move.value` |

### Template rules

Templates carry no static inline styles (use a class in `src/scss`; only render-time values such as a
gauge width may stay inline) and every template must be included or loaded by code.
`tests/unit/template-inline-styles.test.mjs` enforces both.

### Item sheet quantity

The shared `item-weight-cost-qty.hbs` partial renders Weight, Cost and Qty. Armor and weapon pass `hideQty=true` because they are single items (not in `STACKABLE_ITEM_TYPES`); `system.quantity` stays in their schema and still multiplies encumbrance. Clips pass `qtyLabel` so the field reads "Clips in stack".

### Item sheet theme classes

The item sheet part is mounted with `root: true`, so Foundry drops the template's wrapper `div`. The sheet re-adds
`sla-item-root` and `<type>-theme` (plus `data-item-type`) to `.window-content` in `_onRender` via
`helpers/item-theme.mjs`; all `.sla-item-root` / `.<type>-theme` CSS depends on it.

Every item theme shares the header contract in `sheets/item/_base.scss` (10px padding, 4px frame in
`--sla-type-frame`); a theme's `.sheet-header` rule sets only the gradient (and an optional `::after` motif).
Theme classes are `.<type>-theme` on `.window-content`; do not write `.item.<type>` selectors (a unit test enforces zero).
Style the window itself with `form.application.sla-industries.item .window-content.<type>-theme`, and restyle a type's
inputs by setting `--sla-type-input-bg` / `--sla-type-input-border` in `_tokens.scss` (the base field rules are `!important`).

### Colours

Stylesheets use `var(--sla-*)` tokens from `src/scss/global/_variables.scss` (and the item-theme tokens in
`sheets/item/_tokens.scss`); a raw hex is only allowed there, plus pure `#000` / `#fff`. Surfaces and lines use the
neutral ramp (`--sla-gray-900` darkest to `-200`), text uses `--sla-text-*`. Pick the nearest existing token before adding
one. `tests/unit/scss-colors.test.mjs` fails on any other hex.

### Labels in code

Window titles, sheet-registration labels, tab and group labels and context-menu names are language keys
(`SLA.*`), never English literals; Foundry localizes `title`, `label` and menu `name` itself, and code that
builds a label at render time uses `t()` from `helpers/chat/text.mjs`. `tests/unit/ui-labels.test.mjs`
fails on a literal in a `title:` or `label:` position (stat abbreviations and stored fire-mode names are exempt).

### Combat movement lock

If the **Limit movement to once per turn** world setting is active and the actor has already used their movement action this turn, the entire ruler is rendered **red** regardless of distance.

The lock itself is per-client memory, so it is also mirrored onto the combatant as the flag
`flags.sla-industries.movementUsed` (`helpers/combat-movement.mjs`). The user who moved writes it, the
active GM clears it on turn/round change, and the `renderCombatTracker` hook draws a
`.sla-moved-marker` icon (tooltip and `aria-label` from `SLA.Combat.HasMoved`) so every client sees
who has moved. The lock also checks the flag: `isMovedThisTurn` compares `flags.sla-industries.movementTurn` (`MOVED_TURN_FLAG`) with the current turn, so a reload or a second client cannot move the combatant again in the same turn. The ruler still reads the in-memory state.

Status effect names (`SLA.statusEffects` in `config.mjs`) are language keys (`SLA.Status.*`), and each
status has its own icon (a test enforces unique icons).
