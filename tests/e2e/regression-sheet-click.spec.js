/**
 * E2E coverage for module/sheets/actor/sheet-actions.mjs::handleSheetClick --
 * the ~20-branch DOM click dispatcher for the actor sheet. Every branch
 * either delegates to an already-tested function (executeCombatLoadoutDamageRoll,
 * handleSheetRoll, useDrugItem, onReloadWeapon, onItemCreate -- each covered
 * in its own spec) or performs a trivial one-line document write itself; there
 * is no hidden calculation here worth extracting into sheet-actions-pure.mjs
 * beyond what's already there (buildSpeciesRemovalUpdates). These tests cover
 * a representative subset of the dispatcher's own direct-write branches,
 * calling it with a constructed event rather than rendering a full sheet.
 * The dialog-gated branches (species/package/item delete) are skipped --
 * they only mutate state inside a confirm-dialog callback that a real user
 * click would trigger, not on dispatch alone.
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

/**
 * Click an Inventory-tab equip toggle by item id in one synchronous in-page step.
 *
 * Deliberately does not go through a `sheet.locator(...)` chain rooted at `.last()`: that
 * re-resolves on every use, so if the sheet re-renders (or a still-closing sheet from the
 * previous test shifts which form is `.last()`) between the visibility assertion and the click,
 * the handle goes stale and `evaluate()` waits out the whole test timeout. The item id is unique
 * in the document, so query it directly and click as soon as it is present.
 * @param {import('@playwright/test').Page} page
 * @param {string} itemId
 */
const clickEquipToggle = async (page, itemId) => {
    await page.waitForFunction(
        (id) => {
            const el = document.querySelector(
                `form.application.sla-industries.actor tr.item[data-item-id="${id}"] .item-toggle`
            );
            if (!el) return false;
            el.click();
            return true;
        },
        itemId,
        { timeout: 15_000 }
    );
};

test.describe('GM: handleSheetClick dispatch (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('toggles a wound diagram slot', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                { name: `E2E Click Wound ${stamp}`, type: 'character', system: { wounds: { head: false } } }
            ]);

            const slot = document.createElement('div');
            slot.className = 'sla-wound-diagram__slot';
            slot.dataset.wound = 'head';
            const event = { target: slot, preventDefault: () => {} };

            const { handleSheetClick } = await import('/systems/sla-industries/module/sheets/actor/sheet-actions.mjs');
            await handleSheetClick({ actor, isEditable: true, render: () => {} }, event);

            const persisted = game.actors.get(actor.id).system.wounds.head;
            await actor.delete();
            return persisted;
        });

        expect(result).toBe(true);
    });

    test('toggles item equipped state via item-toggle', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Click Toggle ${stamp}`, type: 'character' }]);
            const [weapon] = await actor.createEmbeddedDocuments('Item', [
                { name: `E2E Toggle Weapon ${stamp}`, type: 'weapon', system: { equipped: false } }
            ]);

            const row = document.createElement('div');
            row.className = 'item';
            row.dataset.itemId = weapon.id;
            const toggle = document.createElement('button');
            toggle.className = 'item-toggle';
            row.appendChild(toggle);
            const event = { target: toggle, preventDefault: () => {} };

            const { handleSheetClick } = await import('/systems/sla-industries/module/sheets/actor/sheet-actions.mjs');
            await handleSheetClick({ actor, isEditable: true, render: () => {} }, event);

            const persisted = game.actors.get(actor.id).items.get(weapon.id).system.equipped;
            await actor.delete();
            return persisted;
        });

        expect(result).toBe(true);
    });

    test('issue #363: equipping gear via item-toggle applies its Active Effect stat bonus, unequipping removes it', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Gear Effect ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            const [gear] = await actor.createEmbeddedDocuments('Item', [
                { name: `E2E Effect Gear ${stamp}`, type: 'item', system: { equipped: false } }
            ]);
            await gear.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'E2E Gear Str Boost',
                    disabled: false,
                    changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 3 }]
                }
            ]);

            const row = document.createElement('div');
            row.className = 'item';
            row.dataset.itemId = gear.id;
            const toggle = document.createElement('button');
            toggle.className = 'item-toggle';
            row.appendChild(toggle);
            const event = { target: toggle, preventDefault: () => {} };

            const { handleSheetClick } = await import('/systems/sla-industries/module/sheets/actor/sheet-actions.mjs');
            const sheet = { actor, isEditable: true, render: () => {} };

            // Equip: the Active Effect should be copied onto the actor and the stat total bumped.
            await handleSheetClick(sheet, event);
            const equippedActor = game.actors.get(actor.id);
            const strTotalEquipped = equippedActor.system.stats.str.total;
            const equippedEffectCount = equippedActor.effects.filter((e) => e.origin === gear.uuid).length;

            // Unequip: the copied effect should be removed and the bonus should revert.
            await handleSheetClick(sheet, event);
            const unequippedActor = game.actors.get(actor.id);
            const strTotalUnequipped = unequippedActor.system.stats.str.total;
            const unequippedEffectCount = unequippedActor.effects.filter((e) => e.origin === gear.uuid).length;

            await actor.delete();
            return { strTotalEquipped, equippedEffectCount, strTotalUnequipped, unequippedEffectCount };
        });

        expect(result.equippedEffectCount).toBe(1);
        expect(result.strTotalEquipped).toBe(6);
        expect(result.unequippedEffectCount).toBe(0);
        expect(result.strTotalUnequipped).toBe(3);
    });

    test('issue #369: the real Inventory tab renders an equip toggle for Item/Gear rows, and clicking it applies the effect', async ({
        page
    }) => {
        const actorId = await createTestActor(page, { stats: { str: { value: 3, bonus: 0 } } }, 'character');
        const gearId = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const [gear] = await actor.createEmbeddedDocuments('Item', [
                { name: `E2E Gear Toggle ${Date.now()}`, type: 'item', system: { equipped: false } }
            ]);
            await gear.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'E2E Gear Str Boost',
                    disabled: false,
                    changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 3 }]
                }
            ]);
            return gear.id;
        }, actorId);

        const sheet = await openActorSheet(page, actorId);
        await dismissFoundryNotifications(page);
        await clickActorSheetTab(sheet, 'inventory');

        const row = sheet.locator(`tr.item[data-item-id="${gearId}"]`);
        const toggle = row.locator('.item-toggle');
        // The bug: this template gate previously excluded type "item" (Gear) entirely, so the
        // equip control never rendered and setEquipped()/syncEffects() was
        // unreachable from the real UI, even though the click handler itself worked.
        await expect(toggle).toBeVisible();

        await clickEquipToggle(page, gearId);
        await page.waitForFunction(
            ({ id, uuid }) => game.actors.get(id).effects.some((e) => e.origin === uuid),
            { id: actorId, uuid: `Actor.${actorId}.Item.${gearId}` },
            { timeout: 10_000 }
        );
        const strTotalEquipped = await page.evaluate((id) => game.actors.get(id).system.stats.str.total, actorId);
        expect(strTotalEquipped).toBe(6);

        await clickEquipToggle(page, gearId);
        await page.waitForFunction(
            ({ id, uuid }) => !game.actors.get(id).effects.some((e) => e.origin === uuid),
            { id: actorId, uuid: `Actor.${actorId}.Item.${gearId}` },
            { timeout: 10_000 }
        );
        const strTotalUnequipped = await page.evaluate((id) => game.actors.get(id).system.stats.str.total, actorId);
        expect(strTotalUnequipped).toBe(3);

        await closeApplicationWindows(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id)?.delete();
        }, actorId);
    });

    for (const type of ['weapon', 'armor']) {
        test(`the real Inventory tab equip toggle applies and removes a ${type}'s Active Effect`, async ({ page }) => {
            const actorId = await createTestActor(page, { stats: { str: { value: 3, bonus: 0 } } }, 'character');
            const itemId = await page.evaluate(
                async ({ id, type }) => {
                    const actor = game.actors.get(id);
                    const [item] = await actor.createEmbeddedDocuments('Item', [
                        { name: `E2E ${type} Toggle ${Date.now()}`, type, system: { equipped: false } }
                    ]);
                    await item.createEmbeddedDocuments('ActiveEffect', [
                        {
                            name: 'E2E Str Boost',
                            disabled: false,
                            changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 2 }]
                        }
                    ]);
                    return item.id;
                },
                { id: actorId, type }
            );

            const sheet = await openActorSheet(page, actorId);
            await dismissFoundryNotifications(page);
            await clickActorSheetTab(sheet, 'inventory');

            await expect(sheet.locator(`tr.item[data-item-id="${itemId}"] .item-toggle`)).toBeVisible();

            const uuid = `Actor.${actorId}.Item.${itemId}`;
            await clickEquipToggle(page, itemId);
            await page.waitForFunction(
                ({ id, uuid }) => game.actors.get(id).effects.some((e) => e.origin === uuid),
                { id: actorId, uuid },
                { timeout: 10_000 }
            );
            expect(await page.evaluate((id) => game.actors.get(id).system.stats.str.total, actorId)).toBe(5);

            await clickEquipToggle(page, itemId);
            await page.waitForFunction(
                ({ id, uuid }) => !game.actors.get(id).effects.some((e) => e.origin === uuid),
                { id: actorId, uuid },
                { timeout: 10_000 }
            );
            expect(await page.evaluate((id) => game.actors.get(id).system.stats.str.total, actorId)).toBe(3);

            await closeApplicationWindows(page);
            await page.evaluate(async (id) => {
                await game.actors.get(id)?.delete();
            }, actorId);
        });
    }

    test('deleting an equipped weapon/armor/gear removes its copied effect; deleting a drug keeps it', async ({
        page
    }) => {
        test.setTimeout(90_000);
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Delete Effects ${stamp}`, type: 'character' }]);
            const out = {};
            for (const type of ['weapon', 'armor', 'item', 'drug']) {
                const [item] = await actor.createEmbeddedDocuments('Item', [{ name: `E2E ${type} ${stamp}`, type }]);
                await item.createEmbeddedDocuments('ActiveEffect', [
                    {
                        name: `E2E ${type} effect`,
                        disabled: false,
                        changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 1 }]
                    }
                ]);
                await item.syncEffects(actor, type === 'drug' ? 'activate' : 'equip');
                const uuid = item.uuid;
                const before = game.actors.get(actor.id).effects.filter((e) => e.origin === uuid).length;
                await item.delete();
                // The cleanup runs in an un-awaited actor hook, so poll instead of sleeping a fixed time.
                // A drug must keep its copy, so there is nothing to wait for: give a removal a fair window
                // to (wrongly) happen before reading.
                const deadline = Date.now() + (type === 'drug' ? 1500 : 10000);
                while (Date.now() < deadline) {
                    const left = game.actors.get(actor.id).effects.filter((e) => e.origin === uuid).length;
                    if (type !== 'drug' && left === 0) break;
                    await new Promise((r) => setTimeout(r, 100));
                }
                const after = game.actors.get(actor.id).effects.filter((e) => e.origin === uuid).length;
                out[type] = { before, after };
            }
            await actor.delete();
            return out;
        });

        for (const type of ['weapon', 'armor', 'item']) {
            expect(result[type]).toEqual({ before: 1, after: 0 });
        }
        // Drugs are consumed right after their effect is applied, so the effect must outlive the item.
        expect(result.drug).toEqual({ before: 1, after: 1 });
    });

    test('stage 3: an item created already equipped gets its effect, with no setter involved', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Created Equipped ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            // A macro / import shape: embedded effect + equipped:true in the create data, no setEquipped.
            const [weapon] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Pre-equipped ${stamp}`,
                    type: 'weapon',
                    system: { equipped: true },
                    effects: [
                        {
                            name: 'E2E Pre-equipped Boost',
                            disabled: false,
                            changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 2 }]
                        }
                    ]
                }
            ]);
            const uuid = weapon.uuid;
            // Do NOT await effectsSettled: a macro wouldn't. Poll for the effect instead.
            const deadline = Date.now() + 8000;
            while (Date.now() < deadline && !game.actors.get(actor.id).effects.some((e) => e.origin === uuid)) {
                await new Promise((r) => setTimeout(r, 100));
            }
            const copies = game.actors.get(actor.id).effects.filter((e) => e.origin === uuid).length;
            const strTotal = game.actors.get(actor.id).system.stats.str.total;
            await actor.delete();
            return { copies, strTotal };
        });
        expect(result).toEqual({ copies: 1, strTotal: 5 });
    });

    test('stage 3: a plain item.update of system.equipped / system.active syncs effects', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Plain Update ${stamp}`, type: 'character' }]);
            const waitFor = async (predicate) => {
                const deadline = Date.now() + 8000;
                while (Date.now() < deadline && !predicate()) await new Promise((r) => setTimeout(r, 100));
                return predicate();
            };
            const out = {};
            const cases = [
                ['armor', 'equipped'],
                ['drug', 'active']
            ];
            for (const [type, field] of cases) {
                const [item] = await actor.createEmbeddedDocuments('Item', [
                    {
                        name: `E2E ${type} ${stamp}`,
                        type,
                        effects: [
                            {
                                name: `E2E ${type} effect`,
                                disabled: false,
                                changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 1 }]
                            }
                        ]
                    }
                ]);
                const uuid = item.uuid;
                const copies = () => game.actors.get(actor.id).effects.filter((e) => e.origin === uuid).length;
                await item.update({ [`system.${field}`]: true });
                const appeared = await waitFor(() => copies() === 1);
                await item.update({ [`system.${field}`]: false });
                const vanished = await waitFor(() => copies() === 0);
                out[type] = { appeared, vanished };
            }
            await actor.delete();
            return out;
        });
        expect(result.armor).toEqual({ appeared: true, vanished: true });
        expect(result.drug).toEqual({ appeared: true, vanished: true });
    });

    test('stage 3: rapid equip toggling never leaves duplicate or missing copies', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Rapid Toggle ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            const [item] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Rapid ${stamp}`,
                    type: 'item',
                    effects: [
                        {
                            name: 'E2E Rapid Boost',
                            disabled: false,
                            changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 2 }]
                        }
                    ]
                }
            ]);
            // Five flips, awaiting only the write (as a fast double-click would), never the sync.
            for (const value of [true, false, true, false, true]) await item.update({ 'system.equipped': value });
            await item.effectsSettled();
            const copies = game.actors.get(actor.id).effects.filter((e) => e.origin === item.uuid).length;
            const strTotal = game.actors.get(actor.id).system.stats.str.total;
            await actor.delete();
            return { copies, strTotal };
        });
        expect(result).toEqual({ copies: 1, strTotal: 5 });
    });

    test('duration: a drug\'s "2 hours" becomes a real timed effect that starts now, expires, and stops counting', async ({
        page
    }) => {
        test.setTimeout(90_000);
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                { name: `E2E Duration ${stamp}`, type: 'character', system: { stats: { str: { value: 3, bonus: 0 } } } }
            ]);
            const waitFor = async (predicate) => {
                const deadline = Date.now() + 8000;
                while (Date.now() < deadline && !predicate()) await new Promise((r) => setTimeout(r, 100));
                return predicate();
            };
            const read = () => {
                const a = game.actors.get(actor.id);
                const e = a.effects.contents[0];
                return e
                    ? {
                          isTemporary: e.isTemporary,
                          value: e.duration.value,
                          units: e.duration.units,
                          startTime: e.start?.time,
                          expired: e.duration.expired,
                          active: e.active,
                          strTotal: a.system.stats.str.total
                      }
                    : { none: true, strTotal: a.system.stats.str.total };
            };
            const [created] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Timed Stim ${stamp}`,
                    type: 'drug',
                    system: { duration: '2 hours', quantity: 1 },
                    effects: [
                        {
                            name: 'E2E Timed Boost',
                            disabled: false,
                            changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 2 }]
                        }
                    ]
                }
            ]);
            const drug = actor.items.get(created.id);
            const out = {};
            const advanced = { total: 0 };
            try {
                // Fast-forward first so "start = now" is distinguishable from the old start of time 0.
                await game.time.advance(5000);
                advanced.total += 5000;
                out.worldTime = game.time.worldTime;
                await drug.toggleActive();
                out.afterUse = read();

                await game.time.advance(7300);
                advanced.total += 7300;
                await waitFor(() => game.actors.get(actor.id).effects.contents[0]?.duration.expired === true);
                await waitFor(() => game.actors.get(actor.id).system.stats.str.total === 3);
                out.afterExpiry = read();

                // Using it again replaces the expired copy with a fresh, live one.
                await drug.toggleActive();
                await drug.toggleActive();
                await waitFor(() => game.actors.get(actor.id).effects.contents.length === 1);
                out.afterReuse = read();
                out.copies = game.actors.get(actor.id).effects.contents.length;
            } finally {
                await game.time.advance(-advanced.total);
                await actor.delete();
            }
            return out;
        });

        expect(result.afterUse).toMatchObject({
            isTemporary: true,
            value: 7200,
            units: 'seconds',
            expired: false,
            active: true,
            strTotal: 5
        });
        expect(result.afterUse.startTime).toBe(result.worldTime);
        expect(result.afterExpiry).toMatchObject({ expired: true, active: false, strTotal: 3 });
        expect(result.afterReuse).toMatchObject({ isTemporary: true, expired: false, active: true, strTotal: 5 });
        expect(result.copies).toBe(1);
    });

    test('duration: an effect keeps its own Duration-tab setting when the item has none, and a dice duration stays permanent', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Own Duration ${stamp}`, type: 'character' }]);
            const effect = (name, duration) => ({
                name,
                disabled: false,
                ...(duration ? { duration } : {}),
                changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 1 }]
            });
            const [gear] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Own ${stamp}`,
                    type: 'item',
                    effects: [effect('Own 90s', { value: 90, units: 'seconds' })]
                }
            ]);
            const [dice] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Dice ${stamp}`,
                    type: 'drug',
                    system: { duration: '1d6 hours' },
                    effects: [effect('Dice duration')]
                }
            ]);
            await actor.items.get(gear.id).setEquipped(true);
            await actor.items.get(dice.id).toggleActive();
            const byOrigin = (item) =>
                game.actors.get(actor.id).effects.find((e) => e.origin === actor.items.get(item.id).uuid);
            const own = byOrigin(gear);
            const unresolved = byOrigin(dice);
            const out = {
                own: {
                    isTemporary: own.isTemporary,
                    value: own.toObject().duration.value,
                    units: own.toObject().duration.units
                },
                dice: { isTemporary: unresolved.isTemporary, value: unresolved.toObject().duration.value }
            };
            await actor.delete();
            return out;
        });
        expect(result.own).toEqual({ isTemporary: true, value: 90, units: 'seconds' });
        expect(result.dice).toEqual({ isTemporary: false, value: null });
    });

    test('creates, toggles-disabled, and deletes an Active Effect', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Click Effects ${stamp}`, type: 'character' }]);
            const sheet = { actor, isEditable: true, render: () => {} };

            const { handleSheetClick } = await import('/systems/sla-industries/module/sheets/actor/sheet-actions.mjs');

            const createBtn = document.createElement('button');
            createBtn.className = 'sla-effect-create';
            await handleSheetClick(sheet, { target: createBtn, preventDefault: () => {} });

            const created = game.actors.get(actor.id).effects.contents[0];
            const createdId = created?.id;
            const disabledAfterCreate = created?.disabled;

            const toggleBtn = document.createElement('button');
            toggleBtn.className = 'sla-effect-toggle';
            toggleBtn.dataset.effectId = createdId;
            await handleSheetClick(sheet, { target: toggleBtn, preventDefault: () => {} });
            const disabledAfterToggle = game.actors.get(actor.id).effects.get(createdId)?.disabled;

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'sla-effect-delete';
            deleteBtn.dataset.effectId = createdId;
            await handleSheetClick(sheet, { target: deleteBtn, preventDefault: () => {} });
            // Deleting asks first: the effect survives until the dialog is confirmed
            const existsBeforeConfirm = Boolean(game.actors.get(actor.id).effects.get(createdId));
            const dialog = [...document.querySelectorAll('.sla-dialog-window')].pop();
            dialog?.querySelector('[data-action="confirmDialog"]')?.click();
            const deadline = Date.now() + 5000;
            while (game.actors.get(actor.id).effects.get(createdId) && Date.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 100));
            }
            const existsAfterDelete = Boolean(game.actors.get(actor.id).effects.get(createdId));

            await actor.delete();
            return {
                createdId: Boolean(createdId),
                disabledAfterCreate,
                disabledAfterToggle,
                existsBeforeConfirm,
                existsAfterDelete
            };
        });

        expect(result.createdId).toBe(true);
        expect(result.disabledAfterCreate).toBe(false);
        expect(result.disabledAfterToggle).toBe(true);
        expect(result.existsBeforeConfirm).toBe(true);
        expect(result.existsAfterDelete).toBe(false);
    });

    test('dispatches drug use through item-use-drug', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Click Drug ${stamp}`, type: 'character' }]);
            const [drug] = await actor.createEmbeddedDocuments('Item', [
                { name: `E2E Click Stim ${stamp}`, type: 'drug', system: { quantity: 2 } }
            ]);

            const row = document.createElement('div');
            row.className = 'item';
            row.dataset.itemId = drug.id;
            const useBtn = document.createElement('button');
            useBtn.className = 'item-use-drug';
            row.appendChild(useBtn);

            const { handleSheetClick } = await import('/systems/sla-industries/module/sheets/actor/sheet-actions.mjs');
            await handleSheetClick(
                { actor, isEditable: true, render: () => {} },
                {
                    target: useBtn,
                    preventDefault: () => {}
                }
            );

            const persistedQuantity = game.actors.get(actor.id).items.get(drug.id).system.quantity;
            await actor.delete();
            return persistedQuantity;
        });

        expect(result).toBe(1);
    });
});
