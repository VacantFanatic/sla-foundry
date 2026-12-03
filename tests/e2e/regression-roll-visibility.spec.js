/**
 * Issue #420: a roll posted in a non-public chat mode must not show its result card to
 * players who are not recipients (and, for blind rolls, not to the roller either).
 *
 * Needs three independent clients: the GM (FOUNDRY_USER), a roller and an observer. A
 * GM-only test cannot see this bug class, because a GM always sees every card.
 *
 * Covers every roll type that posts through `roll.toMessage`: stat, weapon, Ebb and damage.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, joinAs, waitForSLASystem } = require('./fixtures');

const ROLLER = 'E2E Visibility Roller';
const OBSERVER = 'E2E Visibility Observer';
const WEAPON_NAME = 'E2E Vis Weapon';
const EBB_NAME = 'E2E Vis Formula';
const DAMAGE_FLAVOR = 'E2E VIS DAMAGE MARKER';

test.describe.configure({ mode: 'serial' });

/**
 * Each entry runs one real roll orchestrator on the roller's client. `marker` is text that only
 * appears in that roll's own result card, so finding it proves the card content is on screen.
 */
const ROLL_TYPES = [
    {
        type: 'stat',
        marker: 'KNOW CHECK',
        run: async ({ actorId }) => {
            const { executeStatRoll } = await import('/systems/sla-industries/module/sheets/actor/stat-rolls.mjs');
            await executeStatRoll({ actor: game.actors.get(actorId) }, 'know');
        }
    },
    {
        type: 'weapon',
        marker: WEAPON_NAME.toUpperCase(),
        run: async ({ actorId, weaponId }) => {
            const actor = game.actors.get(actorId);
            const form = document.createElement('form');
            form.innerHTML = `
                <input name="modifier" value="0">
                <input name="aim_sd" value="0">
                <input name="aim_auto" value="0">
                <input name="combatDef" value="0">
                <input name="acroDef" value="0">
                <input type="checkbox" name="prone">
                <input type="checkbox" name="charging">
                <input type="checkbox" name="targetCharged">
                <input type="checkbox" name="sameTarget">
                <input type="checkbox" name="breakOff">
                <input type="checkbox" name="natural">
                <input name="reservedDice" value="0">
            `;
            const { canProceedWithWeaponAttack, resolveRangedAttackContext } =
                await import('/systems/sla-industries/module/sheets/actor/weapon-gates.mjs');
            const { resolveCombatSkillRank, generateSheetTooltip, resolveSheetDamageDisplay, buildSlaRollFlags } =
                await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
            const { applyMeleeModifiers, applyRangedModifiers } =
                await import('/systems/sla-industries/module/helpers/modifiers.mjs');
            const sheet = { actor };
            sheet._canProceedWithWeaponAttack = (item, opts) => canProceedWithWeaponAttack(sheet, item, opts);
            sheet._resolveCombatSkillRank = (skillInput) => resolveCombatSkillRank(actor, skillInput);
            sheet._resolveRangedAttackContext = (item, isMelee) => resolveRangedAttackContext(sheet, item, isMelee);
            sheet._applyMeleeModifiers = (f, strValue, mods) => applyMeleeModifiers(f, strValue, mods);
            sheet._applyRangedModifiers = (item, f, mods, notes, flags, options) =>
                applyRangedModifiers(item, f, mods, notes, flags, options);
            sheet._generateTooltip = (roll, mod, sdMod) => generateSheetTooltip(roll, mod, sdMod);
            sheet._resolveDamageDisplay = (formula) => resolveSheetDamageDisplay(formula, actor);
            sheet._buildSlaRollFlags = (params) => buildSlaRollFlags(params);
            const { processWeaponRoll } = await import('/systems/sla-industries/module/sheets/actor/weapon-rolls.mjs');
            await processWeaponRoll(sheet, actor.items.get(weaponId), form, true);
        }
    },
    {
        type: 'ebb',
        marker: EBB_NAME.toUpperCase(),
        run: async ({ actorId, ebbId }) => {
            const actor = game.actors.get(actorId);
            const { generateSheetTooltip, resolveSheetDamageDisplay, buildSlaRollFlags } =
                await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
            const sheet = {
                actor,
                _generateTooltip: (roll, mod, sdMod) => generateSheetTooltip(roll, mod, sdMod),
                _resolveDamageDisplay: (formula) => resolveSheetDamageDisplay(formula, actor),
                _buildSlaRollFlags: (params) => buildSlaRollFlags(params)
            };
            const { executeEbbRoll } = await import('/systems/sla-industries/module/sheets/actor/ebb-rolls.mjs');
            await executeEbbRoll(sheet, actor.items.get(ebbId));
        }
    },
    {
        type: 'damage',
        marker: DAMAGE_FLAVOR,
        run: async ({ actorId }) => {
            const { executeStandardDamageRoll } =
                await import('/systems/sla-industries/module/helpers/chat/damage.mjs');
            await executeStandardDamageRoll({
                actor: game.actors.get(actorId),
                rollFormula: '1d6',
                flavorText: 'E2E VIS DAMAGE MARKER'
            });
        }
    }
];

/** [chat mode, roller sees card, observer sees card, GM sees card] */
const MATRIX = [
    ['public', true, true, true],
    ['gm', true, false, true],
    ['blind', false, false, true],
    ['self', true, false, false]
];

test.describe('Roll visibility: every roll type in each chat mode (three clients)', () => {
    let gm;
    let gmContext;
    let roller;
    let observer;
    let setup;
    let originalTargetSetting;

    /** Rendered text of a chat message on a client, or '' when it is not in the log. */
    const cardText = (page, id) =>
        page.evaluate(
            (messageId) =>
                document.querySelector(`#chat .chat-message[data-message-id="${messageId}"]`)?.innerText ?? '',
            id
        );

    test.beforeAll(async ({ browser, baseURL }) => {
        test.setTimeout(180_000);
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        gmContext = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await gmContext.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
        test.skip(!(await gm.evaluate(() => game.user?.isGM === true)), 'Requires a Gamemaster account');

        setup = await gm.evaluate(
            async (names) => {
                for (const u of game.users.filter((x) => [names.roller, names.observer].includes(x.name))) {
                    await u.delete();
                }
                const originalTarget = game.settings.get('sla-industries', 'enableTargetRequiredFeatures');
                // The weapon roll is about visibility, not the target-required gate.
                await game.settings.set('sla-industries', 'enableTargetRequiredFeatures', false);
                const rollerUser = await User.create({ name: names.roller, role: CONST.USER_ROLES.PLAYER });
                const observerUser = await User.create({ name: names.observer, role: CONST.USER_ROLES.PLAYER });
                const actor = await Actor.create({
                    name: 'E2E Visibility Actor',
                    type: 'character',
                    ownership: { default: 0, [rollerUser.id]: 3 },
                    system: { stats: { str: { value: 5 }, flux: { value: 5, max: 6 }, luck: { value: 5, max: 5 } } }
                });
                // Look items up by name: the returned array is not guaranteed to match the input order.
                const created = await actor.createEmbeddedDocuments('Item', [
                    {
                        name: names.weapon,
                        type: 'weapon',
                        system: { attackType: 'melee', skill: 'melee', damage: '1d10', equipped: true }
                    },
                    { name: 'E2E Vis Discipline', type: 'discipline', system: { rank: 2 } },
                    {
                        name: names.ebb,
                        type: 'ebbFormula',
                        system: { cost: 0, formulaRating: 7, discipline: 'E2E Vis Discipline', damage: '1d10' }
                    }
                ]);
                const weapon = created.find((i) => i.name === names.weapon);
                const ebb = created.find((i) => i.name === names.ebb);
                return {
                    originalTarget,
                    actorId: actor.id,
                    weaponId: weapon.id,
                    ebbId: ebb.id,
                    rollerId: rollerUser.id,
                    observerId: observerUser.id
                };
            },
            { roller: ROLLER, observer: OBSERVER, weapon: WEAPON_NAME, ebb: EBB_NAME }
        );
        originalTargetSetting = setup.originalTarget;
        roller = await joinAs(browser, ROLLER, baseURL);
        observer = await joinAs(browser, OBSERVER, baseURL);
        // The weapon gate reads `equipped` on the roller's own copy; make sure that copy is settled.
        await roller.page.waitForFunction(
            ({ a, w }) => game.actors.get(a)?.items.get(w)?.system.equipped === true,
            { a: setup.actorId, w: setup.weaponId },
            { timeout: 15_000 }
        );
    });

    test.afterAll(async () => {
        await roller?.context.close().catch(() => {});
        await observer?.context.close().catch(() => {});
        if (gm && setup) {
            await gm
                .evaluate(
                    async ({ s, target }) => {
                        await game.settings.set('sla-industries', 'enableTargetRequiredFeatures', target);
                        await game.actors.get(s.actorId)?.delete();
                        await game.users.get(s.rollerId)?.delete();
                        await game.users.get(s.observerId)?.delete();
                    },
                    { s: setup, target: originalTargetSetting }
                )
                .catch(() => {});
        }
        await gmContext?.close().catch(() => {});
    });

    /** Runs one roll orchestrator on the roller's client; returns every chat message it created. */
    const rollInMode = (rollType, mode) =>
        roller.page.evaluate(
            async ({ runSource, ids, mode: m }) => {
                await game.settings.set('core', 'messageMode', m);
                const before = new Set(game.messages.map((x) => x.id));
                // eslint-disable-next-line no-new-func
                const run = new Function(`return (${runSource});`)();
                await run(ids);
                return game.messages
                    .filter((x) => !before.has(x.id))
                    .map((x) => ({ id: x.id, blind: x.blind, whisper: x.whisper.length }));
            },
            { runSource: rollType.run.toString(), ids: setup, mode }
        );

    for (const rollType of ROLL_TYPES) {
        for (const [mode, rollerSees, observerSees, gmSees] of MATRIX) {
            test(`${rollType.type} / ${mode}: roller=${rollerSees} observer=${observerSees} GM=${gmSees}`, async () => {
                const messages = await rollInMode(rollType, mode);
                expect(messages.length, 'the roll created a chat message').toBeGreaterThan(0);
                // Every stored message must carry the chosen mode; otherwise the chat selector is ignored.
                for (const m of messages) {
                    expect(m.blind, `message ${m.id} blind flag`).toBe(mode === 'blind');
                    expect(m.whisper > 0, `message ${m.id} whispered`).toBe(mode !== 'public');
                }

                for (const page of [gm, roller.page, observer.page]) {
                    for (const m of messages) {
                        await page
                            .waitForFunction((id) => game.messages.has(id), m.id, { timeout: 15_000 })
                            .catch(() => {});
                    }
                }
                await roller.page.waitForTimeout(1000);

                const sees = async (page) => {
                    for (const m of messages) {
                        if ((await cardText(page, m.id)).includes(rollType.marker)) return true;
                    }
                    return false;
                };
                expect({
                    roller: await sees(roller.page),
                    observer: await sees(observer.page),
                    gm: await sees(gm)
                }).toEqual({ roller: rollerSees, observer: observerSees, gm: gmSees });
            });
        }
    }

    /**
     * Luck rerolls edit the original message, so their Dice So Nice animation must follow that
     * message's visibility. Dice So Nice is not installed in CI, so stub `game.dice3d`.
     */
    for (const [mode, expectBlind, expectWhisper] of [
        ['public', false, false],
        ['gm', false, true],
        ['blind', true, true]
    ]) {
        test(`luck reroll animation follows a ${mode} message`, async () => {
            const [message] = await rollInMode(ROLL_TYPES[0], mode);
            const calls = await roller.page.evaluate(
                async ({ actorId, messageId }) => {
                    const calls = [];
                    game.dice3d = { showForRoll: async (...args) => calls.push(args.slice(2)) };
                    try {
                        const { LuckDialog } = await import('/systems/sla-industries/module/apps/luck-dialog.mjs');
                        const actor = game.actors.get(actorId);
                        const roll = game.messages.get(messageId).rolls[0];
                        await new LuckDialog(actor, roll, messageId, {})._applyRerollSD();
                    } finally {
                        delete game.dice3d;
                    }
                    return calls;
                },
                { actorId: setup.actorId, messageId: message.id }
            );
            expect(calls).toHaveLength(1);
            const [synchronize, whisper, blind, messageId] = calls[0];
            expect(synchronize).toBe(true);
            expect(blind).toBe(expectBlind);
            expect(Array.isArray(whisper)).toBe(expectWhisper);
            expect(messageId).toBe(message.id);
        });
    }

    /** Messages created on the GM's client after `beforeIds`, with their visibility. */
    const gmNewMessages = (beforeIds) =>
        gm.evaluate(
            (before) =>
                game.messages
                    .filter((x) => !before.includes(x.id))
                    .map((x) => ({ id: x.id, blind: x.blind, whisper: x.whisper.length })),
            beforeIds
        );

    test('an explicit messageMode overrides the chat bar', async () => {
        const messages = await roller.page.evaluate(async (actorId) => {
            await game.settings.set('core', 'messageMode', 'public');
            const { executeStatRoll } = await import('/systems/sla-industries/module/sheets/actor/stat-rolls.mjs');
            const before = new Set(game.messages.map((x) => x.id));
            await executeStatRoll({ actor: game.actors.get(actorId) }, 'know', { messageMode: 'blind' });
            return game.messages
                .filter((x) => !before.has(x.id))
                .map((x) => ({ blind: x.blind, whisper: x.whisper.length }));
        }, setup.actorId);
        expect(messages).toEqual([{ blind: true, whisper: expect.any(Number) }]);
        expect(messages[0].whisper).toBeGreaterThan(0);
    });

    /**
     * Damage rolled from a weapon card must inherit that card's visibility, whatever the clicking
     * user's chat bar says. The roller posts the attack, then the GM clicks the real damage button.
     */
    for (const [attackMode, gmChatBar, expectBlind, expectWhisper] of [
        ['blind', 'public', true, true],
        ['gm', 'public', false, true],
        ['public', 'blind', false, false]
    ]) {
        test(`damage rolled from a ${attackMode} attack card inherits ${attackMode} (GM chat bar: ${gmChatBar})`, async () => {
            // The damage button only renders on a hit, so re-roll the real attack until one has it.
            let attack = null;
            for (let attempt = 0; attempt < 25 && !attack; attempt++) {
                const messages = await rollInMode(ROLL_TYPES[1], attackMode);
                await gm.waitForFunction((id) => game.messages.has(id), messages[0].id, { timeout: 15_000 });
                const hasDamage = await gm.evaluate(
                    (id) => game.messages.get(id).content.includes('damage-roll'),
                    messages[0].id
                );
                if (hasDamage) attack = messages[0];
            }
            expect(attack, 'an attack roll with a damage button within 25 tries').not.toBeNull();

            await gm.evaluate((mode) => game.settings.set('core', 'messageMode', mode), gmChatBar);
            const beforeIds = await gm.evaluate(() => game.messages.map((x) => x.id));
            const clicked = await gm.evaluate(async (id) => {
                const card = document.querySelector(`#chat .chat-message[data-message-id="${id}"]`);
                const btn = card?.querySelector('.damage-roll');
                btn?.click();
                return Boolean(btn);
            }, attack.id);
            expect(clicked, 'the GM sees the real damage button on the card').toBe(true);
            await gm.waitForFunction((before) => game.messages.size > before.length, beforeIds, { timeout: 15_000 });

            const created = await gmNewMessages(beforeIds);
            expect(created.length).toBeGreaterThan(0);
            for (const m of created) {
                expect(m.blind, `damage message ${m.id} blind`).toBe(expectBlind);
                expect(m.whisper > 0, `damage message ${m.id} whispered`).toBe(expectWhisper);
            }
            await gm.evaluate(() => game.settings.set('core', 'messageMode', 'public'));
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Phase 2: the real controls (dialogs, prompt, header toggle, cards)  */
    /* ------------------------------------------------------------------ */

    const NEW_MESSAGES_FN = () => {
        window.__visBefore = new Set(game.messages.map((x) => x.id));
    };
    const markMessages = (page) => page.evaluate(NEW_MESSAGES_FN);
    const newMessages = (page) =>
        page.evaluate(() =>
            game.messages
                .filter((x) => !window.__visBefore.has(x.id))
                .map((x) => ({ id: x.id, blind: x.blind, whisper: x.whisper.length }))
        );
    const resetClientSettings = () =>
        roller.page.evaluate(async () => {
            await game.settings.set('core', 'messageMode', 'public');
            await game.settings.set('sla-industries', 'blindRollToggle', false);
            await game.settings.set('sla-industries', 'askRollVisibility', true);
            for (const app of foundry.applications.instances.values()) {
                if (app.options?.classes?.includes('sla-dialog-window')) await app.close();
            }
        });
    const openRollerSheet = async () => {
        await roller.page.evaluate((id) => game.actors.get(id).sheet.render(true), setup.actorId);
        const sheet = roller.page.locator('.application', {
            has: roller.page.locator('a.rollable[data-roll-type="stat"][data-key="know"]')
        });
        await expect(sheet.first()).toBeVisible({ timeout: 15_000 });
        return sheet.first();
    };
    const statRoll = (sheet) => sheet.locator('a.rollable[data-roll-type="stat"][data-key="know"]').first();

    test.describe('Phase 2 controls', () => {
        test.afterEach(async () => {
            await resetClientSettings();
        });

        test('weapon attack dialog has a Roll Visibility select that posts the chosen mode', async () => {
            await roller.page.evaluate(
                async ({ actorId, weaponId }) => {
                    const actor = game.actors.get(actorId);
                    await actor.sheet._renderAttackDialog(actor.items.get(weaponId), true);
                },
                { actorId: setup.actorId, weaponId: setup.weaponId }
            );
            const dialog = roller.page.locator('.sla-dialog-window', {
                has: roller.page.locator('select[name="messageMode"]')
            });
            const select = dialog.locator('select[name="messageMode"]');
            await expect(select).toBeVisible();
            // Four choices; "Public as Character" is hidden. Defaults to the chat bar's mode.
            await expect(select.locator('option')).toHaveCount(4);
            await expect(select.locator('option[value="ic"]')).toHaveCount(0);
            await expect(select).toHaveValue('public');

            await markMessages(roller.page);
            await select.selectOption('blind');
            await dialog.locator('[data-action="confirmDialog"]').click();
            await roller.page.waitForFunction(
                () => game.messages.size > 0 && [...game.messages].some((m) => !window.__visBefore.has(m.id))
            );
            const created = await newMessages(roller.page);
            expect(created.length).toBeGreaterThan(0);
            for (const m of created) expect(m.blind).toBe(true);
        });

        test('Ebb cast dialog has a Roll Visibility select that posts the chosen mode', async () => {
            await roller.page.evaluate(
                async ({ actorId, ebbId }) => {
                    const actor = game.actors.get(actorId);
                    await actor.sheet._executeEbbRoll(actor.items.get(ebbId));
                },
                { actorId: setup.actorId, ebbId: setup.ebbId }
            );
            const dialog = roller.page.locator('.sla-dialog-window', {
                has: roller.page.locator('select[name="messageMode"]')
            });
            const select = dialog.locator('select[name="messageMode"]');
            await expect(select).toBeVisible();
            await markMessages(roller.page);
            await select.selectOption('gm');
            await dialog.locator('[data-action="confirmDialog"]').click();
            await roller.page.waitForFunction(() => [...game.messages].some((m) => !window.__visBefore.has(m.id)));
            const created = await newMessages(roller.page);
            for (const m of created) {
                expect(m.blind).toBe(false);
                expect(m.whisper).toBeGreaterThan(0);
            }
        });

        test('explosive throw dialog has a Roll Visibility select', async () => {
            const explosiveId = await gm.evaluate(async (actorId) => {
                const [item] = await game.actors
                    .get(actorId)
                    .createEmbeddedDocuments('Item', [{ name: 'E2E Vis Grenade', type: 'explosive', system: {} }]);
                return item.id;
            }, setup.actorId);
            await roller.page.waitForFunction(
                ({ a, i }) => game.actors.get(a).items.has(i),
                { a: setup.actorId, i: explosiveId },
                { timeout: 15_000 }
            );
            await roller.page.evaluate(
                async ({ actorId, id }) => {
                    const actor = game.actors.get(actorId);
                    await actor.sheet._renderExplosiveDialog(actor.items.get(id));
                },
                { actorId: setup.actorId, id: explosiveId }
            );
            const select = roller.page.locator('.sla-dialog-window select[name="messageMode"]');
            await expect(select).toBeVisible();
            await expect(select.locator('option')).toHaveCount(4);
        });

        /** The stat/skill roll dialog (situational modifier + roll visibility), as opened by a real click. */
        const rollDialog = (page) =>
            page.locator('.sla-dialog-window', { has: page.locator('input[name="situationalModifier"]') }).last();
        const confirmRollDialog = (dialog) => dialog.locator('[data-action="confirmDialog"]').click();
        const waitForNewMessage = (page) =>
            page.waitForFunction(() => [...game.messages].some((m) => !window.__visBefore.has(m.id)));

        test('a plain stat click opens one dialog with a Roll Visibility select and posts the chosen mode', async () => {
            const sheet = await openRollerSheet();
            await markMessages(roller.page);
            await expect(statRoll(sheet)).toBeVisible();
            await statRoll(sheet).click();
            const dialog = rollDialog(roller.page);
            await expect(dialog.locator('input[name="situationalModifier"]')).toBeVisible();
            const select = dialog.locator('select[name="messageMode"]');
            await expect(select).toBeVisible();
            await expect(select.locator('option')).toHaveCount(4);
            await expect(select).toHaveValue('public');
            await select.selectOption('gm');
            await confirmRollDialog(dialog);
            await waitForNewMessage(roller.page);
            const created = await newMessages(roller.page);
            expect(created).toHaveLength(1);
            expect(created[0].blind).toBe(false);
            expect(created[0].whisper).toBeGreaterThan(0);
        });

        test('closing the stat roll dialog rolls nothing', async () => {
            const sheet = await openRollerSheet();
            await markMessages(roller.page);
            await statRoll(sheet).click();
            await expect(rollDialog(roller.page)).toBeVisible();
            // The Cancel button is hidden in these dialogs; Escape inside the dialog is how a user closes it.
            await rollDialog(roller.page).locator('input[name="situationalModifier"]').focus();
            await roller.page.keyboard.press('Escape');
            await expect(rollDialog(roller.page)).toHaveCount(0);
            await roller.page.waitForTimeout(1000);
            expect(await newMessages(roller.page)).toHaveLength(0);
        });

        test('Alt-click preselects Blind in the stat roll dialog and posts blind', async () => {
            const sheet = await openRollerSheet();
            await markMessages(roller.page);
            await statRoll(sheet).click({ modifiers: ['Alt'] });
            const dialog = rollDialog(roller.page);
            await expect(dialog.locator('select[name="messageMode"]')).toHaveValue('blind');
            await confirmRollDialog(dialog);
            await waitForNewMessage(roller.page);
            const created = await newMessages(roller.page);
            expect(created).toHaveLength(1);
            expect(created[0].blind).toBe(true);
        });

        test('turning the ask setting off hides the select but the stat roll still works', async () => {
            await roller.page.evaluate(() => game.settings.set('sla-industries', 'askRollVisibility', false));
            const sheet = await openRollerSheet();
            await markMessages(roller.page);
            await statRoll(sheet).click();
            const dialog = rollDialog(roller.page);
            await expect(dialog.locator('input[name="situationalModifier"]')).toBeVisible();
            await expect(dialog.locator('select[name="messageMode"]')).toHaveCount(0);
            await confirmRollDialog(dialog);
            await waitForNewMessage(roller.page);
            const created = await newMessages(roller.page);
            expect(created).toHaveLength(1);
            expect(created[0].blind).toBe(false);
            expect(created[0].whisper).toBe(0);
        });

        test('the Blind GM Roll header toggle is visible, toggles, and preselects Blind in the stat roll dialog', async () => {
            const sheet = await openRollerSheet();
            const toggle = sheet.locator('.sla-blind-roll-toggle');
            await expect(toggle).toBeVisible();
            await expect(toggle).toHaveAttribute('aria-pressed', 'false');
            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-pressed', 'true');
            expect(await roller.page.evaluate(() => game.settings.get('sla-industries', 'blindRollToggle'))).toBe(true);

            await markMessages(roller.page);
            await statRoll(sheet).click();
            const dialog = rollDialog(roller.page);
            await expect(dialog.locator('select[name="messageMode"]')).toHaveValue('blind');
            await confirmRollDialog(dialog);
            await waitForNewMessage(roller.page);
            const created = await newMessages(roller.page);
            expect(created).toHaveLength(1);
            expect(created[0].blind).toBe(true);

            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-pressed', 'false');
        });

        test('with the toggle on, a hotbar skill roll dialog preselects Blind', async () => {
            const skillUuid = await gm.evaluate(async (actorId) => {
                const [item] = await game.actors
                    .get(actorId)
                    .createEmbeddedDocuments('Item', [
                        { name: 'E2E Vis Skill', type: 'skill', system: { rank: '2', stat: 'know' } }
                    ]);
                return item.uuid;
            }, setup.actorId);
            await roller.page.waitForFunction((uuid) => fromUuidSync(uuid, { strict: false }), skillUuid, {
                timeout: 15_000
            });
            await roller.page.evaluate(() => game.settings.set('sla-industries', 'blindRollToggle', true));
            await markMessages(roller.page);
            // No click event: this is the path a hotbar macro takes.
            await roller.page.evaluate((uuid) => game.sla.rollOwnedItem(uuid), skillUuid);
            const dialog = rollDialog(roller.page);
            await expect(dialog.locator('select[name="messageMode"]')).toHaveValue('blind');
            await confirmRollDialog(dialog);
            await waitForNewMessage(roller.page);
            const created = await newMessages(roller.page);
            expect(created).toHaveLength(1);
            expect(created[0].blind).toBe(true);
        });

        test('with the toggle on, roll dialogs preselect Blind and a bare roll posts blind', async () => {
            await roller.page.evaluate(() => game.settings.set('sla-industries', 'blindRollToggle', true));
            await roller.page.evaluate(
                async ({ actorId, weaponId }) => {
                    const actor = game.actors.get(actorId);
                    await actor.sheet._renderAttackDialog(actor.items.get(weaponId), true);
                },
                { actorId: setup.actorId, weaponId: setup.weaponId }
            );
            await expect(roller.page.locator('.sla-dialog-window select[name="messageMode"]')).toHaveValue('blind');

            // An executor called with no options (the loadout damage button, macros) follows the toggle.
            const created = await roller.page.evaluate(async (actorId) => {
                const before = new Set(game.messages.map((x) => x.id));
                const { executeStatRoll } = await import('/systems/sla-industries/module/sheets/actor/stat-rolls.mjs');
                await executeStatRoll({ actor: game.actors.get(actorId) }, 'know');
                return game.messages.filter((x) => !before.has(x.id)).map((x) => x.blind);
            }, setup.actorId);
            expect(created).toEqual([true]);
        });

        test('the GM sees a badge, the roller sees the blind placeholder, the observer sees neither', async () => {
            const [{ id }] = await rollInMode(ROLL_TYPES[0], 'blind');
            for (const page of [gm, roller.page, observer.page]) {
                await page.waitForFunction((m) => game.messages.has(m), id, { timeout: 15_000 });
            }
            await roller.page.waitForTimeout(1000);
            const card = (page) => page.locator(`#chat .chat-message[data-message-id="${id}"]`);
            await expect(card(gm).locator('.sla-visibility-badge')).toHaveText('GM only — roller cannot see');
            await expect(card(roller.page).locator('.sla-blind-placeholder')).toHaveText('Blind roll — result hidden');
            await expect(card(roller.page).locator('.sla-visibility-badge')).toHaveCount(0);
            await expect(card(observer.page).locator('.sla-visibility-badge')).toHaveCount(0);
            await expect(card(observer.page).locator('.sla-blind-placeholder')).toHaveCount(0);

            const [{ id: gmId }] = await rollInMode(ROLL_TYPES[0], 'gm');
            await gm.waitForFunction((m) => game.messages.has(m), gmId, { timeout: 15_000 });
            await roller.page.waitForTimeout(1000);
            await expect(card(gm).locator('.sla-visibility-badge').last()).toBeVisible();
            await expect(gm.locator(`#chat .chat-message[data-message-id="${gmId}"] .sla-visibility-badge`)).toHaveText(
                'GM and roller'
            );

            const [{ id: publicId }] = await rollInMode(ROLL_TYPES[0], 'public');
            await gm.waitForFunction((m) => game.messages.has(m), publicId, { timeout: 15_000 });
            await roller.page.waitForTimeout(1000);
            await expect(
                gm.locator(`#chat .chat-message[data-message-id="${publicId}"] .sla-visibility-badge`)
            ).toHaveCount(0);
        });

        test('a toxicant infection test follows the chat bar mode', async () => {
            const toxicantId = await gm.evaluate(async (actorId) => {
                const [item] = await game.actors
                    .get(actorId)
                    .createEmbeddedDocuments('Item', [
                        { name: 'E2E Vis Toxicant', type: 'toxicant', system: { infectionRating: 10 } }
                    ]);
                return item.id;
            }, setup.actorId);
            await roller.page.waitForFunction(
                ({ a, i }) => game.actors.get(a).items.has(i),
                { a: setup.actorId, i: toxicantId },
                { timeout: 15_000 }
            );
            await markMessages(roller.page);
            await roller.page.evaluate(
                async ({ actorId, id }) => {
                    await game.settings.set('core', 'messageMode', 'gm');
                    await game.actors.get(actorId).items.get(id).rollInfectionTest();
                },
                { actorId: setup.actorId, id: toxicantId }
            );
            const created = await newMessages(roller.page);
            expect(created.length).toBeGreaterThan(0);
            await observer.page.waitForTimeout(1000);
            for (const m of created) {
                expect(m.whisper).toBeGreaterThan(0);
                expect(await cardText(observer.page, m.id)).toBe('');
            }
        });
    });

    /**
     * Dice So Nice is not installed here, so this fires the hook it would fire and checks that our
     * handler blinds the animation for exactly the users who may not see the roll. What DSN then does
     * with `context.blind` is DSN's own behaviour and needs a manual check with the module installed.
     */
    test.describe('Dice So Nice hook', () => {
        const fireHook = (page, messageId) =>
            page.evaluate((id) => {
                const context = { blind: false };
                Hooks.callAll('diceSoNiceRollStart', id, context);
                return context.blind;
            }, messageId);

        /** [chat mode, roller blinded, observer blinded, GM blinded] */
        const DSN_MATRIX = [
            ['public', false, false, false],
            ['gm', false, true, false],
            ['blind', true, true, false],
            ['self', false, true, true]
        ];

        for (const [mode, rollerBlind, observerBlind, gmBlind] of DSN_MATRIX) {
            test(`${mode}: roller=${rollerBlind} observer=${observerBlind} GM=${gmBlind}`, async () => {
                const [{ id }] = await rollInMode(ROLL_TYPES[0], mode);
                for (const page of [gm, roller.page, observer.page]) {
                    await page.waitForFunction((m) => game.messages.has(m), id, { timeout: 15_000 });
                }
                expect({
                    roller: await fireHook(roller.page, id),
                    observer: await fireHook(observer.page, id),
                    gm: await fireHook(gm, id)
                }).toEqual({ roller: rollerBlind, observer: observerBlind, gm: gmBlind });
            });
        }

        test('the client setting turns the hook off, and API rolls with no message are left alone', async () => {
            const [{ id }] = await rollInMode(ROLL_TYPES[0], 'blind');
            await observer.page.waitForFunction((m) => game.messages.has(m), id, { timeout: 15_000 });
            expect(await fireHook(observer.page, null)).toBe(false);
            await observer.page.evaluate(() => game.settings.set('sla-industries', 'hideDiceForHiddenRolls', false));
            try {
                expect(await fireHook(observer.page, id)).toBe(false);
            } finally {
                await observer.page.evaluate(() => game.settings.set('sla-industries', 'hideDiceForHiddenRolls', true));
            }
            expect(await fireHook(observer.page, id)).toBe(true);
        });
    });
});
