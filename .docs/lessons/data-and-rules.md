# Lessons: data-and-rules

Data model/schema, documents and hooks, derived data, chat, settings, i18n, rules implementation.

## Schema and data shape

- **A field that is not in `defineSchema()` does not exist, and nothing tells you.** `TypeDataModel` drops undeclared
  keys silently, whether they come from a form or from code. #348: `header-card.hbs` bound `name="system.bio.lad"`
  (the real field is `bio.ladAccount`), and the wrong binding was re-added several times because nothing flagged it. The
  ammo system read `item.system.magazineId`, which `SlaWeaponData` never declared. A scan of every
  `name="system...."` binding (`tests/unit/form-field-schema-conformance.test.mjs`) found four more live cases at once.
  Rule: before trusting `system.<field>`, confirm it is declared; fix the bug class with a scan, not one field.
- **A `StringField` with `choices` rejects its own `initial: ''` unless `blank: true`.** `blueprintNews.colourCode`
  failed `Item.create` ("may not be a blank string"). Unit tests that source-scan `defineSchema()` cannot see this;
  create a real document in a live world for any new `choices` field.
- **`TypeDataModel.migrateData` also runs on partial update data.** A "derive `carryState` from `equipped` when
  missing" migration turned `update({'system.equipped': false})` into `carryState: 'carried'` (#485). Unit tests that
  called the pure migration missed it; `regression-carry-state.spec.js` caught it. Give the new field no stored default
  and derive the legacy value in `prepareBaseData`. An `initial` would also have reset every equipped item.
- **One flag, one meaning.** `equipped` already means "worn/carried" (it drives weight), so a per-attack shield
  pass/fail (#351) became a transient, DOM-read checkbox on the Apply Damage card rather than a second use of the
  flag. When the rule needs three states ("owned, not carried"), add `carryState` and keep `equipped` as a synced
  mirror written only in `SlaItem#_preUpdate`/`_preCreate`; every existing reader kept working.
- **An actor-level aggregate represents one contributor.** `system.armor.resist` is synced with _one_ equipped powered
  armor's resistance for token-bar editing. A shield's separate pool stays on the item's own `system.resistance`;
  folding it into the aggregate would mix two pools in one number.
- **Don't let a related document overwrite a stat that belongs to another.** Reload wrote the clip's `ammoCapacity || 10`
  into the weapon's `system.maxAmmo`, losing the GM's configured clip size (#408). Keep the configured value and track
  the transient one separately (`loadedCapacity`).

- **A branch nested inside a type guard is dead code, and a migration loop is not unit tested.** #517: the vehicle
  backfill (`getVehicleActorMigrationData`) sat inside `if (actor.type === 'character' || 'npc')` in
  `migrateWorld`, so it never ran and existing vehicles never got `notes`, `skill` or `dimensions`. Put each actor
  type's update in a pure function that branches on `type` itself (`getActorMigrationUpdate`), and unit test it per
  type. Do not leave a type check inside another type's guard.
  Why review missed it: the review read the vehicle branch's own logic and never checked whether the enclosing guard
  could ever be true for a vehicle, and the loop has no test.

## Derived data and Active Effects on it

- **Don't re-derive over a value the user can toggle independently.** `_calculateWounds()` forced
  `conditions.stunned = true` whenever `wounds.head` was set, on every `prepareDerivedData`, so a GM's manual Stunned
  clear was undone on the next render; `_handleWoundEffects` also re-evaluated head on _any_ wound change and
  resurrected a removed effect. Mirror the real effect state, and gate the sync on the specific field that changed.
- **A derived field recomputed every pass drops its Active Effect contribution unless the recompute folds it back.**
  #373: `_calculateDerived()` overwrote `system.move.closing/rushing` from `computeMovement()`, discarding what core had
  applied. Stats (`computeActiveEffectStatBonus`) and HP (`system.hp.bonus`) already re-resolved AE fresh. Resolve
  `computeActiveEffectKeyValue(...)` and pass it in. When you find one field with this bug, check every other field
  the same override computes.
- **`??` does not catch NaN, so `Number(x) ?? 0` is wrong.** `Number(undefined)` is `NaN`, and `NaN ?? 0` stays
  `NaN`. `actor.mjs` read `hpVal = Number(system.hp?.value) ?? 0`, so a missing HP made `dead`/`critical` silently
  false (#518). Coerce with `Number(x) || 0`, or put the fallback inside (`Number(x ?? 0)`), and use `resolveHpValue()`
  in `derived/wounds.mjs`. The same bug sat in `actor-sheet.mjs` stat colouring (fixed in the same PR).
  Why review missed it: the review read the line as "default to 0" and did not check what `Number()` returns for
  `undefined`; the derived-data tests passed a number, never `undefined`.

## Rules implementation

- **Read the prose around a rulebook table, not just the table.** Ebb MOS tiers are mutually exclusive ("not possible to
  downgrade", one reward per tier). `getEbbMosDamageBonus` stacked +1/+2/+4 on top of the reuse/FLUX rewards. Look for
  "instead of" / "not cumulative" language before assuming later rows include earlier ones.
- **Hard invariants belong outside optional settings.** `applyRangedModifiers` only blocked an empty weapon inside
  `enableLowAmmoValidation`, and `regression-modifiers.spec.js` asserted the buggy behaviour (#410). Settings tune soft
  rules; if a test's expected value looks surprising, check the rulebook, not the test.
- **An explicit user choice is checked before any recorded fallback.** `resolveEbbFormulaVictim` tested
  `parentTargets.length > 0` before `type === 'selected'`, so "Apply to Selected" always hit the recorded target. A
  sibling branch ordered correctly, which hid it. Put the explicit check first and add a test that it beats a non-empty
  fallback.
- **When cost and commit are separate loops, handle every branch the cost loop counts.** `XpDialog._commitChanges`
  `continue`d past `isNew` entries that `_calculateCosts` still billed (2 XP each, no ledger row, no item). Pin the
  triple (cost, ledger row, document change) in a test.
- **A gated flow may be gated by a world setting, not canvas state.** `canProceedWithWeaponAttack` only requires a
  target when `enableTargetRequiredFeatures` is on, so Attack-dialog e2e specs can set it false (and restore it)
  instead of faking tokens.

## Documents, hooks, multi-client

- **A document's `_onUpdate` runs on every connected client.** #418: `SlaActor#_onUpdate` ran `toggleStatusEffect` and
  the HP clamp on all clients, so players hit "lacks permission" on NPCs and clients raced on the same effect. Guard
  every write in a lifecycle hook with `game.user.id !== userId`; when a player must change a document they cannot
  modify, check `canUserModify` and relay a narrow `{ action, actorUuid }` over the system socket to the active GM
  (`head-wound-permissions.test.mjs`). A GM-only e2e cannot see this class; `regression-head-wound-permissions.spec.js`
  logs in a second PLAYER client (`joinAs`).
- **State in one client's memory is invisible to everyone else.** The once-per-turn movement lock was a per-browser
  `Map`, so no "has moved" marker was possible. Store shared state as a document flag (user writes, active GM clears);
  keep the local copy only as a fast path. Status icons also need to be unique (Dead and Critical shared the skull).
- **A hook that starts async work does not make `await document.update()` wait for it.** After moving the effect sync
  from `SlaItem#setEquipped` into `SlaActor#_onUpdateDescendantDocuments`, callers raced. `item.effectsSettled()` awaits
  the per-item queue. A "delete stale, then create" sync is not idempotent under overlap, so use a per-key queue
  (`helpers/keyed-queue.mjs`), and an e2e for a hook-driven effect must not `await` the sync it is proving.
- **A fire-and-forget `ChatMessage.create()` resolves the caller early.** `postDamageResultChat`/`postHealResultChat` did
  not `await` it, so reading `game.messages` right after `applyDamageToVictim` found nothing.
- **A UUID helper written for one document type breaks for the others.** `resolveActorFromUuid` did
  `(await fromUuid(uuid))?.actor`, correct for Token UUIDs (live play) but `null` for Actor UUIDs, so
  `onApplyDamage`, `onApplyEbbEffects` and `onRemoveEbbWounds` silently no-op'd and looked like three unrelated bugs (#379).
  Check every caller's real input type and prefer `instanceof Actor` to drilling into a type-specific property.
- **`createEmbeddedDocuments` does not return documents in input order** (swapped in 5 of 40 probe runs, even with all
  system hooks off; a character also gets an auto-created natural weapon). Never destructure by position for 2+
  documents; use `created.find((d) => d.name === name)` or type. When a spec fails in a different place each run, suspect
  the setup before the product.
- **A cross-owner update from a player client throws unless the GM applies it.** #516: the tactical wound roll called `targetActor.update()` on an NPC the player did not own, so the damage roll was blocked. Route any write to a document the rolling user may not own through a `game.socket` relay to the active GM (`module/helpers/chat/wound-relay.mjs`, same event as the money ledger and head wound), and have the GM side allowlist the fields. Why review missed it: the review read the wound outcome logic and its tests, which only cover the pure function, and did not check who calls `update()` on the target or what permission that call needs.

- **A world-wide write in `ready` must check `isGM`, and must not block the listeners behind it.** #515: the `ready`
  hook ran `migrateWorld()` for every connected user. Players cannot update unowned actors or world settings, so their
  first load after an upgrade threw. The awaited throw skipped `SLAChat.init()` (dead chat buttons for that session),
  and a failed run left `schemaVersion` unset so it re-ran on every load. Gate the decision in a pure helper
  (`module/helpers/migration-gate.mjs`, unit-tested), and wrap the migration in try/catch so the rest of `ready` still runs.
  Why review missed it: review read the migration's own logic and never asked which user runs the hook, nor what an
  awaited failure skips later in the same hook.

## Formula input and evaluation

- **Item text is not trusted code.** A damage formula is a `StringField` a player can edit. It is stored raw in chat
  flags and re-rendered on the GM's client, so an `eval` or `Function()` evaluator is a cross-user code path, not a
  local one. Three copies of `Function('"use strict";return (' + x + ')')()` existed in `chat/damage.mjs`,
  `sheet-helpers.mjs` and `items.mjs`, each with different guards. Root cause: the first resolver treated formula
  text as math, and each later copy was made by copy-paste, so a review finding fixed in one copy would not reach the
  others. Fix: one parser (`static-formula.mjs`) and a source-scan test that fails on any `eval`/`Function` in
  `module/`. Use a scan, not review, to keep this closed.
- **`includes('d')` is not dice detection.** `@dmgMod` and `@adValue` contain a `d`, so the label showed the raw
  formula. Detect dice with `/(?:^|[^@\w.])\d*d\d+/i`.
- **Do not write Roll's private `_total`.** Writing the weapon minimum into `roll._total` made the posted roll report
  the raised total and relied on Foundry internals. Pass the adjusted total in the template data. The weapon ROF reroll
  rebuilds its roll with the public `Roll.fromTerms` (`rollWithRecomputedTotal` in `dice.mjs`) and uses the new object.
  The Luck reroll still reassigns `_total` (`luck-dialog.mjs`): `fromTerms` rejects the mixed evaluated and unevaluated
  terms its "+ amount" term creates. It is allowlisted in `no-formula-eval.test.mjs` until that is reworked.

## Chat, settings, i18n

- **Stored chat messages keep their old markup.** Restyling a template only changes new cards. Keep old class names
  harmless when removing a rule.
- **Foundry strips the `hidden` attribute from stored chat HTML.** #444: a `<div class="dice-tooltip" hidden>` rendered
  open. Use a class (`is-collapsed`) for initial state, and test through a real `ChatMessage.create` rendered in
  `#chat`, not a detached fragment. When a report says "collapsed", find the specific element that is visibly open
  before designing anything.
- **Chat text is stored, so it is a translation problem and an injection surface.** Content is baked in the roller's
  language and the templates print notes with `{{{ }}}`, so an actor name like `<img src=x onerror=...>` was raw HTML in
  everyone's log. Escape names when they enter the string (`esc()`), keep `t()` tolerant of a missing `game` so pure
  builders stay unit-testable, and load the real English file in tests instead of hard-coding wording.
- **Settings text hard-coded at registration cannot be translated, and the doc drifts.** Twelve settings had English
  `name`/`hint` literals and `WORLD_SETTINGS.md` lacked `packagesCompendiumId`. Register from a data table and test it
  against the language file and the doc. Display names may change; keys may not (worlds store values under the key).
- **Write the two-client repro before building a fix for "X is broken".** Issue 420: `regression-roll-visibility.spec.js`
  (GM + roller + observer) showed core's chat-bar visibility already hides SLA rolls, which turned a suspected core bug
  into a scoped feature plus one real leak (the Luck dialog's `game.dice3d.showForRoll` passes no whisper/blind).
- **A "single writer" for money must also catch the writers you do not own.** The money ledger (#497) owns
  `finance.credits/unis`, but Item Piles, macros and GM edits write them with a plain `actor.update`. A
  `preUpdateActor` guard appends a ledger line (drop = purchase, rise = adjustment, never an earning, so it cannot
  trigger debt repayment) to the same update, and the ledger's own writes pass the `slaLedger` update option to skip it.
  Any code that writes credits and a ledger together (the XP dialog) must pass that option too, or the line is doubled.
- **A language key must never be the dotted prefix of another key.** Foundry expands `lang/*.json` keys into a nested object, so `SLA.Ledger.Currency` next to `SLA.Ledger.Currency.credits` collides and translations stop loading: every sheet showed raw keys (`SLA.ItemSheet.Discipline.Stamp`) and unrelated e2e specs failed in CI. `tests/unit/lang-key-prefix.test.mjs` now guards it; name the parent `...CurrencyLabel`.

- **A fallback for "invalid" input turns bad stored data into silent data loss.** `advanceScl` treated any unparseable
  current SCL as 10, so a stored `18K.5` was replaced by `10.2` on the next BPN payout with no warning, and the ledger
  line even claimed it started from 10. An update guard only protects new writes, not values already stored (or imported).
  Empty can safely mean "default"; a non-empty value that fails validation must be left alone, reported to the GM, and
  recorded where the action is logged.
- **A defensive default placed after a read does not protect the read.** `_calculateEncumbrance` wrote
  `system.armor.resist` inside the armor loop, but `if (!system.armor) system.armor = {...}` ran after it, so an actor with no
  `system.armor` and an equipped resistant armor threw (issue #519). Put every default above the first read or write it
  guards. Why review missed it: reviewers checked that the default existed, not the line order of its first use.
- **Authorise a relay from state the author cannot write.** The wound relay checked that the card's author owned the attacker, then took the target from `card.flags.sla.targets`. Those flags belong to the author, so the author could rewrite the target to any actor and have the GM apply a wound to it. The GM now records each card's targets at creation in a world setting only the GM can write (`module/helpers/chat/attack-target-ledger.mjs`), and the relay reads that record. Any check the GM makes on a chat message must come from a source the message's author cannot edit.

- Render must not write to the document. The actor sheet and combat HUD filled in missing `stats`/`wounds`/`conditions` and synced Active Effect conditions onto `actor.system` on every render. The document then differed from its source for no data reason, and a view could change what another render read. Build the template's copy (`renderSystemView`) and sync into a local object (`buildVitalsContext`). `tests/unit/render-no-document-writes.test.mjs` checks the document's keys and JSON are unchanged after a render. Item rows in `prepareItems` still write derived fields onto shared Item documents; that is a separate follow-up.
- Item rows for templates are copies. `prepareItems` used to set `resolvedDamage`, `clipCapacity`, `isReloadable`, `img`, `formulas` and Ebb labels on the Item documents themselves, so every render and the combat HUD changed what the rolls and other sheets saw. Rows now come from `itemRow()`, and `tests/unit/prepare-items-no-mutation.test.mjs` checks the input Items are unchanged. When a template needs a new item field, add it to the row, not to the document.
- A chat card's notes are printed unescaped (`{{{notes}}}`), and the card's own flags are editable by its owner. Difficulty changes read `flags.notes` back and render it, so a note typed or stored with an image tag that has an event handler ran in the GM's browser. `sanitizeChatHtml` keeps only the markup the chat helpers write and escapes any other tag, at creation and on difficulty change. `tests/unit/chat-notes-sanitize.test.mjs` covers it, and `tests/unit/triple-brace-allowlist.test.mjs` makes every new `{{{ }}}` list its source.
- The simple-content dialog prints its content with `{{{html}}}`. Every caller was checked: each passes a template rendered with double braces (escaped) or names run through `escapeHTML`. A new caller that passes raw player text must escape it, and the allowlist entry should be updated when the callers change.
- One failing document must not stop a world migration. The migration ran every document in one loop, so a single throw skipped all the documents after it, and the schema version stayed behind, so the same document blocked every later load. Each document now runs through `runMigrationStep` (`module/migration/pure.mjs`). The failures are listed, the rest still migrate, and the schema version is left behind so the next load retries only what is left. `tests/unit/migration-per-document.test.mjs` covers the step.
