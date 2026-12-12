# Lessons: styling

CSS/SCSS: specificity, tokens, themes, contrast, dead-rule cleanup.

## Selectors that match nothing fail silently

- **Verify selectors against the real rendered markup,** not what a similarly named Foundry class would produce. Seen:
  `.dialog-buttons .dialog-button` (custom `SlaSimpleContentDialog` has plain `<button data-action>`); `.window-app`
  (ApplicationV2 uses `.application`); bare `.item.ebbFormula` (the form is `.application.sla-industries.item`, type lives
  on `.window-content` as `<type>-theme`, so write `form.application.sla-industries.item .window-content.<type>-theme`);
  theme rules on classes the markup dropped (`.header-section-title`, a diamond ornament described in a changelog but
  never seen). Check with CDP `CSS.getMatchedStylesForNode`, a screenshot, or a computed-style assertion.
- **An unstyled element reads as missing.** `.sla-effect-meta` inherited a dark colour on a dark row and looked blank.
- **Dead-rule hunting:** grep class names as whole words (`effect-source` hid inside `sla-effect-source`), delete rules
  that duplicate live styling (decide with a before/after grid), and restyle type inputs via the `--sla-type-input-bg`/
  `--sla-type-input-border` tokens, since base field rules are `!important`. `item-theme-headers.test.mjs` ratchets legacy selectors (now 0).

## Tokens and theming

- **Pass state from JS, style from tokens.** Hex strings built in seven roll files plus `background:#000 !important` gave
  two frames and 2.3-4.4:1 greys. Define a token before using it. `chat-templates.test.mjs` fails on inline `style=`, hex,
  missing keys, or untyped `<button>` in `templates/chat/`.
- **A theme overriding `:root` tokens must re-declare tokens built from other tokens** (`--sla-focus-ring` resolves
  `var()` where declared). Use `rgba(var(--sla-accent-rgb), a)`, never literals, and inline colours as `var()` references
  (`getComputedStyle(documentElement)` cannot see a class on `body`). Screenshot a real sheet in both themes.
- **Keep gradient ends and frame contrast pairs** when merging colours into tokens (`--sla-tone-*`); map by property, not
  value alone (`#888` text vs line), and make bulk replace scripts skip comments and definitions.
- **Theme tokens that change a field's background need a recheck of every `!important` forced ink** (New theme Credits/
  Debt hit 1.5:1).

## Contrast and measuring

- **Match the specificity of the rule you override,** and measure the rendered page, not the stylesheet (`.sla-empty-state`
  lost to `.sla-sheet .sla-table .sla-table-empty td`). Frame colours (maroon, orange, danger red) fail as text; use a
  lightened `--sla-*-text` token. Fades must not come from opacity alone; drain colour to `--sla-text-dim`.
- **A static render only tests CSS whose root selector it reproduces.** Wrap markup in the real root
  (`form.application.sla-industries.item`). Computed `color` ignores `opacity` and gradients; compute those from tokens.
  Bare pages inheriting Foundry's base colour give false 1:1 results.
- **Scan every surface in both themes with the same function,** not only the sheets the report named; teach the scanner
  about text on a sibling element.
- **Check text at real width and font before wrapping.** Use compact text (`+8h`) with full wording in `aria-label`/`title`.
- **Token math on a card's assumed surface misleads in both directions.** The Original chat card paints a hard `#000` (its base rule), not `--sla-bg-panel`, so the Original accent passes there (5.3:1) even though it fails on the panel. Read the composited surface from the rendered element.
- **The large-text exemption can hide a failing text colour.** The 24px roll total passed at 3.17:1 (3:1 is the large-text bar), while the same colour as a 15px heading fails at 4.5:1. Check the font size against the 24px / 18.66px-bold threshold, and prefer the `-text` token for every text role anyway.
- **A contrast spec only covers the card states it renders.** `regression-contrast.spec.js` rendered six chat cards and missed four failing states (heal, fail and default headings, depleted label). Enumerate each template's state (`is-*` modifier, `isHeal`, `magazineDepleted`) and render it. Verify a contrast spec can fail: stash the fix and watch it go red. A stash run without a Foundry sync proved nothing.
- **Reproduce a reported colour before fixing it.** The #530 report of black difficulty chips matched nothing in the stylesheet (7.7:1 and 8.6:1 by token), and a test-only commit showed Foundry's light interface scheme does not cause it either (rest, hover, focus, both themes). Push the failing test first and read the CI run; when it stays green, the cause is outside the system (a module, an old build or old markup), so ask for the reporter's versions and modules.
- **A `toHaveClass` e2e proves nothing about visibility** (see testing.md); assert computed style.

## Safe refactoring

- **Prove "no visible change" with a computed-style snapshot,** not by eye: probe ~84 surfaces (all tabs, item types,
  dialogs, chat, HUD, states, hover/focus, both themes, a few Foundry windows), diff before vs after, run it twice first to
  find noise (<0.05px).
- **Never replace a range between two anchors.** Cutting to "the next selector I remembered" deleted 129 lines of layout.
  Remove exactly the rule (match the closing brace), read `-` lines in the diff, keep `scss-required-rules.test.mjs`.
- **Merge duplicate rules property by property;** an earlier `!important` beats a later plain rule, and moving a rule can
  flip equal-specificity winners elsewhere. Declarations before nested rules.
- **`@use` hoists CSS.** A mid-file `@import` becomes `@include meta.load-css(...)` to keep order; delete duplicate
  variables rather than aliasing; verify by diffing compiled CSS with comments stripped (#478).
- **Making an input `readonly` drops it out of the New theme's field styling.** The pale field background and dark ink rules in `_theme-new.scss` are scoped `:not([readonly])`, so the header's credits, unis and debt (read-only since the money ledger #497) fell back to the dark panel with the green/red inks at 2.6:1 and the inherited pale ink at 1.07:1. Give a read-only field its own rule (`.sla-finance-details input[readonly]`) and run `regression-contrast.spec.js` when changing an input's `readonly`.
