/**
 * E2E coverage for issue #485: Owned / Carried / Equipped item states, the equipped-only Combat loadout,
 * the hand limit, and automatic dual wielding. The sheet tests render the real actor sheet and click the real
 * controls (a hand-built DOM element cannot prove the control exists); the rest use the real document API.
 */
const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    openActorSheet,
    clickActorSheetTab,
    closeApplicationWindows
} = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe('GM: carry states and hands (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('legacy equipped writes and carryState stay in step, and old data migrates', async ({ page }) => {
        const r = await page.evaluate(async () => {
            const [actor] = await Actor.createDocuments([{ name: `E2E Carry ${Date.now()}`, type: 'character' }]);
            const legacy = await actor.createEmbeddedDocuments('Item', [
                { name: 'Legacy Armor On', type: 'armor', system: { equipped: true } },
                { name: 'Legacy Armor Off', type: 'armor', system: { equipped: false } }
            ]);
            const legacyOn = legacy.find((i) => i.name === 'Legacy Armor On');
            const legacyOff = legacy.find((i) => i.name === 'Legacy Armor Off');
            const out = { on: legacyOn.system.carryState, off: legacyOff.system.carryState };
            await legacyOff.update({ 'system.equipped': true });
            out.afterEquip = [legacyOff.system.carryState, legacyOff.system.equipped];
            await legacyOff.update({ 'system.carryState': 'owned' });
            out.afterOwned = [legacyOff.system.carryState, legacyOff.system.equipped];
            await legacyOff.update({ 'system.equipped': false });
            out.ownedStaysOwned = legacyOff.system.carryState;
            await actor.delete();
            return out;
        });
        expect(r.on).toBe('equipped');
        expect(r.off).toBe('carried');
        expect(r.afterEquip).toEqual(['equipped', true]);
        expect(r.afterOwned).toEqual(['owned', false]);
        expect(r.ownedStaysOwned).toBe('owned');
    });

    test('Owned items add no encumbrance; Carried and Equipped do', async ({ page }) => {
        const r = await page.evaluate(async () => {
            const [actor] = await Actor.createDocuments([{ name: `E2E Enc ${Date.now()}`, type: 'character' }]);
            const [gear] = await actor.createEmbeddedDocuments('Item', [
                { name: 'Heavy Crate', type: 'item', system: { weight: 4, quantity: 1 } }
            ]);
            const out = { carried: actor.system.encumbrance.value };
            await gear.setCarryState('owned');
            out.owned = actor.system.encumbrance.value;
            await gear.setCarryState('equipped');
            out.equipped = actor.system.encumbrance.value;
            await actor.delete();
            return out;
        });
        expect(r.carried).toBe(4);
        expect(r.owned).toBe(0);
        expect(r.equipped).toBe(4);
    });

    test('a character cannot equip more weapons than hands; natural weapons are exempt', async ({ page }) => {
        const r = await page.evaluate(async () => {
            const [actor] = await Actor.createDocuments([{ name: `E2E Hands ${Date.now()}`, type: 'character' }]);
            const make = (name, system = {}) => ({ name, type: 'weapon', system: { skill: 'pistol', ...system } });
            const made = await actor.createEmbeddedDocuments('Item', [
                make('Pistol A'),
                make('Pistol B'),
                make('Pistol C'),
                make('Rifle', { hands: 2, skill: 'rifle' })
            ]);
            const byName = (n) => made.find((i) => i.name === n);
            const [a, b, c, rifle] = ['Pistol A', 'Pistol B', 'Pistol C', 'Rifle'].map(byName);
            const out = {};
            out.a = await a.setCarryState('equipped');
            out.b = await b.setCarryState('equipped');
            out.thirdBlocked = await c.setCarryState('equipped'); // two hands in use -> stays carried
            await a.setCarryState('carried');
            out.twoHandedWithPistol = await rifle.setCarryState('equipped'); // pistol B still in hand
            await b.setCarryState('carried');
            out.twoHandedAlone = await rifle.setCarryState('equipped');
            out.pistolWithRifle = await c.setCarryState('equipped');
            // Punch/Kick (natural) is equipped on the character and never counts.
            out.naturalEquipped = actor.items.filter((i) => i.type === 'weapon' && i.system.natural).length;
            const [claws] = await actor.createEmbeddedDocuments('Item', [
                make('Tail', { natural: true, carryState: 'equipped', equipped: true })
            ]);
            out.customNatural = claws.system.carryState;
            await actor.delete();
            return out;
        });
        expect(r.a).toBe('equipped');
        expect(r.b).toBe('equipped');
        expect(r.thirdBlocked).toBe('carried');
        expect(r.twoHandedWithPistol).toBe('carried');
        expect(r.twoHandedAlone).toBe('equipped');
        expect(r.pistolWithRifle).toBe('carried');
        expect(r.customNatural).toBe('equipped');
    });

    test('the hand limit can be switched off by the GM', async ({ page }) => {
        const r = await page.evaluate(async () => {
            await game.settings.set('sla-industries', 'enforceHandLimit', false);
            try {
                const [actor] = await Actor.createDocuments([{ name: `E2E NoLimit ${Date.now()}`, type: 'character' }]);
                const items = await actor.createEmbeddedDocuments(
                    'Item',
                    ['A', 'B', 'C'].map((n) => ({ name: n, type: 'weapon', system: { skill: 'pistol' } }))
                );
                const states = [];
                for (const i of items) states.push(await i.setCarryState('equipped'));
                await actor.delete();
                return states;
            } finally {
                await game.settings.set('sla-industries', 'enforceHandLimit', true);
            }
        });
        expect(r).toEqual(['equipped', 'equipped', 'equipped']);
    });

    test('dual wielding dialog data: -2 / -4, Ambidextrous 0 / -2, manual mode shows the plain table', async ({
        page
    }) => {
        const r = await page.evaluate(async () => {
            const { buildDualWieldDialogData } =
                await import('/systems/sla-industries/module/sheets/actor/weapon-rolls.mjs');
            const [actor] = await Actor.createDocuments([{ name: `E2E Dual ${Date.now()}`, type: 'character' }]);
            const pair = await actor.createEmbeddedDocuments(
                'Item',
                ['A', 'B'].map((n) => ({ name: n, type: 'weapon', system: { skill: 'pistol' } }))
            );
            const a = pair.find((i) => i.name === 'A');
            const b = pair.find((i) => i.name === 'B');
            await a.setCarryState('equipped');
            const single = buildDualWieldDialogData(actor, a, false);
            await b.setCarryState('equipped');
            const dual = buildDualWieldDialogData(actor, a, false);
            const melee = buildDualWieldDialogData(actor, a, true);
            await actor.createEmbeddedDocuments('Item', [{ name: 'Ambidextrous', type: 'trait' }]);
            const ambi = buildDualWieldDialogData(actor, a, false);
            await game.settings.set('sla-industries', 'enableAutomaticDualWielding', false);
            let manual;
            try {
                manual = buildDualWieldDialogData(actor, a, false);
            } finally {
                await game.settings.set('sla-industries', 'enableAutomaticDualWielding', true);
            }
            await actor.delete();
            return { single, dual, melee, ambi, manual };
        });
        expect(r.single.dualPreselect).toBe(false);
        expect(r.dual).toMatchObject({ dualSame: -2, dualDifferent: -4, dualPreselect: true, dualAmbidextrous: false });
        expect(r.melee.dualPreselect).toBe(false);
        expect(r.ambi).toMatchObject({ dualSame: 0, dualDifferent: -2, dualAmbidextrous: true });
        expect(r.manual).toMatchObject({
            dualSame: -2,
            dualDifferent: -4,
            dualPreselect: false,
            dualAmbidextrous: false
        });
    });
});

test.describe('GM: dual wielding attack rolls (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    /** Runs processWeaponRoll for a ranged weapon with the given dual choice; returns the chat note text posted. */
    const rollDual = (
        page,
        { dual, skill = 'pistol', fireMode = 'single', aim = 0, ambidextrous = false, auto = true }
    ) =>
        page.evaluate(
            async (args) => {
                const targetSetting = game.settings.get('sla-industries', 'enableTargetRequiredFeatures');
                const autoSetting = game.settings.get('sla-industries', 'enableAutomaticDualWielding');
                await game.settings.set('sla-industries', 'enableTargetRequiredFeatures', false);
                await game.settings.set('sla-industries', 'enableAutomaticDualWielding', args.auto);
                try {
                    const stamp = Date.now();
                    const [actor] = await Actor.createDocuments([
                        { name: `E2E Dual Roll ${stamp}`, type: 'character', system: { stats: { dex: { value: 5 } } } }
                    ]);
                    const items = [
                        {
                            name: 'Dual A',
                            type: 'weapon',
                            system: {
                                attackType: 'ranged',
                                skill: args.skill,
                                damage: '1d10',
                                ammo: 10,
                                maxAmmo: 10,
                                firingModes: {
                                    single: { label: 'Single', active: true, rounds: 1, recoil: 0 },
                                    suppressive: { label: 'Suppressive', active: true, rounds: 10, recoil: 0 }
                                }
                            }
                        }
                    ];
                    if (args.ambidextrous) items.push({ name: 'Ambidextrous', type: 'trait' });
                    const created = await actor.createEmbeddedDocuments('Item', items);
                    const weapon = created.find((i) => i.type === 'weapon');
                    await weapon.setCarryState('equipped');

                    const form = document.createElement('form');
                    form.innerHTML = `
                        <input name="modifier" value="0">
                        <input name="aim_sd" value="${args.aim}">
                        <input name="aim_auto" value="0">
                        <select id="fire-mode" name="fireMode">
                            <option value="${args.fireMode}" data-rounds="1" data-recoil="0" selected></option>
                        </select>
                        <select name="cover"><option value="0" selected></option></select>
                        <select name="dual"><option value="${args.dual}" selected></option></select>
                    `;

                    const { canProceedWithWeaponAttack, resolveRangedAttackContext } =
                        await import('/systems/sla-industries/module/sheets/actor/weapon-gates.mjs');
                    const {
                        resolveCombatSkillRank,
                        generateSheetTooltip,
                        resolveSheetDamageDisplay,
                        buildSlaRollFlags
                    } = await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
                    const { applyMeleeModifiers, applyRangedModifiers } =
                        await import('/systems/sla-industries/module/helpers/modifiers.mjs');
                    const sheet = { actor };
                    sheet._canProceedWithWeaponAttack = (item, opts) => canProceedWithWeaponAttack(sheet, item, opts);
                    sheet._resolveCombatSkillRank = (skillInput) => resolveCombatSkillRank(actor, skillInput);
                    sheet._resolveRangedAttackContext = (item, isMelee) =>
                        resolveRangedAttackContext(sheet, item, isMelee);
                    sheet._applyMeleeModifiers = (f, str, mods) => applyMeleeModifiers(f, str, mods);
                    sheet._applyRangedModifiers = (item, f, mods, notes, flags, options) =>
                        applyRangedModifiers(item, f, mods, notes, flags, options);
                    sheet._generateTooltip = (roll, mod, sdMod) => generateSheetTooltip(roll, mod, sdMod);
                    sheet._resolveDamageDisplay = (formula) => resolveSheetDamageDisplay(formula, actor);
                    sheet._buildSlaRollFlags = (params) => buildSlaRollFlags(params);

                    const before = game.messages.size;
                    const { processWeaponRoll } =
                        await import('/systems/sla-industries/module/sheets/actor/weapon-rolls.mjs');
                    await processWeaponRoll(sheet, weapon, form, false);
                    const posted = game.messages.size > before;
                    const html = posted ? game.messages.contents.at(-1).content : '';
                    const ammoAfter = actor.items.get(weapon.id).system.ammo;
                    await actor.delete();
                    return { posted, html, ammoAfter };
                } finally {
                    await game.settings.set('sla-industries', 'enableTargetRequiredFeatures', targetSetting);
                    await game.settings.set('sla-industries', 'enableAutomaticDualWielding', autoSetting);
                }
            },
            { dual, skill, fireMode, aim, ambidextrous, auto }
        );

    test('the penalty is applied to all dice: -2 same target, -4 different targets', async ({ page }) => {
        const same = await rollDual(page, { dual: 'same' });
        expect(same.posted).toBe(true);
        expect(same.html).toContain('Dual wielding -2 to all dice');
        const different = await rollDual(page, { dual: 'different' });
        expect(different.html).toContain('Dual wielding -4 to all dice');
        const none = await rollDual(page, { dual: 'none' });
        expect(none.html).not.toContain('Dual wielding');
    });

    test('Ambidextrous reduces it to 0 / -2, but not with automation off', async ({ page }) => {
        const same = await rollDual(page, { dual: 'same', ambidextrous: true });
        expect(same.html).toContain('Dual wielding 0 to all dice');
        const different = await rollDual(page, { dual: 'different', ambidextrous: true });
        expect(different.html).toContain('Dual wielding -2 to all dice');
        const manual = await rollDual(page, { dual: 'different', ambidextrous: true, auto: false });
        expect(manual.html).toContain('Dual wielding -4 to all dice');
    });

    test('refuses non-Pistol weapons, suppressive fire and aiming, spending no ammo', async ({ page }) => {
        for (const opts of [{ skill: 'rifle' }, { fireMode: 'suppressive' }, { aim: 1 }]) {
            const r = await rollDual(page, { dual: 'same', ...opts });
            expect(r.posted).toBe(false);
            expect(r.ammoAfter).toBe(10);
        }
    });

    test('with automation off nothing is refused and the GM applies the rules by hand', async ({ page }) => {
        const r = await rollDual(page, { dual: 'same', skill: 'rifle', auto: false });
        expect(r.posted).toBe(true);
        expect(r.html).toContain('Dual wielding -2 to all dice');
    });
});

test.describe('GM: carry state on the real actor sheet', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('Inventory controls change state; the Combat loadout lists equipped items only and has no equip toggle', async ({
        page
    }) => {
        const actorId = await createTestActor(page, {}, 'character');
        const itemId = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const [w] = await actor.createEmbeddedDocuments('Item', [
                { name: 'E2E Loadout Pistol', type: 'weapon', system: { skill: 'pistol' } }
            ]);
            return w.id;
        }, actorId);

        const sheet = await openActorSheet(page, actorId);
        await dismissFoundryNotifications(page);

        // Carried (the default): not in the Combat loadout.
        await clickActorSheetTab(sheet, 'combat');
        await expect(sheet.locator(`.sla-combat-loadout .item[data-item-id="${itemId}"]`)).toHaveCount(0);

        // Inventory: carried row shows its state control and the stash control.
        await clickActorSheetTab(sheet, 'inventory');
        const row = sheet.locator(`tr.item[data-item-id="${itemId}"]`);
        await expect(row.locator('.item-toggle .sla-carry-carried')).toBeVisible();
        await expect(row.locator('.item-stash')).toBeVisible();
        await row.locator('.item-toggle').click();
        await page.waitForFunction(
            (id) => game.actors.get(id).items.some((i) => i.system.carryState === 'equipped'),
            actorId
        );
        await expect(sheet.locator(`tr.item[data-item-id="${itemId}"]`)).toHaveAttribute(
            'data-carry-state',
            'equipped'
        );
        await expect(
            sheet.locator(`tr.item[data-item-id="${itemId}"] .item-toggle .sla-combat-equipped`)
        ).toBeVisible();

        // Equipped: now in the loadout, with no equip toggle there.
        await clickActorSheetTab(sheet, 'combat');
        const loadoutRow = sheet.locator(`.sla-combat-loadout .item[data-item-id="${itemId}"]`);
        await expect(loadoutRow).toBeVisible();
        await expect(sheet.locator('.sla-combat-loadout .item-toggle')).toHaveCount(0);

        // Stash it: Owned, so no weight and gone from the loadout.
        await clickActorSheetTab(sheet, 'inventory');
        await sheet.locator(`tr.item[data-item-id="${itemId}"] .item-stash`).click();
        await page.waitForFunction(
            (id) => game.actors.get(id).items.some((i) => i.system.carryState === 'owned'),
            actorId
        );
        await expect(sheet.locator(`tr.item[data-item-id="${itemId}"]`)).toHaveAttribute('data-carry-state', 'owned');
        await expect(sheet.locator(`tr.item[data-item-id="${itemId}"] .sla-inventory-owned-badge`)).toBeVisible();
        await clickActorSheetTab(sheet, 'combat');
        await expect(sheet.locator(`.sla-combat-loadout .item[data-item-id="${itemId}"]`)).toHaveCount(0);

        await closeApplicationWindows(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id)?.delete();
        }, actorId);
    });
});
