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

test.describe('SLA vehicle sheet UI — regression', () => {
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

    test('vehicle sheet — logo and name share one header row, and every stat label fits on one line', async ({
        page
    }) => {
        test.setTimeout(120_000);
        const actorId = await createTestActor(page, {}, 'vehicle');
        const sheet = await openActorSheet(page, actorId);

        const logo = await sheet.locator('.threat-header .threat-logo').boundingBox();
        const name = await sheet.locator('.threat-header .header-name input').boundingBox();
        const header = await sheet.locator('.threat-header').boundingBox();
        // Side by side, as on the NPC sheet: the name starts to the right of the logo and level with it, so the
        // header is one row tall instead of a logo with the name stacked underneath
        expect(name.x).toBeGreaterThanOrEqual(logo.x + logo.width - 1);
        expect(name.y).toBeLessThan(logo.y + logo.height);
        expect(header.height).toBeLessThan(logo.height + 30);
        // and the name field runs most of the way across, so its underline is not a stub
        expect(name.width).toBeGreaterThan(header.width * 0.6);

        // "Armor protection value" used to wrap onto three lines and make the boxes uneven
        const heights = await sheet
            .locator('.sla-vehicle-stats .threat-box > label')
            .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
        expect(heights).toHaveLength(5);
        expect(new Set(heights).size).toBe(1);
    });

    test('vehicle sheet — core fields render and are editable', async ({ page }) => {
        const actorId = await createTestActor(
            page,
            {
                hp: { value: 8, max: 12 },
                armor: { pv: 3, resist: { value: 2, max: 4 } },
                move: { value: 6 },
                skill: 'Drive: Wheeled',
                dimensions: { length: '5m', width: '2m', height: '2m' },
                capacity: '1 driver, 3 passengers'
            },
            'vehicle'
        );
        const sheet = await openActorSheet(page, actorId);

        await expect(sheet.locator('input[name="name"]')).toBeVisible();
        await expect(sheet.locator('input[name="system.hp.value"]')).toHaveValue('8');
        await expect(sheet.locator('input[name="system.hp.max"]')).toHaveValue('12');
        await expect(sheet.locator('input[name="system.armor.pv"]')).toHaveValue('3');
        await expect(sheet.locator('input[name="system.armor.resist.value"]')).toHaveValue('2');
        await expect(sheet.locator('input[name="system.armor.resist.max"]')).toHaveValue('4');
        await expect(sheet.locator('input[name="system.move.value"]')).toHaveValue('6');
        await expect(sheet.locator('input[name="system.skill"]')).toHaveValue('Drive: Wheeled');
        await expect(sheet.locator('input[name="system.dimensions.length"]')).toHaveValue('5m');
        await expect(sheet.locator('input[name="system.dimensions.width"]')).toHaveValue('2m');
        await expect(sheet.locator('input[name="system.dimensions.height"]')).toHaveValue('2m');
        await expect(sheet.locator('input[name="system.capacity"]')).toHaveValue('1 driver, 3 passengers');
        await expect(sheet.locator('input[name="system.providesCombatCover"]')).toBeVisible();
        await expect(sheet.locator('input[name="system.mountedWeaponsIgnoreSkillReq"]')).toBeVisible();
    });

    test('vehicle sheet — max HP field is editable and persists', async ({ page }) => {
        const actorId = await createTestActor(page, { hp: { value: 20, max: 20 } }, 'vehicle');
        const sheet = await openActorSheet(page, actorId);

        const maxHp = sheet.locator('input[name="system.hp.max"]');
        await expect(maxHp).not.toHaveAttribute('readonly', '');

        await maxHp.fill('30');
        await maxHp.blur();

        await expect.poll(async () => page.evaluate((id) => game.actors.get(id)?.system.hp.max, actorId)).toBe(30);
    });

    test('vehicle sheet — combat rules checkboxes persist a toggle', async ({ page }) => {
        const actorId = await createTestActor(page, {}, 'vehicle');
        const sheet = await openActorSheet(page, actorId);

        const coverBox = sheet.locator('input[name="system.providesCombatCover"]');
        await expect(coverBox).toBeChecked();
        await coverBox.uncheck();

        await expect
            .poll(async () => page.evaluate((id) => game.actors.get(id)?.system.providesCombatCover, actorId))
            .toBe(false);
    });

    test('vehicle sheet — weapon drop zone shows empty state, then lists an embedded weapon', async ({ page }) => {
        const actorId = await createTestActor(page, {}, 'vehicle');
        const sheet = await openActorSheet(page, actorId);

        // Scoped to the weapons section specifically: the vehicle sheet's Notes panel also has
        // its own .sla-empty-state (for empty notes), so an unscoped locator matches both.
        const weaponsEmptyState = sheet.locator('.sla-vehicle-weapons .sla-empty-state');
        await expect(sheet.locator('.vehicle-weapon-drop')).toBeVisible();
        await expect(weaponsEmptyState).toBeVisible();

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('Item', [
                { name: 'Mounted Autocannon', type: 'weapon', system: { damage: '4d6' } }
            ]);
        }, actorId);
        await page.evaluate((id) => game.actors.get(id)?.sheet.render(true), actorId);

        const row = sheet.locator('.threat-item[data-item-id]');
        await expect(row).toHaveCount(1);
        await expect(row.locator('.item-name')).toHaveText('Mounted Autocannon');
        await expect(weaponsEmptyState).toHaveCount(0);
        await expect(row.locator('.item-edit')).toBeVisible();
        await expect(row.locator('.item-delete')).toBeVisible();
    });
});
