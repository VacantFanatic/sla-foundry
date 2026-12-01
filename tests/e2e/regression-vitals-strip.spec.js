/**
 * The Operative sheet shows HP, wounds and conditions in a compact strip above every tab, so a player does not have to
 * open the Combat tab to see how hurt they are. Rendered through the real sheet, not a hand-built element.
 */
const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    openActorSheet,
    clickActorSheetTab,
    deleteTestActors,
    closeApplicationWindows
} = require('./fixtures');

test.describe.configure({ timeout: 90_000 });

test.describe('Operative sheet — vitals strip', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
        await page.evaluate(() => {
            if (globalThis.game?.paused) globalThis.game.togglePause();
        });
        await dismissFoundryNotifications(page);
    });

    test.afterEach(async ({ page }) => {
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    test('shows HP as a progress bar, the wound count and active conditions, on every tab', async ({ page }) => {
        const actorId = await createTestActor(page);
        const { value, max } = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.update({ 'system.hp.value': 3, 'system.wounds.head': true, 'system.wounds.torso': true });
            await actor.toggleStatusEffect('bleeding', { active: true });
            return { value: actor.system.hp.value, max: actor.system.hp.max };
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        const strip = sheet.locator('.sla-vitals-strip');

        await expect(strip).toBeVisible();
        const bar = strip.getByRole('progressbar');
        await expect(bar).toHaveAttribute('aria-valuenow', String(value));
        await expect(bar).toHaveAttribute('aria-valuemax', String(max));
        await expect(strip.locator('.sla-vitals-strip__value')).toHaveText(`${value} / ${max}`);
        await expect(strip.locator('.sla-vitals-strip__wounds')).toContainText('2');
        await expect(strip.locator('.sla-vitals-strip__condition.is-bleeding')).toHaveCount(1);
        await expect(strip.locator('.sla-vitals-strip__condition.is-bleeding')).toContainText(/bleeding/i);

        // Visible on every tab, not only the one the sheet opens on
        for (const tab of ['combat', 'inventory', 'effects', 'traits', 'notes']) {
            await clickActorSheetTab(sheet, tab);
            await expect(strip, `strip on the ${tab} tab`).toBeVisible();
        }
    });

    test('says so when nothing is wrong, and follows an HP change without reopening the sheet', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        const strip = sheet.locator('.sla-vitals-strip');
        await expect(strip.locator('.sla-vitals-strip__clear')).toBeVisible();
        await expect(strip.locator('.sla-vitals-strip__condition')).toHaveCount(0);

        const max = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.update({ 'system.hp.value': 1 });
            return actor.system.hp.max;
        }, actorId);
        await expect(strip.locator('.sla-vitals-strip__value')).toHaveText(`1 / ${max}`);
        await expect(strip.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    });

    test('the Combat tab HP bar is a progressbar with the same value as the strip', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');
        const bar = sheet.locator('.sla-vitals-col .sla-hp-bar__track');
        await expect(bar).toHaveAttribute('role', 'progressbar');
        const now = await sheet.locator('.sla-vitals-strip').getByRole('progressbar').getAttribute('aria-valuenow');
        await expect(bar).toHaveAttribute('aria-valuenow', now);
        await expect(bar).toHaveAttribute('aria-valuemin', '0');
    });

    test('the Combat tab lays the six condition toggles out as a 3 x 2 grid', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');
        const toggles = sheet.locator('.sla-vitals-col ~ .sla-wounds-col .condition-toggle');
        await expect(toggles).toHaveCount(6);
        const boxes = await toggles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        const columns = new Set(boxes.map((b) => Math.round(b.x)));
        const rows = new Set(boxes.map((b) => Math.round(b.y)));
        expect({ columns: columns.size, rows: rows.size }).toEqual({ columns: 3, rows: 2 });
    });

    test('the wound diagram is big enough to hit: the body is at least 120px tall and the smallest limb at least 13px wide', async ({
        page
    }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');
        const sizes = await sheet.locator('.sla-wound-diagram').evaluate((svg) => ({
            height: svg.getBoundingClientRect().height,
            smallest: Math.min(
                ...[...svg.querySelectorAll('.sla-wound-diagram__slot')].map((el) => el.getBoundingClientRect().width)
            )
        }));
        expect(sizes.height).toBeGreaterThanOrEqual(120);
        expect(sizes.smallest).toBeGreaterThanOrEqual(13);
    });
});
