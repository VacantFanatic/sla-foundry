/**
 * E2E coverage for module/migration.mjs::migrateWorld when one document throws.
 *
 * migrateWorld runs the real loops, the real per-document step and the real notice. The world's items and actors
 * are swapped for a small list of stand-in documents for the length of the run, so the shared test world is not
 * touched and the failing document is exact. The backup download is switched off for the run, as the GM would.
 * Everything is restored in `finally`.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe('GM: world data update when one document fails', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('the rest of the update still runs, the GM is told which document failed, and the schema version stays behind', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const { migrateWorld } = await import('/systems/sla-industries/module/migration.mjs');

            const itemsDesc = Object.getOwnPropertyDescriptor(game, 'items');
            const actorsDesc = Object.getOwnPropertyDescriptor(game, 'actors');
            const backupBefore = game.settings.get('sla-industries', 'enableMigrationWorldBackup');
            const versionBefore = game.settings.get('sla-industries', 'schemaVersion');
            const originalWarn = ui.notifications.warn;

            const calls = [];
            const notices = [];
            // Both have no description, so the 2.0.0 step updates each one. The first one throws.
            const broken = {
                name: 'Broken <i>Item</i>',
                type: 'item',
                system: {},
                update: async () => {
                    calls.push('Broken <i>Item</i>');
                    throw new Error('forced failure for the e2e check');
                }
            };
            const fine = {
                name: 'Fine Item',
                type: 'item',
                system: {},
                update: async () => {
                    calls.push('Fine Item');
                }
            };
            const items = Object.assign([broken, fine], { contents: [broken, fine] });
            const actors = Object.assign([], { contents: [] });

            let resolved = false;
            let thrown = null;
            try {
                await game.settings.set('sla-industries', 'enableMigrationWorldBackup', false);
                Object.defineProperty(game, 'items', { value: items, configurable: true, writable: true });
                Object.defineProperty(game, 'actors', { value: actors, configurable: true, writable: true });
                ui.notifications.warn = (text, options) => {
                    notices.push(String(text));
                    return originalWarn.call(ui.notifications, text, options);
                };

                await migrateWorld();
                resolved = true;
            } catch (err) {
                thrown = String(err?.message ?? err);
            } finally {
                ui.notifications.warn = originalWarn;
                if (itemsDesc) Object.defineProperty(game, 'items', itemsDesc);
                else delete game.items;
                if (actorsDesc) Object.defineProperty(game, 'actors', actorsDesc);
                else delete game.actors;
                await game.settings.set('sla-industries', 'enableMigrationWorldBackup', backupBefore);
            }

            return {
                resolved,
                thrown,
                calls,
                notices,
                versionBefore,
                versionAfter: game.settings.get('sla-industries', 'schemaVersion')
            };
        });

        expect(result.thrown, 'migrateWorld should resolve, not throw').toBeNull();
        expect(result.resolved).toBe(true);
        expect(result.calls, 'the document after the failure still migrated').toEqual([
            'Broken <i>Item</i>',
            'Fine Item'
        ]);
        const partial = result.notices.find((text) => text.includes('could not finish'));
        expect(partial, 'a notice names the failed document').toBeTruthy();
        expect(partial).toContain('Broken &lt;i&gt;Item&lt;/i&gt;');
        expect(partial).not.toContain('<i>');
        expect(result.versionAfter, 'schema version stays behind so the next load retries').toBe(result.versionBefore);
    });
});
