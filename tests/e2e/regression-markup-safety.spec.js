/**
 * Stored rich text and toasts must not run markup written by a player. Rich text (actor notes) is cleaned after
 * enrichment, and toast text escapes the names it is given. Both are checked on the real sheet and the real toast.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

test.describe.configure({ mode: 'serial' });

test.describe('Markup safety: rich text and toasts', () => {
    /** @type {import('@playwright/test').Page} */
    let gm;
    let context;

    test.beforeAll(async ({ browser, baseURL }) => {
        test.setTimeout(180_000);
        context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await context.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
    });

    test.afterAll(async () => {
        await context?.close().catch(() => {});
    });

    test('notes with event handlers and script elements are cleaned on the sheet', async () => {
        const actorId = await gm.evaluate(async () => {
            const actor = await Actor.create({
                name: 'E2E Markup Notes',
                type: 'character',
                system: {
                    notes: '<p>kept</p><img src="missing.png" data-keep="1" onmouseover="void 0"><script data-s="1"></script><a href="javascript:void(0)" data-l="1">link</a>'
                }
            });
            return actor.id;
        });
        const sheet = gm.locator(`.application[data-document-id="${actorId}"]`);
        await gm.evaluate(async (id) => game.actors.get(id).sheet.render({ force: true }), actorId);
        await expect(gm.locator('.application').filter({ hasText: 'E2E Markup Notes' }).first()).toBeVisible({
            timeout: 30_000
        });
        const notes = gm.locator('.application').filter({ hasText: 'E2E Markup Notes' }).first();
        await expect(notes.locator('img[data-keep]')).toHaveCount(1);
        await expect(notes.locator('img[onmouseover]')).toHaveCount(0);
        await expect(notes.locator('a[href^="javascript:"]')).toHaveCount(0);
        await expect(notes.locator('script')).toHaveCount(0);
        expect(sheet).toBeDefined();
        await gm.evaluate(async (id) => game.actors.get(id)?.delete(), actorId);
    });

    test('a toast built from a world name shows the markup as text', async () => {
        const probe = 'E2E toast <img data-toast-probe="1">';
        await gm.evaluate(async (name) => {
            const { notify } = await import('/systems/sla-industries/module/helpers/notify.mjs');
            notify.info('SLA.Notify.Scl.PayoutSkipped', { name, scl: '1' });
        }, probe);
        const toasts = gm.locator('#notifications');
        await expect(toasts).toContainText('<img data-toast-probe="1">', { timeout: 10_000 });
        await expect(toasts.locator('[data-toast-probe]')).toHaveCount(0);
    });
});
