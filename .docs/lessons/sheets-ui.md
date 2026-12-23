# Lessons: sheets-ui

Sheet/dialog templates, ApplicationV2 parts, accessibility, partials, ids, listeners.

## Templates and rendering

- **A new Handlebars partial must be in `preloadHandlebarsTemplates`** (`helpers/templates.mjs`), or the whole sheet
  throws `Failed to render Application` with no mention of the partial (vitals strip). `template-partials-preloaded.test.mjs`
  guards it; check the preload list first when a sheet will not render.
- **Check a template is rendered before elevating it.** Four actor partials (`traits`, `bio-traits-tab`, `ebb`,
  `ebb-drop-zone`) were only preloaded, never included. Grep `{{> ...}}`; delete dead markup instead of restyling it
  (`template-inline-styles.test.mjs` fails on unreferenced templates).
- **Inside `{{#each}}` a plain variable resolves on the row, not the sheet.** `{{#unless hideEquipToggle}}` read
  `item.hideEquipToggle`. Use `@root.<name>`; only a render-the-real-sheet test caught it.
- **A `root: true` part loses its wrapper element.** Foundry does `element.replaceChildren(...template.children)`, so
  theme classes on the template's outer div never reach the DOM and every rule scoped to them matched nothing, while a
  static harness looked perfect. Check the live DOM and add classes in `_onRender` (`helpers/item-theme.mjs`).
- **A hand-written sheet can compute the right value and never show it.** #377: the Threat sheet bound stat inputs to
  `.value` and never showed `.total`, so Gear effects looked unapplied, though the math (shared with Operatives) was right.
  A fix verified on a shared partial does not reach a separate hand-rolled template; check each and add a render test per
  sheet type. Same lesson for helpers keyed to a markup contract: the NPC sheet gave only one tab `role="tab"`, so
  `#syncTabAccessibility` skipped the rest. Audit every template that must satisfy the contract.
- **Don't let a visibility gate hide the thing under test.** `{{#if (or field.max field.value)}}` hid the Luck/FLUX boxes
  for an all-zero test actor; seed one gating field (`stats: { flux: { value: 2, max: 5 } }`).
- **No fallback literals for labels.** `loc !== key ? loc : t.label` made untranslated tab labels look translated. Put the
  key in config; a scan for `title:`/`label:` literals found more.

## UI that misleads

- **A correct mechanic reads as a bug when the UI hides it.** #356: the "Shield Craft Succeeded" checkbox gated shield PV
  but had no explanation. Make the control impossible when meaningless (`showShieldCraftOption`) or explain it at the point
  of use (`*` plus tooltip), not just in docs.
- **Show the arithmetic.** #390: a chat `Base 3` next to a sheet `→5` looked like power armor was ignored; it was
  5 − Stunned − wounds. Reproduce by hand against every contributing field before blaming the pipeline, then show the
  breakdown (`buildSkillRollModifierBreakdown` in the dice tooltip).
- **Visibility rules written as special cases miss unlisted combinations.** #421: Ebb Heal (no HP formula, 1 wound) got a
  card with no buttons. Write one test per real rulebook entry and look for any entry yielding zero controls.

## Dialogs and listeners

- **A bare `<form>` in an ApplicationV2 dialog submits natively on Enter** and reloads Foundry (#429). `bindEnterToConfirm`
  (`helpers/dialog-keyboard.mjs`) maps Enter to confirm. Test new dialogs by keyboard; set a `window` marker before
  pressing Enter and assert it survives.
- **Dialog actions go outside the scrolling part,** and windows need `window.resizable: true`; clamp opening height to the
  viewport (`xp-dialog.mjs`).
- **A hook-driven re-render can eat typing.** The Combat HUD re-rendered between `fill()` and `blur()`, so `change` never
  fired. Skip refresh while an input has focus and run it on `focusout`. Treat timing-dependent failures as races.
- **A delegated listener's `ev.currentTarget` is the root,** not the clicked element (`XPDialog` #472). Pass the matched
  element, test through the real control, and key by `data-skill-id`, not a `select.value` that can be empty.
- **Drive UI sync from the full control list, not a sparse state map** (#473): deleted keys were never revisited, leaving
  stale badges. Put the per-row decision in a pure helper and test "undo back to empty".
- **Route toasts through one helper taking a language key.** ~100 of 120 notifications were English literals with
  inconsistent severity; one door makes it testable (scan for direct `ui.notifications`, check keys and placeholders).

## Accessibility

- **A click listener alone is not keyboard access.** `<a>` without `href` and `role="button"` without a key handler are
  unreachable; use a real `<button>` or `action-keyboard.mjs` and verify by tabbing. SVG has no `.click()`; dispatch a
  `MouseEvent`. Restore focus after a re-render.
- **Ids must carry the document id** (`sla-{{item.id}}-<field>`, `-{{actor.id}}`): fixed ids collide when two sheets are
  open and `for`/`aria-controls` point at the first. `regression-accessibility.spec.js` fails on duplicates.
- **A live region announces only changes inside it:** wrap the whole reading in one `role="status"` `aria-atomic="true"`.
  Mark the field behind an error `aria-invalid` and move focus to it.
- **Clean rich text after enrichment, and escape toast values.** `TextEditor.enrichHTML` keeps the markup the author wrote, so a notes field with an `on*` attribute, a `<script>` or a `javascript:` link rendered for every viewer (checked live). The sheet now runs `foundry.utils.cleanHTML` on the result (`module/helpers/enrich-html.mjs`). Toasts render their text as HTML, so `notify` escapes its string values. Check a render path with a probe on the real sheet, not just the enrichment output: a clean enrichment result can still reach the DOM through another route.
