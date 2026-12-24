# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

New entries go under `## [Unreleased]`.

## [Unreleased]

## [2.29.0] - 2026-12-24

### Changed

- **Luck and XP dialog text is translated.** The Luck reroll and modifier notes on chat cards, and the XP rank labels, now come from the language files. French gets the Luck dialog strings; they were in English before.
- **The Edit/Play header switch is styled from the stylesheet.** Its layout was set inline in the sheet script. The computed layout and colours are unchanged.
- **Margin of success has one table.** The weapon roll and the Luck recalculation read the same MOS table, so their damage and effect text cannot drift apart. No change to results.
- **Local variables no longer shadow the `t` translation helper.** Three call sites named a local `t`; they are renamed. No behaviour change.
- **Chat card handlers bind the actor as a constant.** No behaviour change; the two handlers never reassigned it.

### Fixed

- **Chat card notes only print their own emphasis.** Notes are printed as markup, and a card's stored notes can be edited by its owner, so a tag other than the helpers' own (for example an image with an error handler) is now shown as text, both when the card is made and when the GM changes the difficulty.
- **One bad document no longer stops a world data update.** Each document is migrated on its own. If one fails, the rest still update, the GM gets a notice naming the failed documents, and the update is tried again on the next load.
- **Item lists no longer write to Item documents.** Weapon, armour, discipline and Ebb formula rows gained display fields (damage, clip size, labels) directly on the Item documents while the sheet and combat HUD rendered. Those values now live on the rows the templates read.
- **Opening or re-rendering an actor sheet no longer writes to the actor.** The sheet and combat HUD filled in missing sections and synced Active Effect conditions onto the document during render. They now work on a copy, so the document is no longer changed by viewing it.
- **A difficulty change applies the head wound from the GM's recorded target.** The head wound on a weapon card at 4+ hits is taken from the target the card recorded when it was posted, not from the card's editable flags, and a card records it once. The wound goes through the same path as the original roll.
- **A Luck reroll to 4+ hits applies the head wound.** It uses the same wound path as the original roll, including the GM relay for targets the attacker does not own, and a card records the wound once, so a later reroll does not apply it again.
- **Weapon ROF rerolls rebuild the roll with Foundry's public API.** The posted total follows the rerolled die, as before, without writing Roll's private total. Players see the same result.
- **Wound relays use the targets the GM recorded when the card was posted.** A player who edits the targets on their own card can no longer point a relayed wound at another actor. A card the GM never recorded applies no wound.
- **Actor notes and item descriptions are cleaned before they are shown.** Event-handler attributes, script elements and `javascript:` links written into a notes or description field no longer reach the sheet, for any viewer.
- **Toast text escapes the names it is given.** A toast built from an actor, item or token name shows any markup in that name as text.
- **Leftover comments in the encumbrance code are removed.** No behaviour change.
- **The once-per-turn movement lock applies on every client.** A move is recorded on the combatant, so a reload or a second client no longer lets the combatant move again in the same turn.
- **Damage formulas are no longer evaluated as code.** Static damage formulas are now read by a small arithmetic parser instead of JavaScript evaluation, in every damage label and roll path. Formulas that are not plain arithmetic keep their text as written. Versions since 0.23.0 contain the earlier evaluation.
- **Dice detection checks for dice notation.** A variable containing the letter `d` (such as `@dmgMod`) now resolves to its value instead of showing raw.
- **Weapon minimum damage no longer writes Roll's internal total.** The raised total is passed to the damage card, and the posted roll keeps its die result.
- **Chat Apply buttons no longer parse token names as HTML.** The Apply labels are built from an icon and a text node, so a token or actor name with markup is shown as text.
- **Luck keeps a card's success-die modifier.** Spending Luck or changing difficulty on a card with a success-die modifier (cover, aiming, prone) now reports the same success total as the original card.
- **Luck amounts must be whole numbers you can pay.** A negative, fractional or non-numeric amount is refused, and an amount above your Luck is capped at your Luck.
- **An Ebb cast with no discipline no longer spends flux.** The discipline is checked before flux is deducted.
- **Explosive cards keep their damage button after a Luck reroll.** The card is flagged as an attack roll, as its template already was.
- **An explosive item is used up only once its card is posted.** A roll that throws no longer consumes the item.
- **Discipline and skill ranks keep their type when capped.** A rank above the maximum is capped as a string, as the schema stores it.
- **Wound and head-wound relays check the sender.** The GM's client applies a relayed wound only to the target of a chat card the sender authored for an actor they own, and a relayed head wound only when the sender owns the attacker. The target is taken from the card, not from the message.

## [2.28.0] - 2026-12-21

### Added

- **Damage and heal cards show the dice breakdown.** The damage total is now a toggle, like the attack card's success die. Expanding it shows the formula, each die, the roll total before the weapon minimum, and a "raised to minimum damage" line when the minimum applied. Collapsed by default. ([#548](https://github.com/VacantFanatic/sla-foundry/issues/548))

### Fixed

- **Attack card damage button shows the weapon minimum.** A static damage formula below the weapon's minimum showed `0` on the attack card while the damage roll was raised to the minimum. The label now applies the same minimum, including after a Luck reroll. ([#547](https://github.com/VacantFanatic/sla-foundry/issues/547))
- **Weapon minimum damage now applies to Extra Damage, Inflict Wound and Luck-rebuilt damage buttons.** The minimum was only read from the damage button's attribute, which those buttons did not carry, and a Luck spend dropped it. Weapon attacks now store `minDamage` on the card, and every re-render rebuilds from those flags. Cards created before this fix keep their previous behaviour. ([#547](https://github.com/VacantFanatic/sla-foundry/issues/547))

## [2.27.2] - 2026-12-14

### Fixed

- **Luck reroll no longer adds damage to skill checks.** Rerolling skill dice on a plain skill check (including combat skills such as Pistol rolled outside an attack) showed "+1 damage" and a DAMAGE button. Only attack, explosive and Ebb damage cards now show damage after a reroll. ([#544](https://github.com/VacantFanatic/sla-foundry/issues/544))

## [2.27.1] - 2026-12-14

### Changed

- **Verified with Foundry 14.371.** `system.json`'s `compatibility.verified` moves from 14.367 to 14.371, the build the test suite runs on.
- **CI tests against the newest Foundry v14 release on every run (CI only).** A new `foundry` job reads which build the `felddy/foundryvtt:14` image currently holds, pins all six e2e shards to that exact build, and names it in the run summary, with a warning when it is newer than `system.json`'s verified version. The Foundry download is cached per build and fetched once per new build before the shards start, so a version bump no longer sends six shards to foundryvtt.com at once (the HTTP 429 failures on #540).

### Fixed

- **Only the GM sees the difficulty buttons on chat cards.** The Adjust Difficulty row (TN 4 to 16) on skill and stat cards showed for every player, though only the GM can use it. It is now removed from the card for anyone who is not the GM.

## [2.27.0] - 2026-12-14

### Changed

- **Green difficulty buttons on chat cards (#530).** The TN 4 to 16 buttons on skill and stat cards now use a green text colour (new `--sla-success-text` token, softer than the neon luck green) in place of the muted grey, in both themes. They still turn white on hover and focus.

### Fixed

- **Guards for the difficulty buttons on chat cards (#530).** Chat cards tell the browser they are dark (`color-scheme: dark`), and the difficulty buttons drop the native button skin and keep their text fill tied to their colour, so a browser or OS theme cannot paint them black (#530). The chat card contrast tests now also run in Firefox, and CI keeps screenshots of the difficulty buttons with the Foundry, system and browser versions.

## [2.26.1] - 2026-12-12

### Fixed

- **Chat card headings and roll totals meet WCAG AA contrast in the New theme (#530).** The heading and the roll total took the outcome frame colour as text. On the New theme's slate card that colour was 3.2 to 4.5:1 (the accent heading 3.17:1, the heal heading 3.68:1, the fail heading and the depleted-clip label 4.49:1). Each outcome now sets a lightened `--sla-chat-accent-text` token for its text (`--sla-accent-text`, `--sla-success`, `--sla-danger-text`, `--sla-warning`, `--sla-heal-text`), and the frame colour is kept for borders. In the Original theme the headings and totals move to the same lighter tints: they already passed (5.3:1 at the lowest) and now measure 7.0:1 or higher. Measured on the rendered chat log in both themes: every text role now clears its threshold.
- **The difficulty buttons on Skill and Attribute chat cards are readable again (#530).** The TN 4 to 16 buttons were reported as black text on their dark chip. Core Foundry does not override them in either colour scheme (now checked in the light interface scheme too, at rest, hovered and focused), so their light text is now pinned at the chat log's specificity, which a module's chat button rule no longer outranks. Red warning text on chat cards (such as the note when Ebb effects fail to apply to the caster) now uses the lighter red: the frame red was 3.9:1 on the New theme's slate card and is now 5.3:1 (8.5:1 in Original).

## [2.26.0] - 2026-12-10

### Fixed

- **Players no longer hit a world migration error on load.** The world data migration now runs only for the GM. A failed migration is logged and reported, and no longer stops chat from starting for that session (#515).
- **A tactical wound roll on an NPC you do not own no longer fails.** The wound update was written from the player's client, which Foundry refuses for actors the player does not own, so the damage roll was blocked. The wound flags are now relayed to the active GM, who applies them. If no GM is online, the roll is not made and a notice says so.
- **An equipped armor with resistance no longer throws when an actor has no `system.armor`.** The armor default now runs before the armor loop that reads it. An unused import in the migration module was also removed.
- **Vehicle actors are migrated (#517).** The migration that backfills `notes`, `skill` and `dimensions` on vehicle actors sat inside the character/NPC guard, so it never ran. Existing vehicles now get those fields on the next migration. The per-actor update moved to a pure helper (`getActorMigrationUpdate`) with unit tests.
- **A missing HP value no longer hides dead or critical status.** An actor with no stored HP value was read as `NaN`, so the Dead and Critical checks silently evaluated to false. A missing value now counts as 0 HP. The play-mode stat colour for a missing stat total also no longer reads as debuffed.
- **Flaky e2e wounds spec on CI shard 5/6 fixed (test-only).** The observer and owner clients join at once, and specs that join a second client in `beforeAll` get a 300s hook budget, so a slow login sequence no longer times the hook out.

### Added

- **Project context doc for contributors.** `.docs/CONTEXT.md` summarises the architecture, data models and migration versioning, sheet setup, roll and socket patterns, test and format commands, conventions and known gotchas. `CLAUDE.md` links to it.

## [2.25.1] - 2026-12-06

### Fixed

- **An invalid SCL is no longer silently replaced.** A character whose stored SCL is not a valid value (for example `18K.5`) used to be reset to 10 plus the award when a BPN was paid, with no warning. The payout now leaves the SCL alone, warns the GM, and notes the invalid value on the ledger line. The sheet shows a warning icon beside an invalid SCL. The migration rewrites valid but non-canonical values (`9a.0` becomes `9A`), leaves invalid ones untouched, and lists them in a warning.

## [2.25.0] - 2026-12-06

### Added

- Traits: Advantage/Disadvantage type select, a Gain / Cost per Rank value, and a trait point balance (Disadvantages minus Advantages, target 0) on the Traits tab with a warning when not 0. Existing traits are migrated (#501). The trait sheet and Traits tab no longer show an XP Cost, and the Annotation Record fields stay aligned when the Gain / Cost per Rank label wraps.
- **Money ledger (#497).** Characters have a transaction log (`system.moneyLedger`) of earnings, purchases, debt payments, adjustments, conversions and reversals; credits and unis change only through it. 10 unis = 1 credit.
- **BPN payouts.** Blueprint News has a numeric reward, a payment method (credits or unis) and a Completed state. The GM's _Complete and pay out_ button picks which player characters are paid; everyone gets the same reward. Existing rewards such as "75c" fill the new reward field on migration.
- **Automatic debt deduction.** The Debt field is the percentage of income deducted (0 to 30%), not an amount owed: it follows the Debt trait (10% per rank) and is read-only. Credit earnings have that percentage deducted as a separate ledger line (rank 2 on a 75-credit earning deposits 60); unis are cash and skip it. World settings _Automatic debt repayment_ and _Debt repayment per rank (%)_; the ledger window has an on/off toggle.
- **Purchases.** Priced items have a price currency (credits or unis) and a _Buy_ button on owned items; a shortfall is converted from the other currency (rounded up to a whole credit). Players log their own purchases from the **Ledger** window (opened from the finance box); the GM can undo any line (a reversal line is added, nothing is deleted). XP credit costs are recorded automatically.
- **GM ledger window.** Scene-control button (next to the game clock) to add earnings, adjust, pay debt, convert and undo on any character.
- **Item Piles support.** The system registers its own Item Piles integration (credits primary, unis at 10:1, per-item price currency); NPCs gain credits/unis to act as merchants. Item Piles is added as a recommended module. Balance changes made outside the ledger are recorded as ledger lines.

### Changed

- **SCL** — new characters start at SCL 10; the value is read-only on the sheet (GM click-to-edit,
  enforced on update). Completing a BPN advances each payee's SCL by the new **SCL award (tenths)**
  field with carry through the ladder. NPCs no longer have SCL. New world setting **Manage SCL
  manually** lets players edit SCL and stops BPN payouts changing it. Migration seeds empty SCL
  and BPN awards (#503).
- **The Blueprint News footer is tidier.** The card's printed reward and SCL change sit side by side, and the payout has its own group: amount to pay, payment method, Completed and a full-width _Complete and pay out_ button. A BPN with no numeric amount pays the number printed on the card instead of 0.
- **The money ledger opens in its own window from the finance box (#497).** The Ledger tab is gone: a **Ledger** button in the sheet's finance box opens a window per character, laid out like the XP dialog. The GM can add, edit, delete and undo lines (balances follow the change). Players get purchase tracking: log a purchase, see where the money went by category, and browse purchase history. Converting unis and credits is a pop-up from either view. The GM scene-control button asks which character to open.
- **Inventory tab is cleaner.** The long carry-state hint is now an info icon next to the heading (hover for the explanation), hands in use and the Hands field share one compact row, and the duplicate _Equipped_ badge is gone: equipped rows get a green edge and the check icon. Rows have consistent image tiles, left-aligned names, aligned Qty/Wt columns and evenly spaced actions.

### Fixed

- **BPN payout could not pay anyone, and could pay twice (#502).** The _Complete and pay out_ dialog only listed characters with a player owner, so worlds that assign characters to players without owner permission saw an empty list. It now lists every character, with player characters pre-selected, and asks before paying a BPN that is already Completed.
- **Docs-only pull requests are no longer stuck on the required e2e checks.** The e2e job is skipped for documentation changes, so the six required `e2e (shard N/6)` checks never reported and auto-merge waited forever. A stand-in job now reports those names as passed when only docs change.

## [2.24.1] - 2026-12-04

### Fixed

- **GM roll visibility badge no longer wraps into a tall narrow column.** On chat cards the badge (for example _GM only — roller cannot see_) was squeezed beside the name and time. It now stays on one line, on its own row when the header is tight.

## [2.24.0] - 2026-12-04

### Added

- **Items have three carry states: Owned, Carried, Equipped (#485).** Owned items are not on the character (no encumbrance, not in the Combat loadout), Carried items weigh you down but are not in use, Equipped items are in use. Each state has its own icon and row colour on the Inventory tab, which has a stash control for leaving an item behind. Existing equipped items stay Equipped and everything else becomes Carried, so current encumbrance does not change.
- **Hand limit.** A character can equip two one-handed weapons or one two-handed weapon (weapons have a Hands field; characters have 2 hands, editable on the Inventory tab). Natural weapons never count: Punch/Kick, Teeth/Claws, or any weapon marked _Natural weapon_. World setting _Limit equipped weapons to hands_.
- **Automatic dual wielding.** The attack dialog preselects dual wielding when two Pistol weapons are equipped, applies the penalty (-2 same target, -4 different targets) to all dice, reduces it to 0 / -2 for the Ambidextrous trait, and refuses non-Pistol weapons, suppressive fire and aiming. World setting _Automatic dual wielding_ turns the automation off for manual play.

### Changed

- **Merging a PR no longer forces every other open PR to resync and re-run CI.** The `Main Branch protect` ruleset no longer requires branches to be up to date; CI still runs on `main` after every merge. The workflow also runs on `merge_group`, ready for a GitHub merge queue if the repo ever moves to an organization.
- **The Combat loadout lists equipped items only, and equipping happens on the Inventory tab.** The equip toggle is gone from the character's Combat tab and Combat HUD (NPCs keep theirs). Thrown explosives stay listed while Carried.
- **The dual wielding penalty applies to all dice, not only the Success Die**, as the rulebook says.

## [2.23.1] - 2026-12-04

### Fixed

- **Roll visibility labels are translated into French.** `lang/fr.json` had no `SLA.RollVisibility.*` keys, so French users saw the English text for the whole group. The four choices keep their distinct meanings: _MJ et moi_ (the roller sees the result) and _MJ seul_ (the roller does not).

## [2.23.0] - 2026-12-04

### Changed

- **The XP dialog hides Ebb discipline improvements for non-Ebonites.** A character who is not an Ebonite can't use the Ebb, so the discipline panel and the _Learn new discipline_ list no longer appear when buying upgrades. Ebonites see it as before. The Ebonite check (species name contains "ebonite") is now shared with the Ebb tab.
- **The pending stat increase is easier to see.** It is now a highlighted badge reading _Pending: +1 rank_ with the change (for example _0 → 1_), instead of a small "+1" that looked like the button.
- **SCSS builds without Sass deprecation warnings.** `src/scss` moved from `@import` to `@use` / `@forward` (`@import` is removed in Dart Sass 3.0). The compiled CSS rules are unchanged. The duplicate `utils/_colors` and `utils/_typography` partials, which repeated variables in `utils/_variables`, were removed.

### Fixed

- **XP ledger records newly learned skills and disciplines.** Committing _Learn new skill_ or _Learn new discipline_ charged the XP but wrote no ledger entry (and never added the item to the sheet). It now logs a Skill/Discipline entry (-2 XP) and adds the item at rank 1.
- **XP dialog adds the cost of a skill or discipline upgrade.** Choosing _Increase to Rank N_, _Learn new skill_ or _Learn new discipline_ left Total XP cost at 0, so Commit upgrades had nothing to commit. The selection never reached the cost calculation; it now does. Picking _No change_ again also clears the cost now.
- **Downtime stat improvements: -1 now clears the pending indicator.** After +1 then -1 on a stat, the cost went back down but the green "+1" stayed and -1 stayed enabled. The row now always matches the pending state, and +1 is disabled once a stat has its one rank queued.

## [2.22.0] - 2026-12-03

### Changed

- **Roll visibility choices say who sees the roll.** "Private GM" and "Blind GM" were easy to mix up. The roll dialogs now offer _Everyone sees it_, _GM and me (players do not see it)_, _GM only (I do not see the result)_ and _Only me_, and the GM badges read _GM and roller_, _GM only — roller cannot see_ and _Only roller_. The README and world settings doc have a table of who sees what. Behavior is unchanged.
- **Item sheets no longer show Qty on armor and weapons.** They are single items, so the field only caused confusion. Quantity stays on gear, drugs, explosives and clips, where it is the stack count, and on clips it is now labelled _Clips in stack_ so it is not mistaken for the clip size. Existing data is untouched.

## [2.21.0] - 2026-12-01

### Added

- **Optional "New" theme (per user).** A new client setting, _Sheet and chat theme_ (`uiTheme`), switches sheets, dialogs, chat cards and the Combat HUD between **Original** (the default, unchanged) and **New**, a clearance-form look drawn from the 2nd edition book: midnight and slate-blue surfaces, navy small-caps header bars (burgundy on Threat sheets), double-ruled boxes, pale form fields with dark type on actor sheets, Josefin Sans with a Garamond-style serif for prose, and a dimmer terminal green. It switches at once with no reload. Fonts are self-hosted (SIL Open Font License, `assets/fonts/`). Item sheets take the same slate panels, double rules, small-caps headers and pale fields, and keep their per-type accent colours. The Edit/Play switch in the window header and the translucent accent tints now follow the theme too (they were fixed orange). NPC and vehicle sheets get burgundy section bars with white small caps, with ochre kept for labels. Search fields are pale like the other form fields, and the notes editors are midnight instead of black. Ebb formula and discipline fields are readable on the pale field, and the vehicle and NPC bar titles render consistently. Chat cards become slate with a double rule in the outcome colour and small-caps titles, and roll dialogs get a double-ruled window, a small-caps title and pale form fields.
- **A vitals strip above every Operative tab.** HP (as a progress bar with its numbers), the wound count and the active conditions, including Critical, now show above the tabs, so you no longer open the Combat tab to see how hurt a character is. It is a read-only summary; editing stays on the Combat tab. The HP bar is a real `progressbar` for screen readers.

### Changed

- **The Operative sheet opens narrower, at 680px (was 850px).** The header no longer overflows at that width: the left column takes what the portrait and Finance columns leave instead of a fixed 70%, which had pushed Finance (and its Credits field) past the window edge. You can still resize the sheet.
- **The six condition toggles form a 3 × 2 grid** on the Combat tab and in the Combat HUD, instead of a wrapping row that collapsed into one tall column in a narrow window. In the HUD, the vitals now sit above the body diagram and the grid so nothing is cut off.
- **The vehicle sheet header is tidier.** The logo and the name sit on one row (as on the NPC sheet) instead of the name stacked under the logo, the name field runs the full width, the stat boxes use "Armor PV" instead of a label that wrapped onto three lines, and their values are centred.
- **The Experience row on the Main tab** now shows the XP total as plain, display-only text next to a filled button labelled "XP" (it was a coin icon beside a form-field-looking box). The two are the same height.

### Fixed

- **Magazine sheet: Clip Size and Ammo Type line up.** The Clip Size label wraps to two lines ("Clip size (override)"), which dropped its input 16px below the Ammo Type select beside it. The fields in a row now share label, control and hint rows, so the controls stay level however a label or hint wraps.
- **Low-contrast text on the Threat, Operative and chat-card surfaces.** Text that used the frame accent colour (the Threat sheets' maroon, the Operative sheet's orange) was 2.4 to 4.0:1 on the dark panels, under the 4.5:1 minimum. It now uses the existing lighter accent-text colour: the Combat tab's WEAPONS bar and the vehicle and NPC weapon names, the rating values (Body, Brains, Bravado), and chat-card titles and icons. Original's orange text is slightly lighter as a result; fills, frames and buttons are unchanged. The Edit/Play switch's inactive label is lighter, and in the New theme the Credits and Debt fields use darker green and red on the pale field (they were 1.5 and 2.4:1), the damage result's title and final-loss figure are lighter, and the toxicant card's brown header strip sits on the navy used by the other bars.
- **The New theme's section bars have the book's diamond** before the title (drawn in CSS, New only).
- **The wound diagram is bigger** (128px tall, was 86px) on the Combat tab and in the Combat HUD, so the narrow limbs are easier to hit. The keyboard path is unchanged.
- **The sheet no longer renders the unused Biography and Appearance text on every render.** The fields and their data are untouched.
- **The system's styles no longer restyle Foundry's own windows.** Rules for `select`, `.form-group`, `.rollable`, the ProseMirror editor toolbar and the `.sheet-*` classes were written without a scope, so Foundry's own dialogs and Configure Settings picked up the system's dark dropdowns and form spacing while this system's world was open. They are now scoped to the system's sheets, dialogs, chat cards and Combat HUD. The system's own windows look exactly as before (checked by comparing the computed styles of about 7,000 elements across sheets, dialogs, chat and the HUD in both themes); only Foundry's windows change, back to Foundry's own look.
- **About 600 lines of unused styles removed.** Rules for classes that no template or module uses (old catalogue, academic-paper and dossier-paper layouts, flex and grid utilities, a stub item theme, dead Finance and wound-list rules, v1-only window rules, unused Sass mixins and variables) are gone. Nothing on screen changes: the computed styles of the system's own windows are identical before and after.
- **Duplicated style rules merged.** Twenty rules (the stat boxes, side boxes and rating fields, the tab rail, condition toggles, wound diagram and summary, finance fields, the granted-skill chips, firing-mode rows and others) were defined twice, in two places, and the final look depended on which came last. Each is now one rule. The computed styles of the system's own windows are identical before and after, including edit mode, wounds and conditions, and hover and focus states.
- **Stat roll cards no longer read "STR CHECK CHECK".** The stat roll passed a label that already ended in CHECK and the card added another. The title is now "STR CHECK".
- **Accessibility fixes on sheets.**
    - Tab, tab-panel and field ids (the LAD box, the effects search, the weapon, armor and Blueprint News toggles) are unique per document. Two open sheets used to share ids, which sent `aria-controls`, `aria-labelledby` and label clicks to the wrong sheet.
    - The Combat tab HP bar is a real `progressbar`, as in the new vitals strip.
    - A rollable skill or trait name is a button inside its table cell. A `button` role on the `<td>` itself replaced the cell's table semantics.
    - Wound slots and condition toggles on a character you only observe are marked disabled and do nothing. They used to run an update that Foundry rejected (a console error and a dead control).
    - The Edit/Play switch has a 2px keyboard focus ring in the theme's accent colour (Foundry's own was 1px).
- **Empty and no-result states, and a confirmation before deleting an effect.**
    - A search on the Effects tab of a character, NPC or item sheet that matches nothing now says "No effects match your search." instead of showing a blank list.
    - The Luck dialog says when a roll has no skill dice to reroll, the XP dialog says when there is no XP history, and an Ebb discipline with no formulae says so.
    - Deleting an Active Effect from an actor sheet now asks first, like deleting an item or removing a species, since an effect can carry stat bonuses.
- **Hard-coded English moved into the language file.** The Combat HUD's INIT label, the NPC stat roll labels, the "Target number" labels on the difficulty buttons, the Arm/Leg in "Inflict Arm Wound", and the XP ledger's entry types (which showed raw words like `stat`) are now translatable. A test fails if a template puts English in an `aria-label`, `title`, `placeholder`, `alt` or `data-label`.
- **Small text and controls.** Labels and headings that rendered at 9–10px (stat abbreviations, column heads, Initiative, the Edit/Play letters, the NPC and vehicle labels) are now at least 11px, and the XP button and the Edit/Play switch are at least 24px high, so they are easier to read and hit.

## [2.20.0] - 2026-11-30

### Added

- **Drugs can heal on use ([#423](https://github.com/VacantFanatic/sla-foundry/issues/423))** — drug items have two new optional fields, _HP regained on use_ and _Wounds healed on use_. Using a dose applies them through the Ebb heal path (HP capped at max, wounds cleared head-first, heal card with undo), so Kick Start works as written. Additive fields with defaults; no data migration. Detox effects remain a manual GM step.

### Fixed

- **The success-die breakdown on roll cards now starts collapsed (#444).** Foundry strips the `hidden` attribute
  from stored chat messages, so the breakdown always rendered open. It is now collapsed with a CSS class, which
  survives; click the success total to expand it. Cards posted before this change keep their open breakdown.
- **Removed the `renderChatMessage` deprecation warning.** The heal/undo button-lock handler was registered on the
  jQuery-era `renderChatMessage` hook, which Foundry v13 deprecates (removed in v15) and warns about on every chat
  render. It now uses `renderChatMessageHTML`.

## [2.19.0] - 2026-11-29

### Added

- **Combat HUD (optional, off by default): run a combatant's turn without opening its sheet.** A single docked panel
  (`module/apps/combat-hud.mjs`) shows the active combatant's HP bar, wounds, conditions, one-click stat and
  initiative rolls, weapons with Attack / Damage / Reload / Equip, armor, a collapsible skill list, the current
  target and an **End turn** button. It follows the turn order, switches when you select a single token, and can be
  pinned to one actor; arrows step through owned combatants. Turn it on with the per-user setting **Use the Combat
  HUD**; it then opens from a crosshairs button in the combat tracker header, **Shift+H**, `game.sla.openCombatHud()`
  / `toggleCombatHud()`, or automatically on combat start (**Open Combat HUD when combat starts**, on by default but
  only applies once the HUD is enabled). While the HUD is off, none of those entry points appear and the API calls
  only show a notice. Controls reuse the sheet's own action handlers, so rolls, gates and ammo behave exactly as on
  the full sheet.

### Changed

- The sheet's HP bar / wound count / condition-sync context moved into a shared `buildVitalsContext`
  (`module/sheets/actor/combat-context.mjs`) used by both the actor sheets and the Combat HUD.
  `createEphemeralSlaSheet` is now exported and gives the unrendered sheet a working `isEditable` and a no-op
  `render`, so owner-only actions (reload, item edit) no longer throw on it.
- **The Blind GM Roll toggle in the sheet header is a compact icon button.** It was a bordered "Blind" pill whose styling never applied on current Foundry windows, so a clicked button showed Foundry's orange focus outline and looked switched on when it wasn't. Off is now a dim eye; on is an orange struck-through eye with a tint and a small dot. The tooltip and screen-reader label still say whether it is on.

## [2.18.1] - 2026-11-29

### Fixed

- **Damage card breakdown is readable again.** The Raw damage, PV reduction and Final HP loss rows picked up Foundry's own dark `dt`/`dd` colour and were near-invisible on the dark chat card; they now use the card's light text. Disabled chat buttons (such as a tactical choice already used) are also easier to read.
- **Toxicant infection chat card uses the same label/value list as the other cards.** The test line is now a definition list (`dl.sla-chat-facts`), matching the drug and reload cards.
- **Stale e2e tests brought back in line with the markup.** The damage-card, NPC stat-roll and weapon-portrait specs were updated for the current card layout, roll-modifier dialog and Foundry v14 file picker. The actor-sheet visual regression spec now skips until baseline images are committed instead of failing every run.
- **Ebb Formula and Ebb Discipline sheets now get their spectral window.** The purple void background, pale text, purple frame and purple field borders were written against a class the sheet never carries, so these two sheets looked like plain grey item sheets. They now apply. The same cleanup removed 21 other dead selectors: the discipline tab layout (it already had a working twin rule), the species/package/skill/trait window and field restyles and the species/package drop-zone borders (the shared item sheet styles already produce the same look), and the Ebb white-glow field text shadow. The "Field Manual" stamp on the Skill sheet is slightly darker blue so its label meets 4.5:1 contrast. A unit test now fails if a bare `.item.<type>` selector comes back.

## [2.18.0] - 2026-11-28

### Changed

- **The Play/Edit stat-mode banner is gone from the middle of the operative sheet.** Play mode (the normal state) now shows nothing extra; Edit mode shows a small "Editing base scores" tag on the top edge of the stats strip. Screen readers still get the full sentence, and the E | P switch in the window header explains itself on hover.
- **Stylesheet colours now come from shared tokens.** About 420 hard-coded hex colours across the actor sheets, item sheets, item themes, chat cards and dialogs were replaced with `var(--sla-*)` tokens (a neutral grey ramp, status, Ebb, info, heal and warm accents). Near-duplicate colours were merged, so a few surfaces and text colours shift by a few levels; nothing is meant to look different at a glance. The lighter dim text token (`#9494a4`) now meets 4.5:1 on the sheet panels, and unequipped loadout rows are no longer almost invisible.
- **Remaining English labels in code are now translatable.** The inventory group headings (Weapons, Armor, Explosives, Ammunition, Drugs, Gear), the "Other" skill group, the Luck dialog window title, the "Add to hotbar" menu entry, the sheet names shown in Foundry's sheet picker ("SLA Operative Sheet" and the rest) and the actor tab config labels now come from the language file. Stat abbreviations (STR, DEX and so on) and stored fire-mode names are unchanged.
- **Removed four unused actor-sheet partials and the last inline styles.** `traits.hbs`, `bio-traits-tab.hbs`, `ebb.hbs` and `ebb-drop-zone.hbs` were loaded but never rendered by any sheet (the live Traits and Ebb tabs use `traits-tab.hbs` and `ebb-tab.hbs`), so they were deleted rather than restyled. The remaining inline styles on the main tab, the NPC sheet header and Initiative field, and the Disciplines header moved into the stylesheet. Only render-time gauge widths stay inline.
- **The combat tracker now shows who has already moved this turn.** A small walking icon (with a tooltip and screen-reader name, no extra text) appears on a combatant's row once their movement is used. The state is stored on the combatant, so every player sees it, not only the one who moved; it clears when the turn or round changes and when a move is undone.
- **Status effect names are translatable, and Critical has its own icon.** Prone, Stunned, Blind, Burning, Bleeding, Immobile and Critical were bare English strings; they now come from the language file. Critical no longer shares the skull icon with Dead.
- **Chat message text is translatable and consistent.** The text inside chat cards now comes from the language files: the reload, drug, toxicant and damage-result cards, the outcome lines ("Standard hit", "MOS 2: choose an effect", "HEAD SHOT"), roll notes (ROF, defended, recoil, long range, low ammo, blast and deviation), damage-card flavor, the roll modifier labels and the dice breakdown. Label/value pairs in those cards are now proper lists that a screen reader announces as pairs. Wording is consistent ("damage" is spelled out, no stray exclamation marks, plain notes in sentence case); the dramatic call-outs stay in capitals. The new Situational Modifier dialog from the roll visibility work matches the other dialogs (wrapping labels, no inline styles, translatable). A message is written in the language of whoever made the roll, and cards already in the chat log keep their old text.
- **Notifications are consistent and translatable.** Every toast now comes from the language files (about 100 were hard-coded English). The "SLA |" and "SLA Industries:" prefixes are gone, "See console for details" is replaced by what failed and what to try ("Couldn't roll the damage. Try again."), and messages are written the same way: sentence case, a full stop, and what to do next. Severity is consistent too: a blocked action that you can fix (out of ammo, not enough Luck or Ebb, a stat requirement, no target selected, an unequipped weapon) is now a warning rather than an error or plain info, and errors are kept for unexpected failures. The "You are out of Frag Grenades" plural guess is fixed, and the clip wording now matches the sheets ("clips", not "magazines").
- **World settings are clearer, grouped by topic and translatable.** Setting names no longer start with "Enable" (a checkbox already says on or off) and say what they do, for example **Limit movement to once per turn** and **Automate explosive throws**; hints lead with the effect and say what turning the setting off does instead of repeating "when enabled / when disabled". They are listed by topic (combat, ranged attacks and ammo, explosives, content and data), and all setting names, hints and choice labels now come from the language files. **Seconds per combat round** only accepts whole numbers of zero or more, and saving a **Training packages compendium** ID that does not exist or is not an Item compendium now warns the GM right away. Setting keys are unchanged, so existing worlds keep their values and macros that read a setting are unaffected. `.docs/WORLD_SETTINGS.md` now documents the previously missing training packages setting and is checked against the settings in a unit test.
- **The Game Clock is announced and keyboard-friendly.** Screen readers now hear the new date and time as one reading when the clock moves (before, only the date was announced), the Advance and Rewind rows are named groups, and each panel is a labelled group. A set-date error now marks and focuses the field it is about instead of leaving focus on the Set date button. The window starts on its first preset button and returns focus to where you were when it closes. The time uses equal-width digits so it does not jitter, and the preset buttons show compact text (`+10m`, `+1h`, `+8h`, `+1d`) in one row of four per direction, with forward and backward icons replacing the "Advance" and "Rewind" captions (the full wording is the tooltip and the accessible name), because the full words did not fit four to a row.
- **Item sheets are easier to read and fully labelled.** Field labels no longer fade to 80-85% opacity (about 4:1) in the type themes, drop-zone and empty-state hints use the brighter muted grey, the Species accent is lightened so its section titles pass, and the Blueprint News colour-code sidebar is readable in its default, grey and jade colours. Every field is now tied to its label (clicking the label text focuses the field, and screen readers announce it), the firing-mode, movement, stat-limit and resistance fields have individual names, icon-only buttons have names, and decorative icons are hidden from assistive tech. The item portrait can now be changed with the keyboard, and the tab links show a visible focus ring.
- **Dialogs are consistent, readable, localizable and keyboard-friendly.** The Attack, Throw, Reload, Ebb cast, Luck and XP dialogs no longer use inline styles; they share one set of theme-driven classes with brighter muted text, a stronger border on fields and buttons, and a visible focus ring. Controls are grouped (each group is announced with its name), every field's label now wraps it so clicking the text focuses it, and the rule effect of an option (e.g. +2, -1 SD) is shown the same way everywhere. Every dialog now has a Cancel button (several only had the window's close control), the primary button icon matches the action, focus starts on the first field and returns to where you were when the dialog closes, and the thrown-explosive dialog no longer shows fire mode, aiming or dual-wielding options that do not apply to it. Delete and remove confirmations name the item and say what else will be removed (a species or package also removes the skills it granted), and item names in them are escaped. All dialog text, titles, buttons and XP messages come from the language files.
- **Actor sheet text is easier to read and fully localizable.** Field labels use a lighter accent (the old orange and the NPC/vehicle crimson were about 3.6:1 and 2.4:1 on the panels), empty states, hints and column heads use the brighter muted grey, and no label or badge is smaller than 11px. The NPC skills table, whose names and headers were nearly invisible dark-on-dark, is readable again. Stat names, section headings, column heads and the NPC and vehicle sheet labels now come from the language files, abbreviations (STR, PV, IR, Qty, Wt.) show their full name on hover and to screen readers without adding visible text, and every sheet input now has an accessible name.
- **Chat cards share one look and are easier to read.** Roll, damage, reload, drug and toxicant cards now use the same frame, header and button styles, driven by theme colours instead of inline styles. Muted text is brighter (it failed contrast on the black chat rows), Luck is a quiet secondary button instead of the loudest element, and each card has one clear main action. The roll total is now a real button with a chevron that opens the dice breakdown, and works with the keyboard. Chat card labels (Success Die, Skill Dice, Tactical Choice, Luck, difficulty names) are localizable. Cards already in the chat log keep their old markup.
- **Actor sheet icons are clearer without adding any text.** Tab icons are colour-coded (Combat red, Inventory blue, Effects amber, Traits green, Ebb purple). Combat row actions have their own tones (Attack orange, Damage red, Reload blue or amber when empty), and Damage and Reload fade until you hover the row. Equipped is now a filled check versus a hollow circle, and the weapon-type icon no longer repeats the Attack crosshair. Condition icons are dimmed versions of their own colour at rest, with a ring when active, and the automatic Critical indicator has a dashed border so it does not look clickable. Resting greys that failed contrast were replaced, row-action hit areas grow to 24px, decorative icons are hidden from screen readers, and Ebb rows gained accessible names.

### Fixed

- **The Spend Experience Points dialog can be resized, and its buttons are always visible.** The window had no resize handle, and Cancel / Commit sat at the very end of the scrolling content, so on a long skills list or a short screen they were below the fold. Only the panels scroll now and the footer is pinned; the window also opens no taller than your screen.
- **The Status & wounds panel layout is back.** A stylesheet edit in this release cycle removed the health-row layout, the HP bar, the wound diagram and the encumbrance warning rules, so the panel stacked into one tall column with a stretched HP field, no HP bar and no body diagram. They are restored, and a test now fails if any of those layout rules disappears.
- **Weapon sheets now have a themed header like the other item types.** The header was an almost-black gradient with no motif; it now has a warm steel tint and a rail-slot motif along the bottom edge.
- **Item sheet headers are consistent again.** Species, Training Package and Blueprint News had a flat black header with a thinner frame, and the Ebb Formula and Ebb Discipline headers had no tint at all (their rule targeted a class the sheet never carries). Every item header now has the same height, a 4px frame and a themed gradient; only the tint and motif differ.
- **The Blueprint News card is easier to read.** The tall colour-code side rail (which truncated the colour name and left a large empty block) is now a compact strip under the masthead with the colour code and rating side by side, the colour shown as the strip's edge and named in words. The two reference panels stack so their headings no longer wrap, and the flags and reward fields line up in the footer.
- **Damage and reload buttons in the combat loadout visibly recede.** At rest they take the neutral dim tone and regain their colour when the row is hovered or focused. The previous opacity fade was too faint to notice; fading the colour keeps them at 4.5:1 contrast.
- **Item sheets finally show their per-type theme.** The drug, weapon, armor and other item sheets lost their themed header, frame and stripe because Foundry discards the template's wrapper element (`sla-item-root` / `<type>-theme`) when a sheet part is mounted as the root, so none of the per-type styles could match. The sheet now puts those classes back on its content area after every render. The colour merge had also flattened several theme gradients; their exact colours are restored as `--sla-tone-*` tokens.
- **The item and actor name fields no longer show a bounding box when the sheet opens.** Focus is shown as an accent underline instead, so keyboard focus stays visible.
- **Names with markup can no longer inject HTML into chat messages.** Target, item and actor names were placed into chat notes and flavor text without escaping, and the cards print those unescaped. They are now escaped.
- **The actor sheet can now be used with the keyboard alone.** Rolls, edit, delete, equip, reload, damage, condition toggles, wound slots, compendium links and similar icon actions were `<a>` elements with no `href`, so they could not be reached with Tab or activated with Enter/Space. They are now focusable, announced as buttons, and activated by Enter or Space (with a visible focus ring), and focus returns to the same control after the sheet re-renders. Tab selection state is also now set for read-only viewers. This covers the NPC and vehicle sheets too, where the NPC stat and Initiative dice icons also now have accessible names.

## [2.17.0] - 2026-11-28

### Added

- **Per-roll visibility for every roll** (Public, Private GM, Blind GM, Self). Weapon, explosive and Ebb dialogs get a **Roll Visibility** select that defaults to the chat bar's mode. The stat and skill roll dialogs get the same select (a client setting, **Show roll visibility in stat and skill roll dialogs**, hides it), and **Alt-clicking** a stat or skill roll preselects Blind. A **Blind** toggle in the character and NPC sheet header makes your rolls blind until you switch it off, including hotbar rolls. The roller of a blind roll sees "Blind roll — result hidden"; the GM sees a Blind, Private GM or Self badge on those cards. Toxicant infection tests follow the same visibility. French strings are not translated yet, and as in core Foundry the hiding is client-side.
- **With Dice So Nice installed, dice are no longer animated on screens that may not see a roll.** Blind rolls are hidden from non-GM players (including the roller) and GM-only or self rolls from everyone they were not sent to. A client setting, **Hide Dice So Nice dice on rolls you cannot see**, turns it off. The dice faces are not changed to "?".

### Changed

- **Damage rolled from a roll card now keeps that card's visibility** (public, GM-only, blind or self) instead of following whatever the chat bar is set to when the button is clicked. A blind attack no longer produces a public damage roll.

### Fixed

- **Luck rerolls no longer show their Dice So Nice animation to everyone on a hidden roll.** Rerolling the Success Die or skill dice with Luck animated the new dice to every connected player, even when the roll was posted as GM-only, blind or self. The animation now follows the visibility of the roll card being edited.

## [2.16.0] - 2026-11-28

### Added

- **Skill rolls and stat checks now ask for a one-off Situational Modifier (+/-) before rolling** (issue #422), the same way Ebb casts and attacks already confirm first. Use it for good or bad conditions, GM-granted bonuses or choking instead of editing the actor's Roll Modifier or making a temporary Active Effect. The value is added on top of stat, rank, conditions, wounds and Roll Modifier, shows on the chat card as `Situational Modifier (+N)` when non-zero, and is kept in the roll so Luck re-rolls use the same total. The dialog opens from sheet rolls and from hotbar skill macros.

### Fixed

- **Pressing Enter in the Ebb cast dialog's Situational Modifier field no longer reloads Foundry** (issue #429). The browser was submitting the dialog's form natively, which navigated the page to `?situationalModifier=…`. Enter now confirms the roll, and does the same in the new skill/stat roll dialog and every other system dialog with a text or number field.
- **Ebb "Heal Rank 1: Heal Wound" now shows the Remove Wounds button** on a successful cast. A Heal formula with **Wounds to Remove** set and no HP formula posted a card with no buttons, so the wound could not be removed. Heal Injury, Healing Touch (`or`), Advanced Heal (`and`) and wounds-only Effect formulas are unchanged.
- **Player attacks that earn the automatic head wound no longer fail with "lacks permission" errors** when the target is a token the player does not own. The head wound is now relayed to the active GM's client when the attacker cannot modify the target (the manifest enables `socket`), and an actor's follow-up writes after an update (Stunned, Bleeding, HP clamp) run only on the client of the user who made the update instead of on every connected client.

## [2.15.0] - 2026-10-09

### Added

- **The Game Clock asks whether to end a running combat** when you move the clock forward an hour or more from its window (a preset button or Set date). Keep combat leaves it alone; End combat ends it. Smaller steps, rewinds and the `game.sla.advanceTime` / `setDate` macros never ask.
- **Set the game date and time** — the Game Clock window has a new **Set date and time** panel (day, month, year, hour, minute and a Set date button), and `game.sla.setDate({ year, month, day, hour, minute })` does the same from a macro. The window now also shows the current date, not just the time. Foundry's world calendar shows 29 February in different years than its own leap-year rule says; the control follows what the calendar displays.
- **A GM game clock, and effect durations in rounds, turns and game time** — a new hourglass button in the scene controls (GM only) opens a **Game Clock** window showing the world time, with buttons to advance or rewind by 10 minutes, 1 hour, 8 hours or 1 day. `game.sla.advanceTime(seconds)` and `game.sla.openGameClock()` do the same from a macro. A drug's Duration can now be written as game time (`2 hours`), combat time (`3 rounds`, `2 turns`), or `Scene` / `End of combat`; the effect starts when the drug is used and expires on its own, and once all of a drug's effects have expired the drug switches itself off and drops them.
- **New world setting, Seconds per Combat Round (default 5)** — each combat round now advances the game clock by this many seconds, and round-based effects used outside combat count down on the clock. The default is 5, the length of an SLA Industries round: change it if your table differs, or `0` to keep combat and the clock separate (a rounds-based effect outside combat then ends the next time the clock moves). **Existing worlds start advancing the clock during combat after upgrading.**
- **Choose when each item effect applies** — on gear, weapons, armor, drugs and Ebb formulas, every row of the item's Effects tab has a "when this effect applies" dropdown (While equipped / While owned / While active / When applied), so one item can mix triggers. Items keep their old behaviour until you change it; types with only one possible trigger show no dropdown.
- **Weapons and armor have an Effects tab again** — an Active Effect on a weapon or armor is copied onto the actor while the item is equipped (the same equip toggle Gear uses) and removed when it is unequipped. Explosives and magazines still have no tab.
- **Item Effects tab shows each effect's changes and disabled state** — every row now lists its change rows (e.g. `system.stats.str.bonus +2`) and a dimmed "Disabled" badge for disabled effects, so you no longer have to open each effect to see what it does.

### Fixed

- **"id … does not exist in the EmbeddedCollection" error when advancing the clock.** When a drug's last dose was used and its timed effects ran out, the system deleted the leftover effect copies at the same moment Foundry was recording their expiry, so the server rejected Foundry's write and showed a red error. Expiry is now recorded first and the copies are removed a moment later; the expiry passes also run one at a time per actor.
- **An hours-long effect used in combat never expired when its Expiry Event read Turn End** (or Round Start/End). For a game-clock duration those turn and round events are now ignored, so the effect expires as soon as the clock passes its length; only Combat Start/End is still waited for.
- **Drug chat card showed "Duration: Unknown"** when the length was set on the effect's Duration tab rather than in the item's Duration text. The card now falls back to the effect's duration (e.g. `3 rounds`), and the drug sheet's Duration field shows it as its placeholder while the text is blank.
- **Timed effects now expire when the game clock passes them, even in combat** — an effect created with a duration gets Foundry's default "Turn Start" expiry, so during a combat a drug set to 1 hour stayed active after the clock moved 8 hours, until its owner's next turn. The system now records expiry itself for clock-based durations (explicitly chosen expiry events such as Turn End are still respected), and also when a duration is typed in after the time has already passed. Moving the clock back brings an expired effect that is still on the actor back to life.
- **Expired effects are now visible, and used-up drugs clean up** — on the actor Effects tab an expired effect is dimmed with an **Expired** badge and an hourglass instead of a green "on" toggle, its remaining-time line is readable (it was dark text on a dark row), and a permanent effect no longer shows "None". An effect copied from a drug that has been used up shows the drug's name instead of "Unknown" and is removed once it expires.
- **Drug durations now actually apply, and expired effects stop counting** — a drug's Duration (e.g. "2 hours") was silently dropped when its effects were copied onto the actor, because the copy wrote a `duration.seconds` field that Foundry v14 no longer has, so every drug effect lasted until the drug was switched off. The copy now gets a real time-limited duration that starts when the drug is used. Separately, an effect that had expired (or was otherwise suppressed) still added its bonus to stats, rolls, HP and movement; the derived math now skips it, as disabled effects already were. A dice Duration such as "1d6 hours" is no longer misread as 1 hour. Note the world clock only moves when a GM advances it.
- **Items created already equipped (or active) now get their Active Effects** — a macro, import or compendium drop that created an item with `system.equipped: true` previously skipped the effect copy, and so did a plain `item.update` of `system.equipped` / `system.active`. The actor now syncs effects on any such change, and rapid equip toggling can no longer leave duplicate effect copies.
- **Deleting an equipped weapon, armor or Gear item now removes its Active Effects from the actor** — previously the copied effect stayed on the actor with no item left to unequip. Drugs are unaffected: a consumed dose's effect still outlasts the item.

### Changed

- **The Game Clock window now matches the other dialogs** — panels with header bars, outlined preset buttons and a single green action button, instead of a column of solid green buttons.
- **Item→actor Active Effect copying now goes through one method, `SlaItem#syncEffects(actor, event)`** — replaces `applyItemEffectsToActor` and `_removeEffectsByOrigin` (internal, undocumented; macros that called `applyItemEffectsToActor(actor)` should use `syncEffects(actor, 'equip' | 'activate' | 'grant' | 'manual')` for the item's type). No behaviour change.
- **Active Effects docs and item-sheet hint corrected** — the item Effects tab hint no longer claims native "transferable" behaviour (effects are copied onto the actor on equip/activate/grant), `DEVELOPER.md` no longer says "Add rows" only, and a supported-keys table was added to `DEVELOPER.md` and `item_setup.md`.

## [2.14.1] - 2026-10-06

### Fixed

- **Ranged weapons can no longer attack with an empty clip** (#410) — a weapon with 0 rounds loaded
  used to roll with a "Low Ammo (-2 DMG)" penalty (or with no check at all when Low Ammo Validation
  was off). It now refuses to fire until reloaded; the -2 DMG penalty applies only to partial clips.

## [2.14.0] - 2026-10-05

### Added

- **Clip Size and Loaded fields on the ranged weapon sheet** (#408) — a ranged weapon's clip size
  (`system.maxAmmo`, the book's "Clip" stat) and loaded rounds (`system.ammo`) were in the schema
  but not editable in the UI. Weapons also gain `system.loadedCapacity` (size of the clip last
  loaded; 0 = use the weapon's clip size), shown as the max in the combat tab ammo counter.

### Changed

- **"Magazine" is now "Clip"** (#408), matching the core book — item type name, sheet labels,
  reload dialog, chat card and notifications (EN and FR). The internal type key `magazine` is
  unchanged, so no existing items need migrating.
- **Reload no longer overwrites a weapon's clip size.** It now sets the loaded rounds and
  `loadedCapacity` from the clip's size, and a clip's **Clip Size (override)** defaults to 0, meaning
  "use the weapon's clip size". Existing clips keep their stored capacity as an override.

## [2.13.0] - 2026-09-26

### Added

- **`game.sla.reloadWeapon(weaponUuid)` and `game.sla.toggleItemEquipped(itemUuid)` public API**
  (#404) — reload a weapon or flip an item's equip/holster state by UUID, without an actor sheet
  open, for macros and external module integrations (e.g. Token Action HUD). Both mirror
  `game.sla.rollOwnedItem`'s validation style (UUID resolution, ownership check). `reloadWeapon`
  matches the sheet's single-magazine auto-reload behavior, and when a weapon has more than one
  linked, in-stock magazine, prompts with the same ammo-selection dialog the sheet's Reload button
  uses — a Foundry Application window that renders on its own, not tied to a sheet being open;
  returns `Promise<boolean>` indicating whether a reload happened, `false` if the dialog was
  cancelled. `toggleItemEquipped` applies to equippable types only (`weapon`, `armor`, `item`) and
  returns `Promise<boolean|undefined>` — the item's new state, or `undefined` if the toggle
  couldn't be performed. `SlaSimpleContentDialog` gained an `onClose` callback option to support
  this. Full reference for the entire `game.sla` surface now lives in
  [.docs/API.md](.docs/API.md).

## [2.12.0] - 2026-09-23

### Added

- **NPCs/Threats can be granted Ebb-style powers under a custom resource name** (e.g. Shi'an
  "Flow" instead of "FLUX"). A new `system.ebb.enabled` checkbox on the Threat sheet reveals a
  full Ebb tab reusing the same discipline/formula UI and roll math PCs already get (spend/regain
  the pool, MOS-based outcomes, the cast dialog); `system.ebb.resourceLabel` (blank falls back to
  "FLUX") renames every user-facing mention of the resource for that actor — the derived-stat box,
  the tab label, chat/dialog text — without touching the underlying `system.stats.flux` data path.
  New `resolveEbbResourceLabel` (`module/helpers/ebb-resource-label.mjs`) is the single source of
  truth for that label, threaded through `ebb-rolls.mjs`, `ebb-flux.mjs`, `roll-math.mjs`, and
  `luck-dialog.mjs`; tab visibility is decided by the new `shouldRedirectEbbTab`
  (`module/sheets/actor/sheet-ux-pure.mjs`), which generalizes the existing Ebonite-only gate to
  also cover this NPC flag.
- **New item type: Blueprint News (`blueprintNews`)** — models the mission bulletins ("BPNs")
  operatives use to get assigned and rewarded for jobs. Follows the same non-physical
  reference-item pattern as `species`/`package` (Details + Description tabs, no Effects tab):
  Departmental Authorisation, recommended Training Package, a Colour Code dropdown covering all
  eleven rulebook tiers (Blue through Platinum), Station Analysis/Third Eye News flags, and
  free-text Credits Reward/SCL Increase fields (ranges like "0.5 upwards" or "[D-NOTICE]" aren't
  plain numbers). Reference-only for now — rewards aren't auto-applied to any actor. The sheet
  layout mirrors the printed BPN card: a masthead banner, a main fields column next to a Colour
  Code side rail, and a footer bar for the flags/reward fields; the side rail's own colour
  switches to match whichever Colour Code tier is selected (Blue/Red/Jade/etc.), not just the
  item type's fixed accent. See [.docs/item_setup.md](.docs/item_setup.md) §10.

### Changed

- **Stat/skill check roll cards now show a breakdown of what makes up "Base"** (e.g. `Base 3 (STR
+5, Stunned -1, Wound Penalty -1)`) instead of a single collapsed number. Investigating #390
  ("Power armor not providing bonuses") found the armor-bonus math was correct all along — the
  roll's `Base` was the boosted stat total with wound/Stunned penalties correctly subtracted on
  top, but nothing in the chat card showed those components, so a boosted `→5` hint next to a
  lower `Base` looked like a bug. New `buildSkillRollModifierBreakdown`
  (`module/sheets/actor/roll-math.mjs`) mirrors `computeSkillRollModifier`'s arithmetic as a list
  of named contributors, rendered by `generateDiceTooltip` (`module/helpers/dice.mjs`) when
  passed; wired into STR/DEX/etc. stat checks (`stat-rolls.mjs`) and embedded skill rolls
  (`skill-rolls.mjs`). Weapon/Ebb/Explosive rolls are unchanged (different modifier shape).

## [2.11.0] - 2026-09-20

### Added

- **Undo button on the damage/heal result chat card** (#385): lets a GM reverse a mistaken or
  mis-targeted damage/heal application — HP, any degraded armor/shield resistance, and any
  Ebb-cleared wounds — without manually editing the actor. The result card records enough state
  in `flags.sla.undo` to reverse exactly what that application changed, validates nothing else
  touched those values in the meantime before reverting, and locks the button once used.

### Fixed

- **Ebb Discipline MOS damage bonus no longer stacks with the tier-3/4+ rewards.** The rulebook's
  "Ebb Disciplines & Margin of Success/Failure" table grants exactly one reward per skill-success
  tier — +1 damage at exactly 2 successes, a reuse-the-ability option at 3, and a FLUX regain at
  4+ — not an escalating damage bonus on top of those rewards. `getEbbMosDamageBonus`
  (`module/helpers/ebb-mos.mjs`) previously also added +2/+4 damage at 3/4+ successes; it now adds
  damage only at exactly 2 successes, matching the rulebook and the chat card text
  (`resolveEbbOutcomeText` in `module/sheets/actor/roll-math.mjs`).
- **Corrected `.docs/EBB_SYSTEM.md`**, which incorrectly documented Success Through Experience as
  applying to Ebb rolls; the rulebook and the actual code (Ebb rolls never go through the
  STE-aware `calculateRollResult`/`getMOS` path) agree that it does not.
- **"Apply to Selected" on the damage/heal roll chat card now actually targets the selected
  token.** Whenever the originating roll had already recorded a target (`flags.sla.targets`),
  `resolveEbbFormulaVictim` (`module/helpers/chat/damage.mjs`) applied to that recorded target
  regardless of which button was clicked, making "Apply to Selected" indistinguishable from
  "Apply to Target." The `type === 'selected'` case is now checked before falling back to the
  recorded target, so selecting a different token and clicking "Apply to Selected" overrides it
  as intended.

## [2.10.0] - 2026-09-19

### Added

- **Move (Closing/Rushing) now highlights when boosted by an Active Effect**, on both Operative
  and Threat sheets: the value's text/border recolors (reusing the `--sla-success` token already
  used for the core-stat effective-value hint) whenever an Active Effect contributes a nonzero
  bonus to `system.move.closing`/`.rushing`. No numeric delta is shown, just a visual "this is
  modified" signal — matching the recent #373 fix that made these Active Effects actually apply.
- **Ebb MOS-3 "reuse" outcome now actually applies a modifier, via a pre-roll confirmation
  dialog (#380):** casting an Ebb Discipline formula now opens a confirmation dialog with a
  generic **Situational Modifier** input before rolling. The rulebook's MOS-3 outcome ("may use
  the same Ebb Discipline ability again within 5 minutes, at -3 Formula Rating") is implemented
  as a **+3 roll modifier** — mathematically equivalent since success requires `roll >=
targetNumber` — entered by the player when applicable, rather than the system automatically
  tracking eligibility/the 5-minute window. The same input covers any other one-off situational
  modifier (e.g. a house-ruled penalty for choking). Also fixes the MOS-3 chat flavor text, which
  previously said "(-3 FLUX)" instead of describing the actual Formula Rating mechanic.

### Changed

- **Modernized roll/confirmation dialog styling with a "flavor" system:** the Attack/Throw,
  Reload, Luck, XP, and generic confirm dialogs now share one visual shell
  (`.sla-dialog-window.dialog` in `src/scss/components/_dialog.scss`) instead of each having its
  own ad hoc inline styles, with a `flavor-<name>` class (`action`, `confirm`, `danger`,
  `resource`) driving a consistent accent color, header icon, and primary-button color per dialog
  type. `SlaSimpleContentDialog` takes a new `flavor` option; `LuckDialog`/`XPDialog` are always
  `resource`. New `--sla-success`/`--sla-danger`/`--sla-info` design tokens replace scattered
  hardcoded hex colors, and a dead `.dialog-buttons .dialog-button` CSS rule that matched nothing
  in the actual markup was removed. No field, button, or behavior changed — purely visual.

### Fixed

- **Threat (NPC) sheet didn't show a Gear item's Active Effect stat bonus (#377):** equipping a
  Gear item with a `system.stats.<STAT>.bonus` ADD Active Effect correctly updated the actor's
  derived `.total` and rolls on both Operative and Threat actors, but the Threat sheet's stat
  table (`templates/actor/actor-npc-sheet-v2.hbs`) only ever displayed the raw base
  `system.stats.<STAT>.value`, never `.total` — unlike the Operative sheet's shared
  `stat-row.hbs` partial. This made a correctly-applied bonus look like it never applied. Fixed by
  adding an effective-value hint (reusing the existing `sla-stat-effective-hint` style) to the
  Threat sheet's stat table whenever the AE-boosted total differs from the base value.
- **Active Effect changes on `system.move.closing`/`system.move.rushing` never applied (#373):**
  an Ebb Formulae (or any other) Active Effect targeting Closing/Rushing directly applied
  correctly to stats like STR/DEX but had no effect on movement, because `_calculateDerived`
  unconditionally recomputed both fields from species base + Athletics + armor bonus each pass,
  overwriting whatever core's own Active Effect application had just written. Fixed by resolving
  each field's Active Effect contribution fresh every pass (`computeActiveEffectKeyValue`) and
  folding it into the movement calculation instead of being clobbered by it.
- **Apply Damage / Apply Ebb Effects / Remove Ebb Wounds chat buttons silently no-op against a
  world actor with no token (#379):** `resolveActorFromUuid` (`module/helpers/chat/damage.mjs`)
  assumed every UUID it received was a Token UUID and unconditionally read `.actor` off the
  resolved document. When given a plain Actor UUID instead (no token/scene involved), `fromUuid`
  returns the `Actor` document itself, which has no `.actor` property, so the helper returned
  `null` and every caller's `if (!victim) return;` guard silently aborted — no HP damage applied,
  no Active Effect copied, no wounds cleared. Fixed by accepting both Token and Actor UUIDs.
- **Checked/unchecked checkboxes changed visual footprint instead of staying flush:** the shared
  checkbox styling (`src/scss/sheets/_actor.scss`, used by actor sheets, item sheets, and dialogs
  including the Luck dialog's dice-reroll selector) applied an `outline` only to the unchecked
  state, which draws outside the box's border edge and made the unchecked footprint visibly
  larger than the checked one — so toggling a checkbox looked like it jumped/resized instead of
  staying in place. Fixed by applying the same outline in both states, so only the fill color
  changes on check.

## [2.9.4] - 2026-09-17

### Fixed

- **Weapon/Armor Active Effects never applied when auto-equipped on drop onto an NPC:**
  `shouldAutoEquipDroppedItem` auto-equips a Weapon/Armor item dropped onto an NPC (Threat) sheet
  by writing `system.equipped: true` directly and creating the embedded item
  (`createEquippedItem`, `module/sheets/actor/actor-drops.mjs`), bypassing `SlaItem#setEquipped()`
  — the only place that also calls `applyItemEffectsToActor()` to copy the item's embedded Active
  Effects onto the actor. Characters never hit this path (items are always created unequipped and
  require the manual equip toggle, which does call `setEquipped()`), so the gap was NPC-specific:
  a GM dragging an already-effect-bearing item (e.g. powered armor granting a stat bonus) onto an
  NPC saw it show as equipped with none of its effects actually applied. Fixed by having
  `createEquippedItem` call `applyItemEffectsToActor()` on the newly-created item, matching what
  `setEquipped()` already does for the manual-toggle path.

## [2.9.3] - 2026-09-17

### Added

- **"Ignore Armor PV" checkbox on the Apply Damage chat card (#362):** lets a GM bypass a target's
  armor PV (and any equipped shield) entirely for a single hit, e.g. the Dream's Rift Claws/Teeth
  (p. 202). A per-attack, live toggle — the same pattern as "Shield Craft Succeeded" — rather than
  a weapon-item property, so it covers any one-off "this hit ignores armor" call.

### Fixed

- **Item/Gear Active Effects still never applied to the actor (#369):** the #363 fix wired
  `SlaItem#setEquipped()` to sync a Gear item's effects onto the actor when equipped, but the
  Inventory tab's equip toggle (the only UI control that calls it) only ever rendered for Weapon
  and Armor rows (`templates/actor/parts/inventory-tab.hbs`) — Item/Gear had no way to be equipped
  from the sheet at all, on either the character or NPC sheet, so the effect was never reachable in
  practice. The toggle now also renders for Item/Gear rows.

## [2.9.2] - 2026-09-17

### Added

- **`system.hp.bonus`: a flat HP Max bonus via Active Effects** (e.g. a Gang Colours-style trait
  granting +5 HP), mirroring the existing `system.rollModifier.bonus` pattern. Resolved once per
  derived-data pass so it's included in both the wound/critical condition projection and the
  final HP Max calculation — a standing bonus survives the recompute instead of being overwritten
  by it, the same class of fix as the Gear/Trait Active Effects work below.

### Fixed

- **Gear and Trait Active Effects never applied to the actor (#363):** an Item/Gear item's
  embedded Active Effect (e.g. `system.stats.<STAT>.bonus`, type Add) only ever reached the actor
  if something explicitly copied it over — that copy was wired up for Drugs, Toxicants, and Ebb
  Formulas, but never for the plain Equip toggle. Equipping/unequipping a Gear item now syncs its
  effects onto the actor (`SlaItem#setEquipped`), the same mechanism already used for drugs.
  Traits now do the same on grant/revoke — a trait's effect applies for as long as the actor owns
  it, regardless of how it was added (drag-drop, Create Item, compendium import).

### Changed

- **The item sheet's Effects tab is now only shown on types that actually apply it:** Item/Gear,
  Trait, Drug, Toxicant, and Ebb Formula. Weapon, Armor, Explosive, Magazine, Species, and Package
  no longer show an Effects tab — nothing in the system ever read what was put there, so it looked
  like a working control while silently doing nothing. Powered armor's stat bonuses are unaffected
  and still use the existing Mods/DEX Cap/Init Bonus fields (§7B/C of `.docs/item_setup.md`).

## [2.9.1] - 2026-09-16

### Fixed

- **Active Effect change modes other than Add were silently ignored on stats and the global roll
  modifier (#359):** `system.stats.<key>.bonus` and `system.rollModifier.bonus` only recognized
  Foundry's "Add" change type when computing derived totals — "Subtract" (the reported repro:
  an Active Effect using Subtract on `rollModifier.bonus` applied no penalty at all), "Multiply",
  "Downgrade", "Upgrade", and "Override" (all genuine, unmodified Foundry v14 Active Effect Config
  options) contributed nothing. Both fields now apply every enabled matching change row in
  priority order, mirroring Foundry's own `Actor#applyActiveEffects` semantics
  (`module/documents/derived/active-effects.mjs`). The chat-card roll breakdown for skill/stat/Ebb
  rolls also now calls out the standing roll modifier's contribution as its own `Roll Modifier
(±N)` note when nonzero, instead of folding it invisibly into the opaque "Base" number.

### Changed

- **Shield Craft Succeeded checkbox clarity (#356):** The "Shield Craft Succeeded" checkbox on the
  Apply Damage chat card is now hidden entirely when the resolved target has no equipped shield
  armor item, since it has no effect in that case. A shield's PV on the Combat loadout tab (both
  operative and threat sheets) is now marked with a `*` and a tooltip noting it only applies when
  the shield actually blocked that hit, since it was being read as an unconditional bonus.
- **README overhaul:** Restructured with a table of contents, fixed a broken developer-guide link
  (`DEVELOPER.md` → `.docs/DEVELOPER.md`) and a dead reference to a nonexistent `.docs/wiki/`
  folder, added Contributing/Documentation sections linking to `CONTRIBUTING.md` and `CLAUDE.md`'s
  doc map, refreshed feature/version/compatibility details to match the current release, and noted
  that bundled compendium packs contain names/mechanical values only, not Nightfall Games'
  copyrighted rules text.

## [2.9.0] - 2026-09-14

### Added

- **Shield PV bonus on Armor items (#351):** Armor items can be flagged `isShield` with separate
  Melee/Ranged PV values that stack additively on top of the wearer's body armor PV, automatically
  selected by the attacking weapon's Melee/Ranged type. A shield only mitigates a given hit when
  it's equipped _and_ the new "Shield Craft Succeeded" checkbox is checked on the Apply Damage
  card for that attack (reflecting a Shield Craft skill roll narrated at the table) — so it can
  block one attack and not the next without re-equipping. A shield tracks its own Resistance
  independently from body armor, so it can be worn down and destroyed on its own (e.g. the PP949
  Breacher Shield).
- **Standing roll modifier (`system.rollModifier.bonus`), settable via Active Effect:** Previously the only way to apply a persistent penalty/bonus to rolls was per-stat (`system.stats.<key>.bonus`), which only affects rolls using that specific stat, or the weapon/explosive attack dialog's "Generic Modifier" field, which was pure UI state re-typed every roll with no link to actor data. A new `system.rollModifier.bonus` field (character/NPC data models) sums enabled Active Effect `Add` rows the same way core stats do (`sumActiveEffectAddsForKey`, `module/documents/derived/active-effects.mjs`) into `system.rollModifier.total`. Skill checks, stat checks, and Ebb rolls (none of which have a dialog) fold it directly into their modifier math (`computeSkillRollModifier`/`calculateEbbModifier`, `module/sheets/actor/roll-math.mjs`); the weapon/explosive attack dialog now prefills its "Generic Modifier" field from it instead of a hardcoded `0`, so it applies by default while staying editable per roll. No UI field to set it manually — Active Effects are the intended way to apply it.

### Fixed

- **Shield Armor Damage was wrongly split across body armor and the shield on the same hit
  (#351):** `computeArmorMitigation` degraded both the wearer's body armor `system.resistance`
  and an actively-blocking shield's `system.resistance` by the full AD on the same hit. Per the
  rule text (e.g. the PP949 Breacher Shield: "all AD will be inflicted against it"), the two pools
  are mutually exclusive per hit — an actively blocking shield absorbs 100% of the AD and the
  wearer's body armor is untouched that hit; body armor only degrades when no shield is actively
  blocking. The result chat card's "PV Reduction" line was also fixed to show the true combined
  PV (body armor + shield) instead of only the body armor's PV. Verified fixed in the `pre-2.9.0-rc2`
  pre-release build.
- **Damage/heal chat result cards could render before the message was actually created:**
  `postDamageResultChat`/`postHealResultChat` (`module/helpers/chat/damage.mjs`) called
  `ChatMessage.create({ content })` without `await`, so callers like `applyDamageToVictim`/
  `applyHpHeal` could resolve before the result card was actually written to `game.messages`.
  Both call sites now `await` the create.
- **LAD checkbox (and other fields) cleared on Actor sheet Edit/Play mode toggle (#348):** The LAD
  checkbox on the character header was bound to `system.bio.lad`, a field that never existed in
  `SlaCharacterData`'s schema (the real field is `bio.ladAccount`) — `TypeDataModel` silently drops
  unknown submitted keys, so the checkbox never actually persisted, and any re-render (including
  the Edit/Play mode toggle) exposed the always-empty result. Fixed the binding, and added a
  generic unit test (`tests/unit/form-field-schema-conformance.test.mjs`) that scans every
  `name="system...."` binding across all templates against the real schemas, which caught three
  more pre-existing instances of the same bug: `system.finance.debt` (character sheet), `system.
quantity` (armor and weapon item sheets), and `system.typeNote` (generic item sheet) — all fixed
  by adding the missing schema field.
- **Ebb Formula sheet missing AD/ROF/Recoil fields (#349):** The Ebb Formula item sheet had no way
  to enter the AD (Armor Damage) value, even though `system.ad` already existed in the schema and
  was already read by the damage-roll chat card — the field was simply never rendered in
  `item-ebb-formula.hbs`. The same was true of `rof`/`recoil`. Fixed by adding an Attack Shape
  toggle (`system.formulaShape`: `ranged`/`blast`) to the sheet, mirroring the weapon sheet's
  melee/ranged toggle: Ranged formulas show Damage/Min Damage/AD/Range/ROF/Recoil, Blast formulas
  show Damage/Min Damage/AD/Kill Zone/Max Blast (new `system.blastRadiusInner`/`blastRadiusOuter`
  fields, matching `SlaExplosiveData`'s existing ones), so weapon-style and grenade-style Blast/
  Telekinesis/Thermal Formulas can both be modeled. The unused, never-rendered `system.skill`
  field (superseded by the existing `system.discipline` drop-zone) was removed from the schema.

## [2.8.8] - 2026-09-13

### Added

- **Testing-coverage expansion (vehicle/NPC sheets, dialogs, accessibility, visual regression, unit coverage reporting):**
  New E2E regression specs for the previously-untested vehicle sheet (`regression-vehicle-sheet.spec.js`), a
  dedicated NPC/Threat sheet spec (`regression-npc-sheet.spec.js`, including regression guards for the 2.8.5
  duplicate-`name`-attribute and 2.8.7 read-only-max-HP bugs), and the five sheet-triggered dialogs — XP, Luck,
  Attack, Reload, and the generic Simple Content dialog (`regression-dialogs.spec.js`) — none of which previously
  had any UI-level test coverage. The item sheet's tab rail now gets the same `role="tablist"`/`aria-selected`
  accessibility treatment the actor sheet already had (`module/sheets/item-sheet.mjs`,
  `templates/item/item-sheet-v2.hbs`), the NPC sheet's tab rail/panels get the same treatment consistently across
  all five tabs (previously only the Combat tab had it), and the Luck/XP/Simple Content dialogs gained
  `role="dialog"`/`aria-label`. The old manual actor-sheet screenshot capture spec is replaced by
  `regression-visual-actor-sheets.spec.js`, using Playwright's `toHaveScreenshot` diffing (now also covering the
  vehicle sheet) instead of just saving PNGs for manual review. Unit test coverage is now measurable via
  `npm run test:unit:coverage` (c8), reported non-blocking in CI. A new, opt-in `e2e` CI job runs the E2E
  regression suite against a live Foundry instance when a maintainer configures Foundry license secrets (see
  `.docs/AGENTS.md`); it's scoped to same-repo branches/PRs only and starts `continue-on-error` during a trial
  period. No production behavior changes.
- **Reload → ammo-modifier pipeline E2E coverage:** New regression test creates a real weapon and magazine item, calls the production `performReload()` handler, and verifies the weapon's `ammoType` persists through the real `SlaWeaponData` schema and that the ammo damage/AD/PV modifiers apply — closing a gap where the producing (Reload) and consuming (ammo modifier getters) sides were only unit-tested in isolation against hand-built mock objects.
- **Schema field-conformance guard:** New unit test (`tests/unit/schema-field-conformance.test.mjs`) asserts the item fields the Reload/ammo-modifier pipeline depends on (`ammoType`, `ammoCapacity`, `linkedWeapon`) are actually declared in `SlaWeaponData`/`SlaMagazineData`, and that the undeclared fields from a previous bug (`magazineId`, `attackDice`) stay out of the schema.
- **Broad test-coverage expansion:** Followed the audit above out to essentially every previously-untested exported function across `module/helpers/`, `module/sheets/actor/`, and `module/migration/` — the damage/heal/wound-clear/armor-mitigation pipeline, inventory stacking and item-link drop handlers, Active Effect application (drugs and Ebb formulas), the TN-adjustment and chat-card render flag round-trips, ranged-attack modifiers and range penalties, Ebb casting, weapon combat gating and the quick damage-roll assembly, actor-sheet drop handling (species/package/skills), inline sheet edits and the reload magazine-selection logic, the skill/explosive/sheet roll dispatchers, item categorization (`prepareItems`), the hotbar macro helpers, two migration steps, the `handleSheetClick` dispatcher, and the core attack-roll orchestrator (`processWeaponRoll`). 22 new or extended unit/E2E test files; no behavior changes except where noted below.
- **Vehicle sheet max-HP edit/persist coverage:** `regression-vehicle-sheet.spec.js` previously only asserted that `system.hp.max` _displayed_ the actor's initial value, mirroring the same edit-persistence gap the NPC sheet had before its 2.8.7 fix. A new test now edits the field and polls the actor document to confirm the change actually persists (it does — vehicles already share the NPC/Threat "GM-authored, not overwritten by derived data" HP-max behavior via `resolveDerivedHpMax`). No behavior change; closes the coverage gap.
- **Settings-menu toggle/persist coverage:** every other settings test read/wrote `game.settings` directly; a new test in `regression-sla.spec.js` flips a real checkbox in the Configure Settings UI and confirms it round-trips through `game.settings`, restoring the original value afterward.
- **Dedicated accessibility/keyboard-only spec:** new `tests/e2e/regression-accessibility.spec.js` drives sheet tab rails and a dialog by keyboard alone (Arrow/Home/End tab navigation, Escape-to-close), covering the two behaviors added below.
- **Tab rail keyboard navigation (Arrow/Home/End):** Both sheet tab rails (`nav.sheet-tabs[role="tablist"]`) already carried the correct WAI-ARIA `role="tab"`/roving-`tabindex` markup, but nothing implemented the WAI-ARIA APG "Tabs" keyboard pattern the markup promises — Tab reached the active tab, but Arrow/Home/End did nothing. New shared helper `module/helpers/tab-keyboard-nav.mjs` (`resolveTabKeyNavIndex` is pure and unit-tested; `bindTabKeyboardNav` wires it to the DOM) is now used by both `SlaActorSheet` and `SlaItemSheet`: ArrowRight/ArrowDown and ArrowLeft/ArrowUp move focus to and activate the next/previous tab (wrapping at the ends), Home/End jump to the first/last tab.
- **Escape-to-close on all five dialogs:** `XPDialog`, `LuckDialog`, and `SlaSimpleContentDialog` (which also hosts the Attack and Reload dialog content) all extend plain `ApplicationV2` rather than `Dialog`/`DialogV2`, so none of them had Foundry's usual Escape-to-close behavior — Escape did nothing on any of the system's own dialogs. New shared helper `module/helpers/dialog-keyboard.mjs` (`bindEscapeToClose`) is now wired into all three classes' `_onRender`.
- **E2E viewport raised to Foundry's own documented minimum (1366×768):** `playwright.config.js`'s top-level `use.viewport` said `1920×1080`, but the `chromium` project's `use: { ...devices['Desktop Chrome'] }` spread in that device preset's own `viewport: 1280×720`, which silently won the merge — every E2E test had actually always run below Foundry's minimum supported resolution, triggering its persistent "screen resolution too small" warning toast on every run (see `.docs/LESSONS_LEARNED.md`'s viewport entry). Both the top-level default and the `chromium` project now explicitly set `1366×768`; verified live that the warning is gone and re-ran 23 UI-heavy tests (actor sheets, dialogs, the new accessibility spec) back-to-back with zero failures. Left at 1366×768 rather than the originally-documented 1920×1080 — that larger jump was already found (same lessons-learned entry) to destabilize this sandbox's software-rendered Chromium.

### Fixed

- **New weapon and Ebb Formula items no longer ship with misleading pre-filled links:** `SlaWeaponData.skill` and `SlaEbbFormulaData.discipline` (`module/data/item.mjs`) declared `initial: 'pistol'`/`initial: 'blast'`, so every newly created weapon — melee included — and every new Ebb Formula started already linked to the wrong skill/discipline, contradicting the empty drag-and-drop zone `.docs/item_setup.md` documents. Both fields now start empty, matching the existing empty-by-default pattern already used by `SlaMagazineData.linkedWeapon` and `SlaEbbFormulaData.skill` in the same file.
- **Notes tab now shows an empty-state hint:** every other empty section on a sheet (Species/Package drop zones, Active Effects, Inventory) shows explanatory placeholder copy; the Notes `<prose-mirror>` editor rendered as a bare black box with no indication it was editable. Added a localized hint (`SLA.ActorSheet.NotesEmpty`) shown via `{{#unless system.notes}}` above the editor on the character, NPC, vehicle, and legacy bio-traits Notes panels, reusing the existing `.sla-empty-state` styling.
- **Removed a deprecated Foundry API read that fired on every actor render:** `resolveActiveEffectAddMatcher()` (`module/documents/derived/active-effects.mjs`) read `CONST.ACTIVE_EFFECT_MODES` via its default parameter to resolve the legacy pre-v14 numeric ADD mode. Foundry v14 wraps that property in a deprecation-warning getter that logs on every _read_, not just writes, so this fired on every derived-data pass for any actor with active effects. The function already hardcoded the legacy value (`2`) as a fallback, so the property read was unnecessary; it's now hardcoded outright with no behavior change.
- **Manually clearing Stunned no longer gets silently re-applied by an unrelated wound edit:** `SlaActor._calculateWounds()` (`module/documents/actor.mjs`) force-derived the displayed Stunned condition from the head wound on every render, overriding a GM manually clearing the Stunned status icon (representing rest/drugs/medical intervention, per the rulebook) as long as the head wound remained marked. Separately, `_handleWoundEffects()` re-evaluated the head-wound-driven Stunned Active Effect on _any_ wound field changing, not just the head field, so editing an unrelated wound (e.g. a leg) could resurrect a Stunned effect that had just been manually removed. Stunned now only re-derives from the head wound when the head field itself changes (`resolveStunnedFromHeadWound()` in `module/documents/derived/wounds.mjs`), and the displayed condition always mirrors the real Active Effect state.
- **Two E2E regression tests fixed after drifting from earlier changes in this release (CI-only, no production behavior change):** `regression-vehicle-sheet.spec.js`'s weapon-drop-zone test used an unscoped `.sla-empty-state` locator that matched two elements once the Notes empty-state hint (above) was added to the same sheet, causing a strict-mode violation; the locator is now scoped to the weapons section specifically. `regression-sla.spec.js`'s settings-checkbox-persist test shared its 60s budget with a 4-click Settings-navigation chain that alone takes ~50s in CI, leaving no headroom for the checkbox/Save/poll steps on top; its timeout is now 120s.

### Changed

- **CI skips build/unit-test/E2E on docs-only pushes to `main`:** A new `changes` job in
  `.github/workflows/main.yml` diffs each push against its previous commit; when every changed file
  matches a documentation pattern (`*.md`, `.docs/**`, `LICENSE*`), the `build` job (and, by cascade,
  the `e2e` job that depends on it) is skipped, since there's no code or test to verify. Pull request
  runs are unaffected — they always run the full pipeline, since that's what branch protection gates
  merges on.
- **`processWeaponRoll`'s aim-limit/condition-modifier logic extracted:** The inline aim-total-vs-skill-rank validation and prone/stunned/aim modifier application in `module/sheets/actor/weapon-rolls.mjs` moved into a new pure function, `applyWeaponAimAndConditionMods` (`module/sheets/actor/roll-math.mjs`), matching the existing `applyExplosiveRollAdjustments` pattern. Same behavior, now independently unit-tested.
- **`migrateTo200`/`migrateTo210` exported:** These two version-specific migration steps (`module/migration.mjs`) are no longer module-private, so they can be tested directly without invoking the full `migrateWorld()` orchestrator (which downloads a world backup file by default). No behavior change.
- **Stable releases no longer need a manual `download` URL edit:** `.github/workflows/release.yml` now patches `system.json`'s `download` URL to the exact tag being released at build time, mirroring the pattern `pre-release.yml` already uses for the pre-release channel. Removes a manually-maintained, version-bearing value from `.docs/RELEASE.md`'s stable-promotion checklist — the same class of drift this release already fixed once for `package-lock.json`'s version field.

### Removed

- **Dead roll boilerplate referencing undeclared item fields:** `SlaItem.roll()` was leftover Foundry template code, unreachable in practice (weapon attacks route through the Attack dialog, not this method), and read `system.magazineId`/`system.attackDice` — neither of which was ever declared on the weapon schema. Removed it, along with a dead `item.system.dmg` fallback (the real field is `damage`) left over in three damage-formula call sites.

## [2.8.7] - 2026-09-11

### Fixed

- **Threat (NPC) max HP could not be edited in the UI:** The max HP field on Threat sheets was hardcoded read-only, and even when bypassed, derived-data recalculation silently overwrote it every render with a `species base + STR` formula (defaulting to a base of 10 when no species item was present) — so any GM-entered value was immediately reset, and the wound diagram's "critical" state compared HP against that phantom value instead. Threat max HP is now a GM-authored, sheet-editable field like Luck/Flux, matching the rulebook's guidance that GMs may freely adjust NPC Hit Points. Character (PC) max HP is unchanged — still read-only and auto-derived from species + STR.
- **Bonuses to STAT not being applied (e.g. Combat Drug):** Active Effect ADD changes on `system.stats.<key>.bonus`/`.value` were never applied to the stat total, regardless of whether the effect was enabled or disabled. The summing logic only recognized the deprecated numeric `mode` field; Foundry v14's canonical field is the string `type` (e.g. `"add"`), with no `mode` field on newly-authored effects, so every real v14-authored ADD change was silently ignored. ADD bonuses now apply correctly whether authored through the v14 ActiveEffectConfig UI or present as legacy numeric-`mode` data on old worlds.

### Changed

- Bumped Foundry compatibility target (`compatibility.verified`) from 14.360 to 14.367. No system code changes were required — 14.364 through 14.367 introduced no breaking changes or removed APIs affecting this system. (Reviewed: editor/UI fixes, package manager changes, and a couple of new dev-facing hooks; verified this system's ActiveEffect ADD-mode summing logic is unaffected by 14.365's active-effect change priority fix.)

## [2.8.6] - 2026-09-11

### Fixed

- **Ammo AD/PV modifiers not applied in combat:** High Explosive's +1 AD, Shotgun Slug's -1 AD, and Armour Piercing's -2 target PV were all defined in `SLA.ammoModifiers` but never actually applied. The main Attack dialog ignored ammo type entirely, and the quick damage-roll button only applied the damage bonus — Armour Piercing rounds had no mechanical effect at all. All three ammo types now correctly apply their Damage/AD/PV modifiers in both attack flows and during armor mitigation.
- **Magazine ammo type default:** New magazines defaulted to an ammo type (`'std'`) that didn't match any configured type (`'standard'`), silently breaking ammo modifiers on freshly created magazines.
- **Ammo PV modifier lost on TN adjustment:** Adjusting an attack roll's target number (TN) after the fact rebuilt the chat card without preserving the loaded ammo's PV modifier, silently dropping Armour Piercing's effect on that roll.
- **Ammo modifiers never engaged through Reload:** Reloading a weapon never recorded what ammo type was loaded, so every ammo modifier fix above (and the display below) was unreachable in normal play regardless of what magazine was used — every shot behaved as standard ammo. Reloading now snapshots the magazine's ammo type onto the weapon, which the combat rolls read directly. **Note:** this snapshot only happens at Reload time — weapons already loaded before this update won't show any ammo modifier until reloaded again (even with the same magazine); this is expected, not a new bug. The GM will see a one-time in-app reminder after updating.

### Added

- **Clip cost reference hint:** The magazine item sheet now shows the ammo type's clip cost multiplier (e.g. "×1.5 of standard") next to the Ammo Type dropdown, reflecting the rulebook's High Explosive/Armour Piercing (+50%) and Shotgun Slug (+20%) costs. Informational only — magazine price is still set manually.
- **Visible ammo modifiers on combat chat cards:** The attack roll, damage roll, and hit-result cards now show which ammo type fired and, when it changes anything, its PV modifier and the resulting armor PV before/after — so High Explosive, Armour Piercing, and Shotgun Slug rounds are verifiable in play, not just in the underlying math. Standard-ammo hits are unaffected.

## [2.8.5] - 2026-06-16

### Fixed

- **Threat (NPC) sheet edits not saving:** The 2.8.4 "vitals moved to Combat tab" change added HP/Armor inputs to the shared wounds panel, but the Threat sheet header still rendered its own copy of those same fields. Duplicate `name` attributes in the same form corrupted the submitted data and silently dropped the whole update, so core stats, armor, HP, and movement edits appeared not to save. The header's redundant HP/Armor inputs are removed; the Combat tab's wounds panel is now the single source for those fields.

## [2.8.4] - 2026-06-11

### Changed

- **Vitals moved to Combat tab:** HP bar, Hit Points, and Armor PV now appear inside the Status & Wounds panel on the Combat tab. A horizontal flex row puts vitals on the left and the wound diagram + conditions on the right, grouping all combat-health state in one place.

## [2.8.3] - 2026-06-11

### Fixed

- **Dice breakdown toggle:** Clicking the success die result number on a roll card now correctly shows/hides the dice breakdown. The tooltip was generated with `style="display:none"` but the toggle handler checked for the `hidden` attribute, so the breakdown was never visible.
- **Wound tracking UI:** Interactive SVG paperdoll replaces checkbox/label wound list; wound diagram and condition toggles share a single centred row.

## [2.8.2] - 2026-06-10

### Added

- **Configurable Training Packages compendium:** New world setting _Training Packages Compendium_ lets GMs point the Package field click-handler at a world-level compendium. World compendiums are stored in the world folder and are never overwritten by system updates. If no compendium is configured, clicking the Package field now shows an actionable notification with setup instructions instead of a generic "not found" warning.

## [2.8.1] - 2026-06-08

### Changed

- **Actor sheet density pass:** Compact header (species/package grid, shorter finance inputs), icon-only tab rail with subtle active state (no oversized orange tiles), smaller wound checkboxes/labels, icon-only Manage XP button, looser spacing between condition toggles, and a subtler Active Effects add control.
- **Tab rail:** Removed persistent text labels under icons; tooltips and `aria-label` remain for discoverability.

### Added

- **HP clamping:** `clampHpValue` enforces HP within `[0, max]` on sheet edit, document `_preUpdate`, and when derived max drops below stored HP.
- **Screenshot capture spec:** `tests/e2e/capture-actor-sheet-screenshots.spec.js` exports header, stats, tab rail, wounds, and full sheet PNGs for UX review.

## [2.8.0] - 2026-06-08

### Added

- **Actor sheet UX rollout (#244):** Comprehensive operative, threat, and vehicle sheet improvements — accessibility labels, responsive breakpoints, HP bar, wound diagram, Edit/Play mode banner, collapsible finance panel, inventory equip controls, and localized section hints.
- **Operative tab IA:** Reordered tabs (Main → Combat → Inventory → Effects → Traits → Notes → Ebb); Bio & Traits split into separate **Traits** (traits + infections) and **Notes** tabs; legacy `biography` tab id redirects to **Traits**.
- **Actor sheet SCSS modules:** `src/scss/sheets/actor/` (`_effects`, `_fields`, `_drops`, `_ux-enhancements`, `_responsive`) mirroring item-sheet #243 patterns.
- **Pure UX helpers:** `module/sheets/actor/sheet-ux-pure.mjs` with unit tests (`wound count`, `HP bar tone`, `stat play color`, tab normalization).
- **Actor sheet E2E coverage:** Playwright regression tests for Traits/Notes tabs, effects search filter, HP bar, wound diagram, tab `aria-selected`, play-mode stat total rolls, and legacy `biography` tab redirect.

### Changed

- **Effects tab:** Search filter styling fixed on actor sheets; toolbar uses buttons, row hover, and localized labels (parity with item sheets).
- **Skills presentation:** NPC/threat sheets reuse the operative grouped skills table partial.
- **Play-mode actions:** Equip/holster and XP management work for owners when the sheet is not in edit mode.
- **Stats strip:** Buff/debuff colors moved from inline styles to CSS classes; play-mode totals are clickable roll targets.

### Fixed

- **Actor effects search:** `.sla-effect-filtered` hide rule now applies under `.sla-sheet` (previously item-sheet-only CSS).
- **Rollable focus contrast:** Dark-sheet roll links use accent focus/hover instead of global black `#000` text.
- **Duplicate `.stats-matrix` rules:** Removed conflicting grid block superseded by flex layout.

## [2.7.1] - 2026-06-08

### Fixed

- **Chat card buttons (adjust TN, Luck, damage, etc.):** Native click delegation no longer spreads the DOM `Event` (which drops `preventDefault`), so GM difficulty adjustment and other chat card actions work again after the v2.7.0 chat refactor.
- **Adjust TN tooltip:** Difficulty recalculation uses `generateDiceTooltip()` instead of `roll.getTooltip()` so skill-check cards re-render consistently.

### Added

- **Unit tests:** `chat-dom.test.mjs` (handler event wrapper, data-tn reads) and `chat-difficulty.test.mjs` (TN recalculation and tooltip regeneration).

## [2.7.0] - 2026-06-08

### Added

- **Prettier:** `.prettierrc`, `.prettierignore`, `npm run format` / `format:check`; CI fails on formatting drift. Handlebars templates are excluded (no parser plugin).
- **Natural weapons migration tests:** `classifyLegacyNaturalWeapon()` unit tests in `tests/unit/natural-weapons-migration.test.mjs`.
- **Item sheet UI E2E regression:** Playwright spec `tests/e2e/regression-item-sheets.spec.js` covers discipline, ebb formula, weapon, magazine, skill, and generic item sheets (tabs, spectral stamps, shared drop hints, drag-over feedback, effects tab CRUD). Included in `npm run test:e2e:regression`.
- **Data model registry:** `module/data/registry.mjs` and `module/data/model-type-keys.mjs` centralize `CONFIG.*.dataModels` registration; unit test asserts parity with `system.json` `documentTypes`.
- **Derived data helpers:** Pure encumbrance, wound, and penalty calculators in `module/documents/derived/` with unit tests; `SlaActor` delegates to these modules.
- **Actor roll modules:** `module/sheets/actor/roll-math.mjs` (pure weapon/skill roll math) and `skill-rolls.mjs` (skill roll execution); unit tests for roll math.
- **Weapon roll extraction:** `module/sheets/actor/weapon-rolls.mjs` handles attack dialog and weapon roll orchestration; additional pure helpers in `roll-math.mjs`.
- **Explosive and Ebb roll extraction:** `module/sheets/actor/explosive-rolls.mjs` and `ebb-rolls.mjs` handle throw and Ebb formula orchestration; explosive/Ebb pure helpers in `roll-math.mjs` with unit tests.
- **Chat module split:** `module/helpers/chat/` (`pure.mjs`, `dom.mjs`, `damage.mjs`, `handlers.mjs`) with unit tests for pure damage/wound helpers; native `document.body` click delegation replaces jQuery listeners.
- **Actor sheet modules (PR9):** `reload.mjs`, `item-actions.mjs`, `weapon-gates.mjs`, `actor-drops.mjs`, and `sheet-helpers.mjs` with pure drop helpers in `actor-drops-pure.mjs` (unit tested).
- **Actor sheet modules (PR10):** `stat-rolls.mjs`, `sheet-rolls.mjs`, `sheet-actions.mjs`, and `sheet-actions-pure.mjs` for stat checks and delegated sheet UI clicks/changes.
- **Actor sheet E2E regression:** `tests/e2e/regression-actor-sheets.spec.js` covers character sheet layout, tab navigation, stat roll chat output, and active-effect stat bonuses (legacy and Foundry v14 ADD modes).
- **Active effect derived data:** `module/documents/derived/active-effects.mjs` with unit tests for ADD mode resolution across Foundry v10–v14.

### Changed

- **Document classes:** `BoilerplateActor` → `SlaActor` and `BoilerplateItem` → `SlaItem`. `BoilerplateActor` / `BoilerplateItem` remain as deprecated aliases on `game.boilerplate` and module exports for macro compatibility. `game.sla` now also exposes `SlaActor` and `SlaItem`.
- **Natural weapons migration:** Moved from `scripts/migrate_stat_damage.js` to `module/migration/natural-weapons.mjs` so dev and `dist/` share the same import path; removed `dist/scripts/` copy step.
- **Foundry cloud bootstrap:** `foundry-bootstrap.mjs` confirms world data migration and pre-migration backup dialogs so E2E can launch `sla-test-world` after system version bumps.
- **Compiled CSS:** `css/sla-industries.css` is no longer committed; run `npm run build:css` or `npm run build` before local Foundry dev (CI and `cloud-foundry.sh` already build CSS).
- **Unit tests:** `npm run test:unit` discovers all `tests/unit/*.test.mjs` files via glob.
- **Actor sheet:** Explosive throw and Ebb formula roll paths delegate to `explosive-rolls.mjs` and `ebb-rolls.mjs` (~870 lines removed from `actor-sheet.mjs`).
- **Chat:** `SLAChat` is a thin facade over split modules; chat card buttons use native DOM APIs instead of jQuery.
- **Actor sheet:** Reload, item actions, drop handling, weapon gates, and shared roll helpers extracted from `actor-sheet.mjs` (~480 lines removed).
- **Actor sheet:** Stat rolls and sheet click/change delegation moved to dedicated modules (`actor-sheet.mjs` now ~670 lines).

### Fixed

- **Toxicant item type:** Register `SlaToxicantData` in `CONFIG.Item.dataModels` (was declared in `system.json` but missing from init).
- **Active effect stat bonuses (Foundry v14):** `SlaActor` derived data now accepts both legacy `ACTIVE_EFFECT_MODES.ADD` (mode `2`) and v14 `ACTIVE_EFFECT_CHANGE_TYPES.add` (mode `20`) when summing core stat bonuses.
- **E2E (Foundry v14.363):** `regression-sla` settings navigation and `ACTIVE_EFFECT_CHANGE_TYPES` smoke check aligned with current Foundry UI and constant casing.

### Removed

- Unused devDependencies: `inquirer`, `prompt`, `renamer`, `replace`.

## [2.6.9] - 2026-06-06

### Fixed

- **Species/package skill overlap:** Dropping a species and package that share a skill now increments rank by one (e.g. rank 1 → 2) instead of string-concatenating to rank 11. Skill ranks are stored as strings in the data model; `_processDroppedSkills` now coerces before arithmetic.

## [2.6.8] - 2026-06-06

### Changed

- **Item sheet drag feedback:** Simplified `DROP_ZONE_SELECTOR` to `.sla-drop` only; cached drop-zone nodes for `dragend` cleanup instead of re-querying the DOM.
- **Ebb formula drop zone:** Empty discipline drop no longer applies `linked-item` flex layout (centers placeholder hint correctly).
- **Ebb formula effect select:** Uses `normalizeEbbEffect()` from context instead of duplicated Handlebars legacy-value logic.
- **Localization cleanup:** Removed orphan per-type drop hint keys superseded by `SLA.ItemSheet.Drop.*` (`Weapon`, `Magazine`, `Explosive`, `Dossier`, `EbbDropDiscipline`).
- **SCSS:** Narrowed `.sla-drop` transitions from `all` to drag-feedback properties only.
- Updated system and package metadata version to `2.6.8`, including the release `download` URL in `system.json`.

## [2.6.7] - 2026-06-06

### Added

- **Discipline item theme — Ebb Discipline (#243 phase 7):** Dedicated spectral partial (`item-discipline.hbs`) with holographic stamp, `.sla-section` rank card, and localized labels (`SLA.ItemSheet.Discipline.*`).
- **Ebb formula item theme — Ebb Formula (#243 phase 7):** Dedicated spectral partial (`item-ebb-formula.hbs`) with grouped formula rows, discipline drop zone using shared `SLA.ItemSheet.Drop.*` hints, and localized labels (`SLA.ItemSheet.EbbFormula.*`).
- **Item Effects tab polish:** Localized effects panel copy (`SLA.ItemSheet.Effects.*`), button controls instead of anchor tags, and dedicated `_effects.scss` with row hover feedback.
- **Shared drop hints:** Centralized `SLA.ItemSheet.Drop.Skill`, `.Weapon`, `.Discipline`, and `.SkillGrant` keys (EN/FR); weapon, magazine, explosive, and dossier-skills templates now reference them.

### Changed

- **Spectral routing:** Discipline and ebb formula sheets render dedicated partials instead of the legacy `item-spectral.hbs` wrapper (removed).
- **Drag feedback:** Item sheet drop zones toggle `.is-drag-over` during drag enter/leave/drop (`item-sheet.mjs`).
- **Readability pass:** Field labels bumped to 13px (`0.8125rem`); description tab ProseMirror background set to `#202030`.
- **SCSS:** Expanded `themes/_spectral.scss` (holographic backdrop, stamps, drag-over glow); added `_effects.scss`.
- **Item type cleanup:** Removed orphan `Item.vehicle` from `system.json` `documentTypes` and `CONFIG.Item.dataModels` (vehicles remain Actor documents; world migration still converts legacy vehicle items).
- Updated system and package metadata version to `2.6.7`, including the release `download` URL in `system.json`.

### Notes

- Closes the #243 item-sheet UX rollout. No data-model field changes. Legacy drop-zone class names remain for JS binding.

## [2.6.6] - 2026-06-06

### Added

- **Species dossier polish (#243 phase 6):** CONFIDENTIAL stamp, biological-data and stat-limits panels with `.sla-field` / `.sla-section` markup, classified red header-edge motif via pure CSS, and localized labels (`SLA.ItemSheet.Species.*`, shared `SLA.ItemSheet.Dossier.*`).
- **Package dossier polish (#243 phase 6):** TRAINING PROGRAM green stamp variant, training-prerequisites panel, and localized labels (`SLA.ItemSheet.Package.*`).

### Changed

- **Dossier routing:** Species and package sheets render dedicated partials (`item-species.hbs`, `item-package.hbs`) with a shared `item-dossier-skills.hbs` granted-skills partial; legacy `item-dossier.hbs` removed.
- **Granted-skills UX:** Drop zone migrated to `.sla-drop` with polished chip rows; legacy `.skill-grant-area` / `.granted-skill-chip` selectors retained as aliases.
- **SCSS:** Expanded `themes/_dossier.scss` for species/package stamp variants and panel layout.
- Updated system and package metadata version to `2.6.6`, including the release `download` URL in `system.json`.

### Notes

- No data-model or behaviour changes. Skill-grant drop handlers and delete controls are unchanged; legacy class names remain for module CSS compatibility.

## [2.6.5] - 2026-06-06

### Added

- **Skill item theme — Field Manual (#243 phase 5):** Blue ruled-page layout with training-record panel, ruled-line header motif via pure CSS, and localized labels (`SLA.ItemSheet.Skill.*`).
- **Trait item theme — Personnel Annotation (#243 phase 5):** Tan margin-note layout with annotation-record panel, dashed-margin header motif via pure CSS, and localized labels (`SLA.ItemSheet.Trait.*`).
- **Generic item theme — Inventory Slip (#243 phase 5):** Neutral grey receipt/slip layout for gear items, perforation header motif via pure CSS, and localized labels (`SLA.ItemSheet.Item.*`).

### Changed

- **Item sheet routing:** Skill and trait sheets render dedicated partials (`item-skill.hbs`, `item-trait.hbs`) instead of the legacy `item-academic.hbs` wrapper. Generic `item` gear no longer uses the shared light-grey `catalogue-grid`.
- **SCSS:** Added `themes/_skill-trait.scss` and `themes/_generic.scss`; `themes/_academic.scss` is now a deprecated stub. Legacy `.academic-paper` selectors remain as aliases in `_skill-trait.scss`.
- Updated system and package metadata version to `2.6.5`, including the release `download` URL in `system.json`.
- **CI release publishing:** GitHub releases are created when a version tag is pushed (for example `2.6.5`), not on every push to `main`. Main-branch CI still runs unit tests and validates the dist build.

## [2.6.4] - 2026-06-05

### Added

- **Drug item theme — Pharma Label (#243 phase 4):** Clinical orange prescription-label layout with `.sla-field` / `.sla-section` markup, pharmacology panel (addiction, duration, dose, detox), Rx-stripe header motif via pure CSS, and localized labels (`SLA.ItemSheet.Drug.*`).
- **Toxicant item theme — Bio-Hazard Notice (#243 phase 4):** Bio-hazard green warning-notice layout with exposure-data panel, chevron header motif via pure CSS, and localized labels (`SLA.ItemSheet.Toxicant.*`).

### Changed

- **Item catalogue routing:** Drug and toxicant sheets no longer render inside the shared light-grey `catalogue-grid` (drugs previously used a two-column catalogue + black panel split).
- **SCSS:** Added `themes/_drug.scss` and `themes/_toxicant.scss`.
- Updated system and package metadata version to `2.6.4`, including the release `download` URL in `system.json`.

### Notes

- No data-model or behaviour changes. Drug effect transfer, toxicant infection tests, and embedded Active Effects authoring are unchanged.

## [2.6.3] - 2026-06-05

### Added

- **Armor item theme — Powersuit Telemetry (#243 phase 3):** Slate-and-green LED layout with `.sla-pv-gauge` protection readout (PV, resistance cur/max, fill bar), powered-armor systems panel, header LED-stripe motif via pure CSS, and localized labels (`SLA.ItemSheet.Armor.*`).
- **Explosive item theme — Munition Placard (#243 phase 3):** Hazard-yellow placard layout with chevron header motif via pure CSS, `.sla-field` / `.sla-section` / `.sla-drop` markup, and localized labels (`SLA.ItemSheet.Explosive.*`).

### Changed

- **Item catalogue routing:** Armor and explosive sheets no longer render inside the shared light-grey `catalogue-grid`; each type uses its own themed partial.
- **Armor sheet context:** `resistGaugePct` is prepared in `item-sheet.mjs` for the PV gauge fill bar (updates on sheet re-render after submit).
- **SCSS:** Added `themes/_armor.scss` and `themes/_explosive.scss`.
- Updated system and package metadata version to `2.6.3`, including the release `download` URL in `system.json`.

### Notes

- No data-model or behaviour changes. Drop handlers and form field names are unchanged; legacy drop-zone class names remain for JS binding and module CSS compatibility.

## [2.6.2] - 2026-06-05

### Added

- **Weapon item theme — Cannon Catalogue (#243 phase 2):** Gunmetal panel layout with amber readouts, `.sla-field` / `.sla-section` / `.sla-drop` markup, semantic firing-modes `<table>`, and localized field labels (`SLA.ItemSheet.Weapon.*`, shared `SLA.ItemSheet.Field.*`).
- **Magazine item theme — Ammo Label (#243 phase 2):** Kraft-paper label aesthetic with brown frame accents, dedicated layout partial, and localized labels (`SLA.ItemSheet.Magazine.*`).

### Changed

- **Item catalogue routing:** Weapon and magazine sheets no longer render inside the shared light-grey `catalogue-grid`; each type uses its own themed partial (`item-weapon.hbs`, `item-magazine.hbs`).
- **SCSS:** Expanded `themes/_weapon.scss` for Cannon Catalogue styling; added `themes/_magazine.scss`. Legacy flex-based `.firing-mode-row` selectors retained for backward compatibility.
- Updated system and package metadata version to `2.6.2`, including the release `download` URL in `system.json`.

### Notes

- No data-model or behaviour changes. Drop handlers and form field names are unchanged; legacy drop-zone class names (`.skill-link-box`, `.weapon-link`, `.drop-zone`) remain on themed markup for JS binding and module CSS compatibility.

## [2.6.1] - 2026-06-05

### Fixed

- **Cursor Cloud Foundry startup:** `foundry_join_ready` checks v14 `/join` static HTML (`auth join` body, not “Critical Failure”) instead of treating any HTTP response as ready; `status` reports `foundry:starting` when the server is up but the world is not joinable.
- **Docker on cloud VMs:** Shared `scripts/ensure-docker.sh` starts `dockerd` (vfs driver) before `prepare`/`start` use Docker; wired into `environment.json` install.
- **First-boot automation:** `cloud-foundry.sh start` runs `foundry-bootstrap.mjs` (EULA, `worldLaunch`) when HTTP is up but `/join` is not; `bootstrap` subcommand waits for join readiness before creating `FOUNDRY_USER`.
- **`ensure-foundry-user.mjs`:** Retries until `/join` lists users; no longer calls `game.shutDown()` (which stopped the world and broke subsequent E2E).
- **`foundry-bootstrap.mjs`:** Updated for Foundry v14 UI (`#eula-agree`, `[data-action="worldLaunch"]`, 1920×1080 viewport).
- **`environment.json` / `test-environment.sh`:** Removed `|| true` on start so startup failures surface to Cursor and CI.

## [2.6.0] - 2026-06-05

### Added

- **Item sheet foundation (#243 phase 1):** Per-type CSS design tokens (`--sla-type-accent`, `--sla-type-accent-soft`, `--sla-type-frame`, `--sla-type-input-bg`, `--sla-type-input-border`, `--sla-type-panel-bg`) scoped to `.{type}-theme` roots so subsequent per-type repaints are isolated to a single theme partial.
- **Reusable item-sheet components:** `.sla-field` (with `--inline`, `--toggle`, `--compact` variants), `.sla-section` / `.sla-section__header`, and `.sla-drop` (with `.is-drag-over` / `.sla-drop--filled`) — additive, ready for per-type Phase 2 PRs to migrate markup to.
- **Localized tab labels:** `SLA.ItemSheet.Tab.Details`, `SLA.ItemSheet.Tab.Description`, `SLA.ItemSheet.Tab.Effects` (English and French).

### Changed

- **Unified item-sheet tab contract (#243):** Every item type now uses the same tab structure — `Details / Description / Effects` for inventory, dossier and consumable types; `Details / Description` for `skill`, `trait`, `discipline` (no transferable AE data model). This surfaces a description editor and Active Effects tab on `item`, `magazine`, `species`, `package` for the first time.
- **Item-sheet input contrast:** Body inputs now render with a subtle dark fill and visible border at rest (previously transparent until focus, which made fields invisible). Focus state uses the per-type accent glow.
- **SCSS split:** The 1150-line `src/scss/sheets/_item.scss` monolith is now an index entry that imports focused partials under `src/scss/sheets/item/` (`_tokens.scss`, `_base.scss`, `_fields.scss`, `_sections.scss`, `_drops.scss`, `_tabs.scss`, `themes/_academic.scss`, `themes/_catalogue.scss`, `themes/_weapon.scss`, `themes/_spectral.scss`, `themes/_dossier.scss`). Selector chains for the item sheet are now anchored on `form.application.sla-industries.item` per the V2 mount documented in `module/sheets/item-sheet.mjs`.
- **Item sheet rendering:** Removed the `useConsumableTabs` / `useItemTabs` / `useSpectralTabs` branching in `module/sheets/item-sheet.mjs` in favour of a single `useTwoTabs` flag plus `useCataloguePart` for partial dispatch. `_onRender` no longer needs the consumable tab redirect since all types now expose a Description tab.
- Updated system and package metadata version to `2.6.0`, including the release `download` URL in `system.json`.

### Notes

- No data-model or behaviour changes. Existing class names (`.dossier-stamp`, `.firing-mode-row`, `.spectral-ebb-card`, `.drop-zone`, etc.) remain styled for backward compatibility with worlds and modules that target them. Per-type identity repaints land in follow-up PRs (#243 phases 2–4).

## [2.5.4] - 2026-06-05

### Fixed

- **CI release publishing:** Main CI skips GitHub release creation when the versioned release already exists, avoiding immutable-release update failures on same-version main pushes.
- **Cursor Cloud startup:** Environment installs use `npm ci`, and `cloud-foundry.sh prepare` no longer requires `rsync` to copy `dist/` into Foundry data.
- **Foundry website update:** Replaced the third-party post-release action with a repo-local updater that uses the `system.json` package id (`sla-industries`) and the published release asset URL without forcing a `v` tag prefix.
- Updated system and package metadata version to `2.5.4`, including the release `download` URL in `system.json`.

## [2.5.3] - 2026-06-05

### Added

- **Packaging validation:** `scripts/validate-dist.mjs` checks `dist/` and `sla-industries.zip` against `system.json` paths; `npm run validate:dist` / `validate:package`. Unit tests in `tests/unit/build-dist.test.mjs`.

### Changed

- **Compendium copy list** is derived from `system.json` `packs[].path` instead of a hardcoded array in `build-dist.mjs`.
- **CI:** Runs version sync check, unit tests, `npm run package`, and `validate-dist.mjs --zip` before creating draft releases.
- **`cloud-foundry.sh`:** Surfaces `npm run build` failures; test world `systemVersion` follows `system.json`.
- Updated system and package metadata version to `2.5.3`, including the release `download` URL in `system.json`.

## [2.5.2] - 2026-06-05

### Added

- **Release packaging:** `dist/` build output and `npm run package` produce `sla-industries.zip` containing only Foundry runtime files (aligned with `fvtt-cyberpunk-red-core-dev`). Scripts: `scripts/build-dist.mjs`, `scripts/package-release.sh`.

### Changed

- **CI:** GitHub Actions runs `npm run package` instead of `git archive`, so dev tooling (`tests/`, `src/scss/`, Playwright config, cloud scripts, etc.) is excluded from release artifacts.
- **`npm run build`:** Now runs `build:css` then assembles `dist/`; use `build:css` alone for SCSS-only local iteration.
- **Cloud Foundry deploy:** `cloud-foundry.sh` syncs `dist/` into Foundry data after `npm run build`.
- Updated system and package metadata version to `2.5.2`, including the release `download` URL in `system.json`.

## [2.5.1] - 2026-06-05

### Added

- **Cursor Cloud development environment:** `.cursor/environment.json`, `AGENTS.md`, and scripts to prepare/start Foundry VTT for Playwright E2E (`scripts/cloud-foundry.sh`, `scripts/ensure-foundry-user.mjs`, `scripts/test-environment.sh`). New npm scripts: `test:env`, `foundry:start`, `foundry:status`.
- **Foundry bootstrap helpers:** `scripts/foundry-bootstrap.mjs` for first-time license/world setup; `ensure-foundry-user.mjs` creates the `FOUNDRY_USER` join account when missing.

### Changed

- **Playwright E2E:** Default viewport set to 1920×1080 to satisfy Foundry’s minimum resolution in headless runs.
- **`.gitignore`:** Track `.cursor/environment.json` while keeping other `.cursor/*` ignored.
- Updated system and package metadata version to `2.5.1`, including the release `download` URL in `system.json`.

## [2.5.0] - 2026-04-10

### Added

- **Ebb formula targeting & effects:** Formula items have **Target** (self / ally / enemy), **HP effect** (damage / heal / none), and **Wounds to remove** (integer **0–6**). On apply, that many wound **locations** are cleared in fixed order (head, torso, arms, legs), only where currently wounded. Chat cards show target/effect hints; heal rolls use a green-styled button and healing result messaging. **Self** target formulas skip “apply to target/selected” on the follow-up card and apply damage/heal (and optional wound removal) to the **caster** immediately after the roll.
- **Wounds-only formulas:** With HP effect **none** and **wounds to remove** greater than zero, a successful roll shows a **Remove wounds** button (ally uses the selected token; enemy uses the targeted token).
- **Ebb heal: heal+wounds vs heal or wounds:** **Ebb Formula** items with Effect **Heal** can set **Heal and wounds (one apply)** vs **Heal or wounds (separate actions)** (`system.ebbHealWoundMode`). **And** bundles HP healing and configured wound removal on the same apply path as the heal roll; **Or** shows a **Remove wounds** button alongside the heal roll, and only one of the two may be used per check (the other is disabled with tooltips; choice is stored on the chat message for re-renders and other clients).
- **Chat card hints** for heal formulas with wound removal: subtitle shows **Heal + wounds** or **Heal or wounds** when both a heal roll and wound removal apply.
- **Embedded effects (self):** When the formula target is **Self**, GM sees a single **Apply effects to caster** button instead of target/selected.
- **Ebb critical FLUX:** On a successful Ebb roll with MOS 4+, the caster **regains 1 FLUX** (capped at max), with chat-flag tracking so GM **TN** changes and **Luck** rerolls stay in sync (including revoking the point if a recalc drops below critical MOS).
- **Operative Ebb tab:** **Ebonite** characters (species name contains “ebonite”) get a dedicated **Ebb** sidebar tab for disciplines and nested formulas; **Combat** is wounds + loadout only. Non-Ebonites do not see the Ebb tab; a persisted primary tab id `ebb` from before this split is redirected to **Combat** when the actor is not Ebonite.
- **Unit tests:** `tests/unit/ebb-mos.test.mjs` covers Ebb MOS damage bonus rules (`getEbbMosDamageBonus` in `module/helpers/ebb-mos.mjs`).

### Changed

- **Flux cost:** Ebb formula rolls now spend `system.cost` flux (minimum 0, defaulting to 1 if unset) instead of a hardcoded 1.
- **Ebb MOS vs heal:** Margin-of-success **damage** bonuses (+1 / +2 / +4) apply only to **damage** Ebb formulas; **heal** and **effect** formulas no longer add those values to the heal/damage formula string. Chat copy and Luck rerolls use the same distinction.
- **Critical condition:** The skull control on the operative wounds panel is **display-only**; **Critical** follows **HP** (and the active effect sync). It is no longer toggled from the sheet. **HP max** changes (e.g. STR) also re-sync critical vs half max HP.
- **Actor & item UI:** Discipline/formula lists use card layouts with badges; Ebb and Discipline item sheets use a clearer spectral-themed grid for formula stats and discipline rank.
- **Discipline item sheet (single view):** Rank card and **Description** use a **two-column** grid on typical widths (stacks on narrow panels).
- **Luck on Ebb:** Luck dialog recalculates Ebb rolls using the formula’s **TN** from chat flags (not a hardcoded TN).
- **World migration `2.5.0`:** **Ebb Formula** embedded updates: legacy boolean `system.removeWounds` → integer **0–6** (`true` → 6; aligns with **`2.4.8`**), `ebbEffect` **`none`** → **`effect`** (**`2.4.9`**), and `system.ebbHpWoundMode` → `system.ebbHealWoundMode` with removal of the old key when present (interim dev cleanup).
- **Damage** Ebb formulas with **Wounds to remove** still apply **damage and** wound clearing together; the heal/wounds toggle applies only to **Heal** formulas.
- Updated system and package metadata version to `2.5.0`, including the release `download` URL in `system.json`.

### Notes

- **World data migration** target version is **`2.5.0`** (`module/migration.mjs`), including the **Ebb Formula** transforms listed under **Changed** above.

## [2.4.7] - 2026-04-11

### Added

- **Ebb Formula Active Effects:** Ebb Formula items use a tabbed item sheet (Details, Description, **Effects**) so you can embed Active Effects on the formula. On a **successful** formula roll, the chat card shows GM-only buttons to apply those effects to the **targeted** token (or **selected** token), using the same visibility pattern as damage apply buttons.

### Changed

- Updated system and package metadata version to `2.4.7`, including the release `download` URL in `system.json`.

## [2.4.6] - 2026-04-10

### Added

- World setting **Explosive Blast Region Visibility** (`observer` default, optional **Always**) for blast `Region` documents created by explosive throw automation, aligned with Foundry 14.360 measured-template visibility expectations.
- Playwright regression coverage for `blastRegionVisibility` and a smoke check that `CONST.ACTIVE_EFFECT_CHANGE_TYPES` is present on Foundry v14+.

### Changed

- Set `compatibility.verified` to **14.360** in `system.json` (Foundry VTT v14 Stable 2).
- Updated system and package metadata version to `2.4.6`, including the release `download` URL in `system.json`.

## [2.4.5] - 2026-04-08

### Added

- **Threat/NPC sheet sidebar navigation:** Added operative-style right-rail tabs on the NPC sheet, including dedicated **Combat**, **Inventory**, **Effects**, **Skills**, and **Notes** tabs.

### Changed

- **Threat/NPC sheet layout:** Moved skills and notes into their own tabs and aligned combat/inventory sub-box columns with the operative combat-loadout and inventory tab patterns.
- **Threat/NPC sheet theming:** Unified NPC tab/panel styling to a maroon-and-white palette across combat, inventory, effects, skills, and notes, while keeping operative sheet colors unchanged.
- Updated system and package metadata version to `2.4.5`, including the release `download` URL in `system.json`.

## [2.4.4] - 2026-04-07

### Added

- **Weapon chat card tests:** Added unit coverage for MOS wound-button visibility rules in `tests/unit/chat-wound-options.test.mjs` (NPC target + wound tracking off hides the wound option; NPC on, non-NPC, no-target, and no-choice paths covered).

### Changed

- **Weapon chat card tactical choices:** The `Inflict ... Wound` button is now hidden when the selected target is an **NPC** and world setting **Enable NPC Wound Tracking** is disabled; the `+Damage` tactical option remains available.
- Updated system and package metadata version to `2.4.4`, including the release `download` URL in `system.json`.

## [2.4.3] - 2026-04-06

### Added

- **Regression tests:** Node (`npm run test:unit`) covers `module/helpers/inventory-stack.mjs`, **`module/helpers/dice.mjs`** (`calculateRollResult` / `getMOS`), and validates `system.json`. Playwright **`tests/e2e/regression-sla.spec.js`** (`npm run test:e2e:regression`) exercises SLA APIs and settings UI; **`tests/e2e/regression-operators.spec.js`** (`npm run test:e2e:operators`) covers Foundry `Roll` evaluation, **`CONFIG.SLA`**, GM **operative** create/delete, embedded **weapon** items, and roll-data integration — GM-only steps skip unless **`FOUNDRY_USER`** is a Gamemaster. All E2E require a running Foundry instance and **`FOUNDRY_USER`**.

### Changed

- Declared **Foundry VTT v14** compatibility in `system.json` (`compatibility.minimum` **14**, `verified` **14.359**).
- Updated system/package metadata version to `2.4.3` and release `download` URL in `system.json`.
- **Token ruler (combat):** When a combatant has already used movement this turn, ruler segments render as over-limit to reflect that movement is no longer available as an action.
- **Combat movement lock setting:** Added world setting **Enable Combat Movement Lock** to toggle one-move-per-turn enforcement on or off.
- World migration version is **`2.1.1`** in `module/migration.mjs` (was `2.1.0`); worlds at `2.1.0` without the drug cleanup step run migration once more.

### Fixed

- **World migration — drug items:** Restored **`migrateTo210`** (strip legacy `system.mods` / `system.damageReduction` from drug items) so upgrades from pre-`2.1.0` and worlds stuck at `2.1.0` without that step are cleaned up; it runs after **`migrateTo200`** as before.
- **Single movement action enforcement:** In combat, the active combatant can only move once per turn; a second movement attempt in the same turn is blocked with a warning.
- **Movement undo support:** Undoing token movement (Ctrl+Z / undo update flags) now clears the per-turn movement lock so the combatant can move again that turn.
- **Explosive throw targeting preview:** Before confirming throw placement, the canvas now shows a live dashed blast preview (outer and inner rings) to assist target selection.
- **Explosive templates:** Final placed blast regions now use non-grid-based circles so templates remain visually round.
- **Explosive wall blocking:** Initial throw path and deviation path now clamp to the nearest movement-blocking wall collision using v14 movement polygon collision checks with fallback handling.
- **Foundry v14 deprecation cleanup:** Replaced deprecated `CONST.ACTIVE_EFFECT_MODES` lookup with `CONST.ACTIVE_EFFECT_CHANGE_TYPES` in actor derived-data effect summation.

## [2.4.2] - 2026-04-05

### Changed

- Updated system `version` and release `download` URL in `system.json` to `2.4.2`.

## [2.4.0] - 2026-04-05

### Added

- **Item sheet — header toggle menu:** **View Item Artwork** opens the item image in Foundry’s **Image Popout**; the popout’s own toggle menu includes **Show Players** (core `shareImage`) so GMs can share the artwork with connected players.

## [2.3.0] - 2026-04-04

### Added

- **Stackable inventory drops:** Dragging **gear** (`item`), **explosives**, **magazines**, or **drugs** onto an actor sheet **merges** into an existing row when the system considers it the same item: **`_stats.compendiumSource`** or **`flags.core.sourceId`** when present, otherwise same **type** + **name** (case-insensitive), and for **magazines** also the same **`ammoType`** and **`ammoCapacity`**. The first row gets an explicit **quantity** (default **1**); further drops **add** the incoming quantity (invalid or missing quantity on the payload is treated as **1**). **Weapons**, **armor**, and other types are unchanged (including NPC auto-equip and vehicle weapon drops).

### Changed

- **World migration version** is **`2.3.0`**. **`migrateTo230`** runs after earlier steps: on each actor it **consolidates** duplicate stackable rows using the same identity rules, **summing** quantities (each row contributes **`max(1, floor(quantity))`** or **1** if missing/invalid). Rows are **not** merged if **any** duplicate in the group has **embedded Active Effects** on the Item (a warning is logged so worlds can be cleaned manually).

## [2.2.1] - 2026-04-04

### Changed

- **World migration version** is **`2.2.1`**. Worlds older than that still run the usual migration pass (including **2.0.0** HTML defaults and **2.1.0** drug field cleanup when needed); this release adds no new document transforms.

### Fixed

- **Item sheet — Description tab (weapon, armor, explosive):** The rich text editor (`<prose-mirror>`) could appear missing because the active tab used `display: block` while the editor is laid out as a flex item; the description tab is now a **flex column** with a **minimum height** so the editor stays visible and usable.

## [2.2.0] - 2026-04-04

### Added

- **Combat loadout — roll damage:** On the **Combat** tab, each weapon and explosive row has a **blood drop** control to roll **weapon damage** without using the attack chat card first. The result uses the same damage chat card as the attack flow (minimum damage, AD, apply to target/selected). The formula includes **melee STR damage steps**, **loaded magazine ammo modifiers** (when applicable), and **powersuit AD** rules where relevant; current **targeted tokens** are passed for the apply buttons.
- **Combat loadout — column headers:** **Weapons** lists **Item**, **Damage**, and **Ammo / Qty** above the stat columns; **Armor** lists **Item**, **PV**, and **Resistance**.

### Changed

- **Combat loadout layout:** **Weapons** and **armor** rows use a shared **CSS grid** so **damage** aligns with **PV**, and **ammo / quantity** aligns with **resistance**. Action icons use a **fixed four-slot** strip so **attack**, **damage roll**, **reload** (when shown), and **equip** line up across rows.
- **Combat loadout — reload:** **Load / reload** is shown only for **ranged** weapons (`attackType === "ranged"`), never for melee or unarmed-style entries, even if the skill field would otherwise mark the item reloadable.
- **Damage rolls:** Chat and sheet both use **`SLAChat.executeStandardDamageRoll`**, which evaluates rolls with **`actor` / item roll data** so `@`-style formula data resolves consistently.
- **World migration version** is **`2.2.0`**. Worlds older than that still run the usual migration pass (including **2.0.0** HTML defaults and **2.1.0** drug field cleanup when needed); this release adds no new document transforms.

## [2.1.0] - 2026-04-03

### Added

- **Toxicant** item type: **infection rating**, **vector**, **progression**, **treatment**, **treatment rating**, and description. Characters track toxicants under **Bio & Traits → Infections** with an **infection test** action (Success Die + STR vs infection rating, chat card via `toxicant-infection` template). On success, the actor is **immune for the current encounter scope** (active **combat** id when a fight is running, otherwise the **current scene**); on failure, **embedded Active Effects** on the toxicant transfer to the actor.
- **Effects** tab on **operative and threat** actor sheets to manage **Active Effects** during play.
- **Drug** and **toxicant** item sheets use a **Details** + **Effects** tab layout so **embedded Active Effects** can be authored on the item (for syringe / toggle-active drugs and for infection outcomes).
- **Hotbar / `rollOwnedItem`:** Actor-owned **toxicant** items run the **infection test** the same way as the sheet control.

### Changed

- **Combat drugs:** Removed built-in Mod 1 / Mod 2 (**`system.mods`**) and **damage reduction while active** (**`system.damageReduction`**) from the drug schema and UI. Stat changes and DR must be modeled with **embedded Active Effects**; **toggle active** and syringe use still apply or remove those effects on the actor.
- **World migration `2.1.0`:** When `systemMigrationVersion` is older than the bundled version, **`migrateTo210`** strips `system.mods` and `system.damageReduction` from existing **drug** items (world items and actor-embedded items) using persisted `_source` so legacy keys are cleared after the schema change.

## [2.0.1] - 2026-04-02

### Changed

- Updated system and package metadata version to `2.0.1`.

### Fixed

- **Item sheet remove chips:** Species **granted skills**, weapon and explosive **required skill**, Ebb formula **discipline** link, and magazine **linked weapon** unlink controls now use **`<button type="button">`** instead of **`<a href="#">`**, with matching SCSS/CSS resets. Clicks on the × icon (including on the Font Awesome glyph) no longer trigger unwanted browser navigation (e.g. join page or a new tab).

## [2.0.0] - 2026-04-01

### Added

- Combat hook: combatants with the **Stunned** status effect have initiative clamped to the current lowest value in the encounter after initiative updates (active GM only), supporting the “lowest initiative” stunned rule.
- **Hotbar macros for embedded actor items:** Drag an item from a character, threat, or vehicle sheet onto the macro bar (embedded UUID `Actor.*.Item.*`), or **right-click** any item row with **`data-item-id`** (inventory, combat loadout, ebb list, etc.) and choose **Add to hotbar** to use the first empty slot. The script macro calls **`game.sla.rollOwnedItem`** and matches sheet behavior: weapons and explosives open attack/throw dialogs, ebb formulas roll and spend flux, drugs consume a dose, other items open the item sheet.
- **`game.sla` API** for macros and scripting: **`rollOwnedItem(itemUuid)`** and **`addActorItemToHotbar(item)`**.
- **`SlaActorSheet.triggerItemRoll`** (and **`_useDrugItem`**) centralize item actions shared by the sheet and hotbar helpers.
- **Skill hotbar behavior:** Macros created from actor-owned **Skill** items now execute the same skill roll flow as clicking the skill’s roll control on the sheet, instead of opening the item sheet.
- **World migration `2.0.0`:** **`migrateTo200`** runs when **`systemMigrationVersion`** is older than the bundled version — sets missing HTML fields to empty strings on actors (**biography**, **appearance**, **notes** where applicable) and on items (**system.description**) so ProseMirror-backed Application V2 sheets bind and save reliably.
- **Portrait / header image picker:** Clicking **`data-edit="img"`** on operative portrait, threat logo, vehicle portrait, or item header art opens Foundry’s **FilePicker**; pointer cursor on those elements in CSS.

### Changed

- Migrated document sheets and custom windows to **Foundry Application V2** (`ApplicationV2` + `HandlebarsApplicationMixin`) for Foundry v13 compatibility and alignment with the current application API.
- **Actor sheets** (operative, threat/NPC, vehicle): `ActorSheetV2` with `static PARTS`, `static TABS`, `DEFAULT_OPTIONS`, async `_prepareContext`, and `_onRender` using native DOM and delegated events instead of `activateListeners` and jQuery. New templates `actor-sheet-v2.hbs`, `actor-npc-sheet-v2.hbs`, and `actor-vehicle-sheet-v2.hbs` (root `div` inside the sheet form; tab nav uses `_prepareTabs` / `data-group` / `data-tab`).
- **Item sheet**: `ItemSheetV2` with `PARTS`, `_prepareContext`, `actions` for unlink/remove controls, drop zones bound in `_onRender` with `AbortController`, and `item-sheet-v2.hbs`. Item partials updated with `data-action` on link controls. Drop helpers use a unified `DataTransfer` resolver for native and legacy events.
- **Luck dialog**: `ApplicationV2` + mixin; template actions `rerollSd`, `addMod`, `rerollSkill`; outer markup adjusted for V2.
- **XP dialog**: `ApplicationV2` + mixin; context from `_prepareContext`; footer buttons `xpCommit` / `xpCancel`; player/GM interactions wired in `_onRender` without jQuery; `xp-dialog.hbs` outer wrapper changed from `form` to `div`.
- **Inline modals** (magazine reload picker, weapon attack, explosive throw, and item `roll()`): `SlaSimpleContentDialog` (`simple-content-dialog.hbs`) replaces `new Dialog(...)`.
- Template preload list extended for the new sheet and dialog templates.

### Fixed

- **Application V2 rich text:** Replaced legacy `{{editor}}` blocks with Foundry’s **`<prose-mirror>`** custom element on operative **Notes** (Bio & Traits), threat/vehicle **Notes**, and item **Description** tabs — the V2 sheet framework does not wire the old editor toggle ([Foundry #12989](https://github.com/foundryvtt/foundryvtt/issues/12989)). Added layout/CSS so the edit control stays compact instead of stretching full width.
- **ProseMirror saves:** Actor and item V2 sheets now use **`tag: "form"`** with **`form.submitOnChange: true`** so `<prose-mirror>` values are included in document updates; without a top-level form, edits could stay in the UI but not persist, so the collapsed notes view showed stale `enriched` HTML.
- **Item sheet:** The main template part sets **`root: true`** so the item body renders as children of that top-level `<form>`; without it, description `<prose-mirror>` could sit outside the form and never submit to the Item document.
- **Item description:** `SlaItemSheet` persists `<prose-mirror name="system.description">` on **`save` / `close` / `change`**, reads **`this.form`** when present (vs only `this.element`), defers binding with **`queueMicrotask`**, and on **`_preClose`** calls **`save()`** when **`isDirty()`** so closing the window still flushes text Item V2 form handling often misses.
- **Actor sheet (V2):** Delegated `change` handler now resolves **wound checkboxes** and **inline quantity edits** via `event.target.closest(...)` instead of `event.currentTarget` (the sheet root), so wound ticks persist, trigger bleeding/stun/immobile logic, and no longer appear to clear when toggling status icons after a re-render.
- **Wounds / death:** Six marked wounds force **Hit Points to 0** and ensure the **dead** status when needed; **dead** from HP updates now also applies when wound count is 6 even if HP is above zero.
- **Bleeding:** Matches wound rules — re-applies after manual condition toggles; **Frother** species suppresses automatic **Bleeding** only while exactly **one** wound is marked (two or more behave normally).
- **Critical** condition in derived data now uses **half of projected max HP** (species base + current STR total), matching the critical Active Effect threshold, instead of a flat HP &lt; 6 check.
- **Movement:** **Stunned** characters cap **rushing** to **closing**, same as **critical**, per the movement restriction for stunned operatives.
- **Hotbar context menu (v13):** Item row menu uses **`ContextMenu`** with **`jQuery: false`** and a **`callback`** menu entry (not `onClick` alone) so core does not throw when activating **Add to hotbar**.
- **Hotbar macro delegate:** Sheet classes are loaded with **dynamic `import()`** to avoid a circular dependency (`actor-sheet` → `sla-hotbar` → `actor-npc-sheet` → `actor-sheet`). The off-screen delegate uses **`Object.defineProperties`** for **`actor`** and **`document`** because **`ActorSheetV2`** defines those as read-only getters on the prototype.
- **Context menu teardown:** Actor-sheet close now disposes the item context menu with animation disabled and awaited cleanup, preventing `getBoundingClientRect` errors when a menu target is detached during window close.
- **Context menu text:** Hotbar menu entry key and displayed label now both read **`add to hotbar`** to avoid inconsistent UI text on Foundry v13 menu paths.
- **Actor-sheet header controls:** `_getHeaderControls()` now filters by action/context (`configureToken` and `showTokenArtwork` only with token context) and deduplicates by `action + label`, removing duplicate menu entries and preventing null-sheet token configuration errors.
- **Legacy confirm dialogs:** Species/package removal and item delete confirmations on actor sheets now use `SlaSimpleContentDialog` instead of `Dialog.confirm`, removing remaining V1 application warnings from those actions.

### Notes

- Core **unregister** for default sheets still references `foundry.appv1.sheets.ActorSheet` / `ItemSheet` because core defaults remain V1.

## [1.3.2] - 2026-04-01

### Changed

- Updated system and package metadata version to `1.3.2`.

### Fixed

- Prevented duplicate `Punch/Kick` natural weapons when character or threat actors are imported from or exported to compendiums by enforcing a single-instance guard during actor pre-create (issue 210).
- Updated natural weapon migration cleanup to remove duplicate `Punch/Kick` entries on existing character and threat actors while still ensuring one valid instance remains.
- Fixed chat damage button labels to display resolved non-dice damage values and clamp negative resolved display values to `0`.

## [1.3.1] - 2026-04-01

### Changed

- Updated system and package metadata version to `1.3.1`.

## [1.3.0] - 2026-04-01

### Added

- Explosive throws now respect wall collisions on the initial throw path; when blocked, the impact point is clamped to the first wall hit.
- Explosive deviation now respects wall collisions and cannot cross blocking walls when determining detonation position.
- Added user notifications when a projectile path is interrupted by a wall during the throw or deviation step.

### Changed

- Updated system and package metadata version to `1.3.0`.

## [1.2.1] - 2026-03-31

### Changed

- Updated system and package metadata version to `1.2.1`.
- Refactored actor roll handling for readability and maintainability in `module/sheets/actor-sheet.mjs`:
    - Weapon roll flow split into focused helpers for eligibility, setup, MOS, damage, ROF rerolls, and chat payload assembly.
    - Explosive roll flow split into focused helpers for form parsing, context setup, deviation resolution, template placement, and chat payload assembly.
    - Ebb roll flow split into focused helpers for discipline resolution, modifier/roll setup, outcome text, damage mapping, and chat payload assembly.
- Introduced shared actor-sheet helper methods to reduce duplication:
    - Shared skill-dice result shaping across weapon, explosive, and ebb rolls.
    - Shared success-die outcome and success-through-experience evaluation.
    - Shared `flags.sla` roll payload base builder.
- Refactored item preparation for performance and clarity in `module/helpers/items.mjs`:
    - Reworked `prepareItems` into focused internal helpers.
    - Replaced discipline/formula nesting scans with map-based lookup.
    - Reduced render-path allocations and avoided no-op sort work.
    - Preserved template-facing output contracts.
- Refactored chat damage application in `module/helpers/chat.mjs` to centralize duplicated victim/armor/HP/report logic while preserving behavior.
- Refactored actor drop-item workflow into focused handlers for species/package/auto-equip flows while preserving existing side effects and notifications.

## [1.2.0] - 2026-03-31

### Added

- Powersuit content pack entries: `Powersuit`, `Dustman Modular System, Sluggish`, `Kanner Valiant IV`, and `Mechanised Punch`.
- New powersuit automation fields on items and item sheets:
    - Armor: `Is Powersuit`, `DEX Cap`, `Init Bonus`.
    - Weapon: `Powersuit Attack Rules`, `Attack Penalty`, and `AD = STR - X`.
- New `Vehicle` actor type with dedicated schema, localization, registration, and actor sheet UI.
- New Vehicles compendium entries for `Growler` and `Darknight Venture`.
- Vehicle sheet weapons section with drag-and-drop weapon equipping.

### Changed

- Updated system and package metadata version to `1.2.0`.
- Powersuit rules are now handled directly by derived/roll logic:
    - Active powersuits replace STR with suit STR.
    - Active powersuits enforce DEX caps and initiative bonuses.
    - Mechanised Punch applies built-in attack penalty and dynamic AD from STR.
- Powersuit entries and examples now explicitly use no required piloting skill.
- Vehicles are implemented as actors (targetable with HP and movement) instead of item documents.
- Vehicle movement ruler is now green up to vehicle move, then red beyond that.

### Fixed

- Vehicle sheet and token tracking expose HP, Armor/Resistance, and Move as first-class actor data.

## [1.1.0] - 2026-03-30

### Added

- Operative (character) weapon attack rolls require the weapon to be equipped; attempting an attack while it is stowed shows a random in-character reminder instead of opening the attack dialog (issue 212). Threat (NPC) sheets are unchanged.

### Changed

- Updated system version to `1.1.0`.

## [1.0.4] - 2026-03-30

### Changed

- Updated system version to `1.0.4`.

### Fixed

- Actor sheet portrait fills the center column again: scoped shared header image rules so they no longer shrink nested portraits to 100×100px (issue 214).

## [1.0.3] - 2026-03-30

### Changed

- Updated system version to `1.0.3`.

### Fixed

- Improved Threat sheet Notes editor toolbar contrast so controls are visible in the light Notes panel.
- Fixed Threat sheet Notes persistence by binding the editor to `system.notes` and adding NPC HTML fields used by the editor.

## [1.0.2] - 2026-03-30

### Fixed

- Fixed Threat sheet armor resistance value inputs being too light grey to read (issue 211).

## [1.0.1] - 2026-01-16

### Changed

- Updated system metadata for the `1.0.1` release in `system.json`, including the release download URL.
- Refined dialog and chat styling in SCSS to improve UI consistency and readability.
- Renamed project display metadata to align with SLA Industries naming.

### Removed

- Removed obsolete files as part of release cleanup.

## [1.0.0] - 2026-01-13

### Changed

- Updated system version and release download URL in `system.json` for the `1.0.0` release.

### Removed

- Removed the outdated `packages.db` file from the project.

## [0.24.0]

### Added

- Optional long range feature setting to toggle long range penalties.
- Optional target-required feature setting to allow attacks without selecting a target.
- Optional automatic ammo consumption setting.
- Optional low ammo validation setting.
- Optional automatic wound penalties setting.
- Optional NPC wound tracking setting, including NPC sheet visibility behavior.

## [0.20.1]

### Fixed

- Melee weapon roll calculations now use STR instead of always using DEX.
- Double-application of Combat Defense and Acrobatic Defense penalties in melee attacks.

## [0.20.0]

### Added

- Clickable Species, Package, and Skills headers on actor sheets for direct Compendium navigation.

### Fixed

- Migration version synchronization.

## [0.19.2]

### Added

- GM-visible Skill Check chat card buttons to adjust TN after rolls.
- Quick-roll "bolt" icon for Ebb Formulas on actor sheets.

### Changed

- Button styling and hover behavior for target number adjustment controls.
- Default global target number changed from `11` to `10`.
- Roll UI logic now restricts tactical/difficulty controls to appropriate roll types.

### Fixed

- Ebb modifier string concatenation issue in Ebb rolls.
- Ebb formula nesting under Disciplines.
- Combat defense modifier application in the Melee Attack Dialog.
- Migration version synchronization.

## [0.19.0]

### Added

- Functional melee defense inputs for Target Combat Defense, Acrobatic Defense, and Prone status.
- GM-visible post-roll Target Number adjustment buttons for Weapon/Skill chat cards.

### Fixed

- System-wide target number corrected from `11` to `10`.

## [0.14.2]

### Added

- Calculated weapon damage display on Threat sheets, matching Character sheet behavior.
- Automatic startup migration for legacy natural weapons.

## [0.14.1]

### Added

- Automatic minimum damage enforcement for weapon rolls.
- Calculated combat loadout damage display instead of raw formulas.
- Migration for legacy natural weapon formulas (`1d10` to STR-based formulas).

## [0.14.0]

### Added

- Quick Start Gear compendium pack.
- World item sync mechanism for SLA Species folder data consistency.

### Changed

- Ebb Disciplines configuration updated to match the official discipline list.

### Removed

- Legacy `speciesStats` and `species` helper lists from `config.mjs`.

### Fixed

- Syntax error in `config.mjs` blocking character sheets.
- Missing Human species item creation.
- Syntax error in `actor.mjs` caused by a missing brace.
- `.gitignore` handling for local LevelDB cache folders in `packs/`.

## [0.13.2-alpha]

### Fixed

- Crash when applying encumbrance penalties to Threat actors missing required data structures.
- Threat derived-stat calculation failure when `ratings` data was missing.
- Threat sheet Armor PV display to show calculated effective value.

## [0.13.1-alpha]

### Fixed

- Unclickable firing mode "Enable" toggle in item sheets.
- Threat PV derivation from equipped armor with degradation rules.
- Threat movement speeds resetting to `0` on update.

## [0.13.0-alpha]

### Added

- Major in-universe item sheet theming (Catalogue, Textbook, Spectral, Dossier).
- Dedicated visual identity for Threat sheets.
- Streamlined single-view layouts for singular items.
- Specialized grid layouts for Drugs and Ebb Formulas.
- Reorganized powered armor and firing modes into dedicated lower panels.
- Explosive refinement with dual-template support (Kill Zone and Max Blast) and auto-delete on empty quantity.

## [0.12.0-alpha]

### Added

- Full explosives system with grenade automation, deviation, and template placement.
- Dedicated Explosive item type with blast radius, damage, AD, and cost fields.
- Canvas target-point auto-aim for grenades.
- Automatic deviation and fumble behavior for grenade throws.
- Dual measured templates for kill and max blast zones.
- Explosive quantity tracking in the Combat tab.
- Auto-deletion of explosive items when quantity reaches zero.

### Fixed

- `Ray` global deprecation warning compatibility for Foundry V13+.
- Range calculation failure when actor token resolution was incorrect.

## [0.10.3-alpha]

### Added

- Powered armor support with STR/DEX/Movement modifiers.
- Powered armor dead weight rule when resistance is destroyed.
- Automatic "Dead" overlay application/removal based on HP.

### Changed

- Armor Damage handling now applies AD reduction before PV is calculated.

### Fixed

- Migration added to initialize new armor fields for existing items.

## [0.10.0-alpha]

### Added

- Character and Threat sheet visual overhaul for improved contrast and readability.
- Dossier theme styling for Species and Package item sheets.
- Dark-theme chat styling for damage result cards.

### Fixed

- Invisible ProseMirror editor controls on dark backgrounds.
- Threat sheet notes minimum height behavior.
- Missing CSS classes in item sheet template partials.

## [0.9.3-alpha]

### Added

- `SlaActorSheet` with expanded character management and roll tooling.
- Wound and condition tracking with derived penalty automation.
- SCSS-based styling system migration.

### Fixed

- Deprecation warnings for `renderTemplate` and `Hooks.on("renderChatMessage")`.
- Condition penalty behavior restoration.
- Damage button failure after Luck usage.

### Changed

- Default stats initialization changed from `10` to `1`.
- Formatting updates to `template.json`.

## [0.8.3-alpha]

### Added

- Luck dialog for rerolls and modifier application.
- Initial character sheet styling.

## [0.7.3-alpha]

### Added

- Roll icons for Threat attributes and related roll entry points.
- Weapon attack type support with migration logic.

### Fixed

- Ammo handling bug.

## [0.4.4-alpha]

### Added

- Reserved dice option in melee attack dialog.
- Drug consumption feature and corresponding drug item field updates.

## [0.4.2-alpha]

### Added

- Weapon reload logic and ammo type selector.
- Threat sheet theme and NPC sheet layout improvements.

## [0.3.1-alpha]

### Added

- Ebb discipline linking.
- Combat loadout refactor into partial templates.
- Dark theme updates.

## [0.2.5-alpha]

### Added

- Office Dossier theme for Species and Package items.
- Combat fields for Ebb Formula item sheets.

## [0.2.3-alpha]

### Fixed

- (#18) Ratings points issue.

## [0.2.2-alpha]

### Fixed

- (#13) Skill drops not working.
- (#10) Roll dialog options/readability issues.
- (#8) Damage modifier review and corrections.

## [0.1.0-alpha]

### Added

- Droppable Species and Package items for initial character setup.
- Initial attributes and skills assignment from dropped setup items.
- Skill rank increment when granted by both Species and Package.
- Hidden cost display for skills and non-gear items.
- Skill maximum cap (rank 4).
- Skill-drop areas for Species and Package items instead of plain text fields.

### Fixed

- Ranged weapon attack modifier regression.
- Stunned status toggle getting stuck.
- Damage application targeting both selected token and target.
- Degree of success display regression on weapon attacks.

[Unreleased]: https://github.com/VacantFanatic/sla-foundry/compare/2.18.0...HEAD
[2.15.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.15.0
[2.10.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.10.0
[2.9.4]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.9.4
[2.9.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.9.2
[2.9.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.9.1
[2.9.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.9.0
[2.8.5]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.8.5
[2.8.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.8.2
[2.5.4]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.5.4
[2.5.3]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.5.3
[2.5.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.5.2
[2.5.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.5.1
[2.5.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.5.0
[2.4.7]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.7
[2.4.6]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.6
[2.4.5]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.5
[2.4.4]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.4
[2.4.3]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.3
[2.4.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.2
[2.4.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.4.0
[2.3.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.3.0
[2.2.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.2.1
[2.2.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.2.0
[2.1.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.1.0
[2.0.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.0.1
[2.0.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/2.0.0
[1.3.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.3.2
[1.3.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.3.1
[1.3.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.3.0
[1.2.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.2.0
[1.2.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.2.1
[1.1.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.1.0
[1.0.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.0.1
[1.0.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/1.0.0
[0.24.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.24.0
[0.20.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.20.1
[0.20.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.20.0
[0.19.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.19.2
[0.19.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.19.0
[0.14.2]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.14.2
[0.14.1]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.14.1
[0.14.0]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.14.0
[0.13.2-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.13.2-alpha
[0.13.1-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.13.1-alpha
[0.13.0-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.13.0-alpha
[0.12.0-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.12.0-alpha
[0.10.3-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.10.3-alpha
[0.10.0-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.10.0-alpha
[0.9.3-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.9.3-alpha
[0.8.3-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.8.3-alpha
[0.7.3-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.7.3-alpha
[0.4.4-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.4.4-alpha
[0.4.2-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.4.2-alpha
[0.3.1-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.3.1-alpha
[0.2.5-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.2.5-alpha
[0.2.3-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.2.3-alpha
[0.2.2-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.2.2-alpha
[0.1.0-alpha]: https://github.com/VacantFanatic/sla-foundry/releases/tag/0.1.0-alpha
