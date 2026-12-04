# Lessons: styling

CSS/SCSS: specificity, tokens, themes, contrast, dead-rule cleanup.

- **A selector-based CSS rule that doesn't match anything in the actual DOM fails completely
  silently — no build error, no lint warning, nothing.** Before the dialog redesign,
  `src/scss/components/_dialog.scss` had a `.dialog-buttons .dialog-button { ... }` rule sitting
  right next to the working `.sla-dialog-window.dialog` shell rules, styled as if it controlled
  every dialog's Confirm/Cancel buttons. It never matched anything: `SlaSimpleContentDialog`
  (`module/apps/sla-simple-dialog.mjs`) is a hand-rolled ApplicationV2 whose footer buttons
  (`templates/dialogs/simple-content-dialog.hbs`) use plain `<button data-action="...">` markup
  with no `.dialog-buttons`/`.dialog-button` wrapper — those class names are what Foundry's own
  legacy `Dialog`/`DialogV2` classes generate, not anything this codebase's custom dialog shell
  produces. The rule was dead from the day it was written, and nothing caught it because a CSS
  selector that matches zero elements compiles and ships exactly like one that matches the right
  element. When styling a custom Application/ApplicationV2 shell (here or elsewhere), verify the
  selector against the actual rendered markup (or the `.hbs` source) rather than against what a
  similarly-named Foundry core class would produce — grepping the template's real button classes
  before writing the CSS rule would have caught this immediately.
- \*\*`.docs/CLOUD_ENVIRONMENT.md`'s `FOUNDRY_DATA_DIR=/root/foundry-data` is exported by the
  session-start hook, not by the shell — calling `scripts/cloud-foundry.sh` directly (a fresh
  `Bash` tool call, an ad hoc debugging session) silently falls back to the script's own default,
  `/home/ubuntu/foundry-data`, a path that doesn't exist in this environment and isn't the
  container's actual bind mount (confirm the real one with
  `docker inspect foundry --format '{{ range .Mounts }}{{ .Source }} -> {{ .Destination }}{{"\n"}}{{ end }}'`
  — it's `/root/foundry-data:/data` here). `sync_system_install()` then builds `dist/` correctly
  but copies it into the wrong directory, so the running container's actual installed system
  silently stays stale — no error, no warning, since the script has no way to know its target
  directory doesn't match the live mount. Symptom: Foundry logs `Metadata validation failed for
system "sla-industries": The file "module/....mjs" does not exist` (or the setup page's Game
  Worlds tab is permanently `disabled` with a "Requires sla-industries System" badge) even though
  the file demonstrably exists on disk — because "on disk" means the wrong disk. Fixed here by
  exporting `FOUNDRY_DATA_DIR=/root/foundry-data` explicitly before calling the script outside the
  hook, and by restarting the container afterward — Foundry's server process caches its package
  scan at startup and does not pick up a corrected on-disk install without a restart, so a file
  fix alone (even to the right path) isn't enough once the server has already booted with the
  broken version. Always confirm `docker inspect`'s real mount before trusting a script's default
  data-dir env var, and restart the container after any manual file-level fix to Foundry's data.
- **`.sla-effect-meta` had no style at all**, so the remaining-time text inherited a dark colour on the dark
  row and read as blank in the user's screenshot. When a screenshot shows "nothing there", check whether the
  element exists and is merely unstyled before debugging data.
- **A colour passed from JS as a hex string defeats theming, and an `!important` override hides the mess.** The chat
  cards were styled by ~55 inline `style=` attributes plus `resultColor`/`borderColor`/`textColor` hex strings built
  in seven roll files, while `_chat.scss` forced `background:#000 !important` over the top. Result: two different
  frames, greys at ~2.3-4.4:1 contrast, and `--sla-text-muted` / `--sla-warning` referenced with fallbacks in 17
  places but never defined. Rule: pass a state (`outcome`, `isHit`) from JS and style it in SCSS from tokens; define a
  token before using it with a fallback. `tests/unit/chat-templates.test.mjs` now fails on any inline `style=`, hex
  colour, missing localization key or `<button>` without `type="button"` in `templates/chat/`. It caught an untyped
  Undo button on its first run.
- **Contrast fixes need the same selector specificity as the rule they override, and a stale rule can hide behind a
  higher one.** Empty-state text stayed at #555 (2.8:1) after a `.sla-empty-state` override because the real rule was
  `.sla-sheet .sla-table .sla-table-empty td`, more specific. Measure the rendered page instead of trusting the
  stylesheet: compute each text node's size and contrast against its effective background (the NPC skills table
  turned out to be `#800000`/`#111` on dark, a light-theme leftover). Brand-accent colours that pass as a frame fail
  as small text, so keep a separate lightened `--sla-*-text` token. Rendering real templates in a bare page also
  gives false 1:1 results for text that inherits Foundry's base colour; check those against the live app.
- **A static render only tests the CSS whose root selector it reproduces.** The item sheet styles are scoped to
  `form.application.sla-industries.item`, so rendering the templates inside a plain `<div>` produced a convincing but
  unstyled page and false "2.16:1" results for rules that were fine. Wrap the markup in the real root element
  (here a `<form class="application ...">`) before trusting a screenshot or a contrast measurement. Contrast
  measured from computed `color` also ignores `opacity` and `background-image`: theme partials that dimmed labels
  with `opacity: 0.8` and a sidebar whose text sat on a CSS gradient/variable background needed their ratios computed
  from the actual token values.
- **Check a control's text at its real width in the real font before widening or wrapping it.** The Game Clock preset
  labels ("+8 hours") did not fit four to a row in the uppercase, letter-spaced header font. Letting them wrap (the first
  fix) left one two-line button among one-line ones and looked worse than the original. The fix that works is to change
  what the control says, not how it wraps: compact visible text (`+8h`) with the full wording in `aria-label`/`title`, and
  icons instead of row captions.
- **A bulk find-and-replace over stylesheets must skip comments and definitions.** The first colour pass rewrote hex
  values inside `//` comments (a contrast note became `var(--sla-gray-800) on var(--sla-bg-panel)`) and a count of "hex
  colours" included issue references like `#243`. Make the script skip comment and token-definition lines, and read the
  diff for non-code lines before committing. Mapping by value alone is also wrong for greys: the same `#888` is a text
  colour in `color:` and a line colour elsewhere, so the mapping looked at the property.
- **A colour merge must keep both ends of a gradient and a frame's contrast pair.** Mapping many dark tints to one token
  flattened every theme gradient (`#2a1810 -> #1a1008` became one flat colour). Gradients and frame colours that carry a
  theme's identity are kept as exact `--sla-tone-*` tokens instead of being merged.
- **Selectors that name a bare item type (`.item.ebbFormula`) match nothing on the item sheet.** The form is
  `.application.sla-industries.item`; the type is only on `.window-content` as `<type>-theme` (re-added in `_onRender`).
  The spectral theme's header rule used the bare form, so Ebb headers silently had no tint while the dossier trio used a
  different flat-black rule, and nobody noticed because each sheet looked plausible on its own. Compare all item types in
  one live screenshot grid (local Foundry, one `Item.create` per type) instead of judging a sheet alone.
  `tests/unit/item-theme-headers.test.mjs` pins the header contract and ratchets the remaining legacy selectors (23).
- **Retiring dead item-sheet selectors: convert, move to tokens, or delete, and decide with a before/after grid.** The 23
  leftover `.item.<type>` lines are gone and the ratchet in `tests/unit/item-theme-headers.test.mjs` is now an exact 0.
  Three rules came out of it. (1) `.window-content` itself carries `<type>-theme`, so write
  `form.application.sla-industries.item .window-content.<type>-theme` (compound), not a descendant selector.
  (2) The base field rules in `_fields.scss` are `!important` and read `--sla-type-input-bg` / `--sla-type-input-border`,
  so a type restyles inputs by setting those tokens in `_tokens.scss`, never with its own input rule. (3) Most of the dead
  rules were duplicates of live styling (species/package/skill/trait window and field rules, the discipline tab twins), and
  only a before/after screenshot plus a computed-style diff showed which ones changed anything; deleting them beat
  converting them. The contrast sweep also caught the Skill "Field Manual" stamp at 3.89:1 (`#f0f0f0` on a `#4a78c0`
  gradient), which no one had noticed. A UI test that only reads computed colours from the real rendered sheet
  (`regression-item-sheets.spec.js`) is what proves the Ebb rule applies.
- **A visible fade must not come from opacity alone.** Faded icon buttons at 0.55 opacity dropped to 2.2-2.6:1 against the
  black loadout rows; draining the colour to `--sla-text-dim` at rest reads as receded and stays at 4.5:1.
- **Never replace a range between two anchors in a stylesheet.** Swapping the stat-mode banner rule for a new one, I cut
  from its start to the next selector I remembered (`.sla-wound-summary`); the 129 lines between them were the whole
  Status & wounds layout (health row, HP bar, wound diagram, encumbrance warning). It passed format and unit tests and
  was only found from a screenshot. Remove exactly the rule you mean (match its closing brace), read the diff for
  deleted lines you did not intend (`git diff --stat` and a scan of `-` lines), and keep a required-selectors test
  (`tests/unit/scss-required-rules.test.mjs`) for layout nothing else covers.
- **Style ApplicationV2 windows with `.application`, not `.window-app`.** The Blind GM Roll header toggle's rules were all
  scoped to `.window-app .window-header`, which ApplicationV2 windows don't carry, so none of them ever applied and Foundry's
  global `button:focus` (orange outline plus glow) made a merely-clicked button look "on". Check what actually matches with
  a rendered sheet (CDP `CSS.getMatchedStylesForNode` or a screenshot), not just that the stylesheet compiles.
- **A theme that overrides `:root` tokens must re-declare any token built from other tokens.** The
  "New" theme (`src/scss/global/_theme-new.scss`) sets `--sla-bg-dark` and `--sla-accent` under
  `body.sla-theme-new`, but `--sla-focus-ring` is defined at `:root` as
  `0 0 0 2px var(--sla-bg-dark), 0 0 0 4px var(--sla-accent)`. A custom property that contains
  `var()` is resolved where it is declared, so the ring kept Original's colours until it was
  re-declared under the theme. Also, the raw-hex lint (`scss-colors.test.mjs`) only skips `--token:`
  definition lines, so a theme file can hold hex values without being added to its allow-list, but
  `rgba()` literals (the Original orange `208, 94, 26`) were not covered and showed through a recolour;
  tints now use `rgba(var(--sla-accent-rgb), a)` and the lint rejects the literal. A colour that
  JS bakes into an inline style has the same trap: the Edit/Play switch read `--sla-accent` once
  with `getComputedStyle(document.documentElement)`, which cannot see a class on `body`, so its
  thumb stayed orange under the New theme (the SCSS meant to colour it used the v1 `.window-app`
  selector and never matched). Inline colours must be `var()` references. To prove Original did not
  change, record computed styles before and after (a scratch Playwright probe) rather than eyeballing.
  After adding a theme, screenshot a real sheet in both themes (`regression-ui-theme.spec.js`
  asserts computed colours; it does not look at pixels).
- **Prove a "no visible change" stylesheet cleanup with a computed-style snapshot, not by eye.** Stage 3 removed
  about 600 lines, scoped the global rules and merged 20 duplicated rules. A throwaway Playwright probe walked 84
  surfaces (every Operative, NPC and vehicle tab, 14 item types, dialogs, a chat card, the HUD, edit mode,
  wounded and critical states, hover and focus, both themes), recorded about 45 computed properties plus the
  rounded size of every element (about 9,900 elements), and diffed before against after. Run the probe twice on the
  same build first: the only noise was a 0.016px auto-margin, so the diff treats sub-0.05px differences as equal.
  Include states (a rule that only matters when a toggle is active is invisible in a default snapshot) and a few of
  Foundry's own windows (the Create Actor dialog, Configure Settings), because the point of scoping a rule is that
  those _do_ change.
- **A class that no template mentions is a dead rule, but grep for it as a whole word.** `effect-source` looked unused
  because the only match was inside `sla-effect-source`. And the reverse: a theme rule can target a class the markup
  stopped using, so it never applies. The New theme's `.header-section-title` bars and its diamond ornament were
  dead for that reason (the Finance heading is a `<summary>`), and the diamond was described in a changelog entry and
  a commit message without ever having been seen. Check a claimed visual effect with a computed-style assertion or a
  screenshot of the real element before writing it down.
- **Merge duplicated CSS rules property by property, not by pasting.** For two rules with the same selector the
  later declaration wins, except that an earlier `!important` beats a later plain one; a block that merges the
  same nested selectors (`label`, `input`) the same way, with declarations before nested rules (Sass deprecates the
  other order), keeps the result. Check it with the probe, because moving a rule later in the file can change which
  of two equal-specificity rules wins for a different selector.
- **A saturated frame colour is not a text colour, and the New theme's pale fields break forced inks.** The Threat
  sheets' maroon, the Operative orange and the chat danger red are fine as fills and frames but only 2.4 to 4.5:1 as
  text, and a contrast spec that scanned only the sheets the user had named missed the Operative sheet's rating
  fields and the chat cards. Scan every surface, in both themes, with the same function. The same scan found the
  New theme's Credits and Debt fields at 1.5 and 2.4:1: Original forced green and red ink with `!important` on a
  dark field, and New put a pale field under it. A theme that changes a field's background has to re-check every
  rule that forces an ink colour on that field (`grep '!important' ... color`). A scanner also needs to know about
  text that sits on a sibling (the Edit/Play thumb), or it reports a false 1.8:1; test that case on its own.
- **`@use` hoists CSS; a mid-file `@import` cannot just become `@use`.** Migrating SCSS off `@import` (#478), `sheets/_actor.scss` imported `actor/index` in the middle of the file, so a plain `@use` would have moved those rules to the top and changed which rule wins. `@include meta.load-css('actor/index')` at the same spot keeps the order. Also, `@use ... as *` of two modules that define the same variable is an error, and `utils/_colors` and `utils/_typography` silently duplicated `utils/_variables`; delete duplicates rather than aliasing them. Verify a Sass refactor by diffing the compiled CSS with comments stripped before and after (comments from `@use`d modules move), not by eye.
