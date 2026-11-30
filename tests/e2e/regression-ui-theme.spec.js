/**
 * E2E coverage for the per-user `uiTheme` setting (Original / New), against a real Foundry instance and a rendered
 * Operative sheet: switching the setting flips the body class and the sheet's computed accent colour at once, with no
 * re-render, and Original stays the default.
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

test.describe.configure({ timeout: 60_000 });

test.describe('UI theme setting — regression', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        await dismissFoundryNotifications(page);
    });

    test.afterEach(async ({ page }) => {
        await page.evaluate(() => game.settings.set('sla-industries', 'uiTheme', 'original'));
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    test('is a per-user choice setting that defaults to Original', async ({ page }) => {
        const info = await page.evaluate(() => {
            const setting = game.settings.settings.get('sla-industries.uiTheme');
            return {
                scope: setting.scope,
                config: setting.config,
                choices: Object.keys(setting.choices ?? {}),
                value: game.settings.get('sla-industries', 'uiTheme'),
                bodyHasTheme: document.body.classList.contains('sla-theme-new')
            };
        });
        expect(info.scope).toBe('client');
        expect(info.config).toBe(true);
        expect(info.choices).toEqual(['original', 'new']);
        expect(info.value).toBe('original');
        expect(info.bodyHasTheme).toBe(false);
    });

    test('switching to New restyles an open Operative sheet immediately, and back to Original restores it', async ({
        page
    }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet).toBeVisible();

        const accent = () => sheet.evaluate((el) => getComputedStyle(el).getPropertyValue('--sla-accent').trim());
        const original = await accent();
        expect(original.toLowerCase()).toBe('#d05e1a');

        await page.evaluate(() => game.settings.set('sla-industries', 'uiTheme', 'new'));
        await expect(page.locator('body')).toHaveClass(/sla-theme-new/);
        expect((await accent()).toLowerCase()).toBe('#dc3a41');
        await expect(sheet).toBeVisible();

        await page.evaluate(() => game.settings.set('sla-industries', 'uiTheme', 'original'));
        await expect(page.locator('body')).not.toHaveClass(/sla-theme-new/);
        expect((await accent()).toLowerCase()).toBe(original);
    });

    test('the Edit/Play switch and the active-tab tint follow the theme instead of staying orange', async ({
        page
    }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet.locator('.sla-header-stat-switch-thumb')).toBeAttached();

        const readSwitch = () =>
            page.evaluate(() => {
                const style = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
                return {
                    thumb: style('.sla-header-stat-switch-thumb', 'backgroundColor'),
                    border: style('.sla-header-stat-switch-track', 'borderTopColor'),
                    track: style('.sla-header-stat-switch-track', 'backgroundColor'),
                    tint: getComputedStyle(document.body).getPropertyValue('--sla-accent-rgb').trim()
                };
            });

        const original = await readSwitch();
        expect(original.thumb).toBe('rgb(208, 94, 26)');
        expect(original.border).toBe('rgba(208, 94, 26, 0.55)');
        expect(original.track).toBe('rgb(58, 58, 72)');
        expect(original.tint).toBe('208, 94, 26');

        await page.evaluate(() => game.settings.set('sla-industries', 'uiTheme', 'new'));
        await expect(page.locator('body')).toHaveClass(/sla-theme-new/);
        const themed = await readSwitch();
        expect(themed.thumb).toBe('rgb(220, 58, 65)');
        expect(themed.border).toBe('rgba(220, 58, 65, 0.55)');
        expect(themed.track).not.toBe(original.track);
        expect(themed.tint).toBe('220, 58, 65');

        // The switch still works: a click flips Play to Edit
        await sheet.locator('.sla-header-stat-switch').click();
        await expect(sheet.locator('.sla-header-stat-switch')).toHaveAttribute('aria-checked', 'false');
    });

    test('Threat sheet tints stay orange in Original and turn ochre in New', async ({ page }) => {
        const actorId = await createTestActor(page, {}, 'npc');
        const sheet = await openActorSheet(page, actorId);
        // The Threat rebind is on the inner `.sla-sheet.threat-sheet`, not on the window element
        const tint = () =>
            sheet
                .locator('.sla-sheet.threat-sheet')
                .first()
                .evaluate((el) => getComputedStyle(el).getPropertyValue('--sla-accent-rgb').trim());
        expect(await tint()).toBe('208, 94, 26');
        await page.evaluate(() => game.settings.set('sla-industries', 'uiTheme', 'new'));
        await expect(page.locator('body')).toHaveClass(/sla-theme-new/);
        expect(await tint()).toBe('207, 138, 31');
    });

    test('the choice has localized Original and New labels', async ({ page }) => {
        const labels = await page.evaluate(() => {
            const setting = game.settings.settings.get('sla-industries.uiTheme');
            return Object.values(setting.choices).map((key) => game.i18n.localize(key));
        });
        expect(labels).toEqual(['Original', 'New']);
    });
});
