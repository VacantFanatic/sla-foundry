/**
 * E2E coverage for SCL (#503): starts at 10, read-only display, GM override, BPN payout advances SCL,
 * the "Manage SCL manually" world setting, and no SCL on NPCs.
 */
const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    openActorSheet,
    deleteTestActors,
    closeApplicationWindows
} = require('./fixtures');

test.describe.configure({ timeout: 120_000 });

test.describe('SCL — regression', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM');
        await dismissFoundryNotifications(page);
    });

    test.afterEach(async ({ page }) => {
        await page.evaluate(() => game.settings.set('sla-industries', 'sclManual', false)).catch(() => {});
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    test('new character starts at SCL 10, shown read-only with a GM edit button', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet.locator('input[name="system.bio.scl"]')).toHaveCount(0);
        const value = sheet.locator('.scl-wrapper [data-scl-edit]');
        await expect(value).toHaveText('10');
        expect(await page.evaluate((id) => game.actors.get(id).system.bio.scl, actorId)).toBe('10');
    });

    test('GM override accepts valid SCL (including 1) and rejects invalid values', async ({ page }) => {
        const actorId = await createTestActor(page);
        const out = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const res = {};
            for (const v of ['9A.2', '1', '10B', 'abc']) {
                await actor.update({ 'system.bio.scl': v }).catch(() => {});
                res[v] = actor.system.bio.scl;
            }
            return res;
        }, actorId);
        expect(out['9A.2']).toBe('9A.2');
        expect(out['1']).toBe('1');
        expect(out['10B']).toBe('1');
        expect(out.abc).toBe('1');
    });

    test('completing a BPN advances payee SCL; manual mode leaves it alone', async ({ page }) => {
        const actorId = await createTestActor(page);
        const out = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const bpn = await Item.create({
                name: 'E2E SCL BPN',
                type: 'blueprintNews',
                system: { reward: 10, sclAward: 12 }
            });
            const res = {};
            try {
                await game.sla.ledger.completeBpn(bpn, [{ actor }]);
                res.advanced = actor.system.bio.scl;
                await game.settings.set('sla-industries', 'sclManual', true);
                await game.sla.ledger.completeBpn(bpn, [{ actor }]);
                res.manual = actor.system.bio.scl;
            } finally {
                await bpn.delete();
            }
            return res;
        }, actorId);
        expect(out.advanced).toBe('10A.2');
        expect(out.manual).toBe('10A.2');
    });

    test('an invalid stored SCL is flagged on the sheet and never overwritten by a BPN payout', async ({ page }) => {
        const actorId = await createTestActor(page);
        const out = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            // updateSource skips the update guard, standing in for legacy or imported bad data.
            actor.updateSource({ 'system.bio.scl': '18K.5' });
            const bpn = await Item.create({
                name: 'E2E SCL BPN invalid',
                type: 'blueprintNews',
                system: { reward: 10, sclAward: 12 }
            });
            try {
                await game.sla.ledger.completeBpn(bpn, [{ actor }]);
            } finally {
                await bpn.delete();
            }
            return actor.system.bio.scl;
        }, actorId);
        expect(out).toBe('18K.5');
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet.locator('.scl-wrapper [data-scl-invalid]')).toHaveCount(1);
    });

    test('NPC sheet has no SCL', async ({ page }) => {
        const actorId = await createTestActor(page, {}, 'npc');
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet.locator('.scl-wrapper')).toHaveCount(0);
    });
});
