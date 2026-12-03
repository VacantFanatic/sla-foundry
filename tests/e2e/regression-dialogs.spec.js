/**
 * E2E coverage for the sheet-triggered dialog UIs (XPDialog, LuckDialog, and the
 * SlaSimpleContentDialog-hosted Attack/Reload flows) — previously only their
 * underlying roll math was unit/E2E tested, never the dialog UI itself.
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
    closeApplicationWindows,
    confirmRollDialog
} = require('./fixtures');

// The Luck and "Simple content dialog" tests take ~25s unloaded here (software rendering makes each
// click cost 1-1.7s) and ~2-3x that on a CI runner, so 60s left them failing intermittently on shard 2
// with a click that was still retrying when the budget ran out.
test.describe.configure({ timeout: 120_000 });

test.describe('SLA dialogs UI — regression', () => {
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

    test('XP row — a button labelled XP next to a display-only value, both the same height', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 7 } });
        const sheet = await openActorSheet(page, actorId);
        const button = sheet.locator('button.xp-button');
        const value = sheet.locator('.sla-xp-row .sla-xp-value');

        await expect(button).toHaveText('XP');
        // Still named for what it does
        await expect(button).toHaveAttribute('aria-label', /experience/i);
        // Display only: plain text, not a form field
        await expect(value).toHaveText('7');
        expect(await value.evaluate((el) => el.tagName)).toBe('OUTPUT');
        await expect(sheet.locator('.sla-xp-row input')).toHaveCount(0);

        // Same height, and it reads as a button (a filled, bordered control)
        const [b, v] = await Promise.all([button.boundingBox(), value.boundingBox()]);
        expect(Math.abs(b.height - v.height)).toBeLessThan(1);
        const look = await button.evaluate((el) => {
            const style = getComputedStyle(el);
            return { fill: style.backgroundColor, border: style.borderTopWidth, cursor: style.cursor };
        });
        expect(look.fill).not.toBe('rgba(0, 0, 0, 0)');
        expect(look.border).toBe('1px');
        expect(look.cursor).toBe('pointer');
    });

    test('XP dialog (GM mode) — opens from the sheet, updates actor XP, and closes on commit', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 5 } });
        const sheet = await openActorSheet(page, actorId);

        await sheet.locator('.xp-button').click();

        const dialog = page.locator('.xp-dialog-window').last();
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('input[name="xpChange"]')).toBeVisible();
        await expect(dialog.locator('input[name="xpReason"]')).toBeVisible();
        await expect(dialog.locator('.xp-dialog[role="dialog"]')).toHaveAttribute('aria-label', /Experience Points/);
        // A new character has no XP history, so the ledger area says so
        await expect(dialog.locator('.xp-ledger-empty')).toBeVisible();

        await dialog.locator('input[name="xpChange"]').fill('10');
        await dialog.locator('input[name="xpReason"]').fill('E2E dialog test');
        await dialog.locator('[data-action="xpCommit"]').click();

        await expect.poll(async () => page.evaluate((id) => game.actors.get(id)?.system.xp.value, actorId)).toBe(15);
        await expect(dialog).toHaveCount(0);
    });

    test('XP dialog (player mode) — -1 clears the pending stat badge and the cost (#473)', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 20 } });
        const sheet = await openActorSheet(page, actorId);
        // The e2e user is a GM; present as a non-GM only while the real dialog is created from the sheet button.
        await page.evaluate(() => Object.defineProperty(game.user, 'isGM', { get: () => false, configurable: true }));
        await sheet.locator('.xp-button').click();
        const dialog = page.locator('.xp-dialog-window').last();
        await expect(dialog.locator('.xp-stat-grid')).toBeVisible();
        await page.evaluate(() => delete game.user.isGM);
        const row = dialog.locator('.stat-upgrade-control[data-stat="cha"]');
        const badge = row.locator('.xp-pending-stat');
        const inc = row.locator('[data-action="increase-stat"]');
        const dec = row.locator('[data-action="decrease-stat"]');

        await expect(badge).toBeHidden();
        await expect(dec).toBeDisabled();

        await inc.click();
        await expect(badge).toBeVisible();
        await expect(badge).toContainText('Pending: +1 rank');
        await expect(badge).toContainText('→');
        await expect(inc).toBeDisabled();
        await expect(dialog.locator('.total-cost-xp')).not.toHaveText('0');

        await dec.click();
        await expect(badge).toBeHidden();
        await expect(dec).toBeDisabled();
        await expect(inc).toBeEnabled();
        await expect(dialog.locator('.total-cost-xp')).toHaveText('0');
    });

    test('XP dialog — resizable, and the Commit footer stays on screen when the window is short', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 5 } });
        const sheet = await openActorSheet(page, actorId);
        await sheet.locator('.xp-button').click();

        const dialog = page.locator('.xp-dialog-window').last();
        await expect(dialog.locator('.window-resize-handle')).toBeVisible();

        // Shrink the window well below the content height: the footer must stay inside it.
        await page.evaluate(() => {
            const app = [...foundry.applications.instances.values()].find((a) => a.constructor.name === 'XPDialog');
            app.setPosition({ height: 380 });
        });
        const commit = dialog.locator('[data-action="xpCommit"]');
        await expect(commit).toBeVisible();
        const box = await commit.boundingBox();
        const win = await dialog.boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(win.y + win.height);
    });

    test('XP dialog (player mode) — picking an upgrade in a select adds to the Total cost', async ({ page }) => {
        test.setTimeout(120_000);
        const actorId = await createTestActor(page, { xp: { value: 50 }, finance: { credits: 1000 } });
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('Item', [
                { name: 'E2E Skill', type: 'skill', system: { rank: 1 } },
                { name: 'E2E Discipline', type: 'discipline', system: { rank: 1 } }
            ]);
            // Player view: the upgrade selects only exist for non-GM users.
            Object.defineProperty(game.user, 'isGM', { configurable: true, get: () => false });
            const { XPDialog } = await import('/systems/sla-industries/module/apps/xp-dialog.mjs');
            await XPDialog.create(game.actors.get(id));
        }, actorId);

        try {
            const dialog = page.locator('.xp-dialog-window').last();
            const xp = dialog.locator('.total-cost-xp');
            const credits = dialog.locator('.total-cost-credits');
            const skill = dialog.locator('select[name="skill-upgrade"]');
            const discipline = dialog.locator('select[name="discipline-upgrade"]');
            await expect(xp).toHaveText('0');

            // Skill rank 1 -> 2 costs 2 + 3 x 1
            await skill.selectOption({ index: 1 });
            await expect(xp).toHaveText('5');
            await expect(dialog.locator('[data-action="xpCommit"]')).toBeEnabled();
            // Rank 4 adds 500 credits
            await skill.selectOption({ index: 3 });
            await expect(credits).toHaveText('500');
            await skill.selectOption({ index: 0 });
            await expect(xp).toHaveText('0');
            await expect(credits).toHaveText('0');

            // Discipline rank 1 -> 2 costs 5, and rank 4 costs a further 3 XP
            await discipline.selectOption({ index: 1 });
            await expect(xp).toHaveText('5');
            await discipline.selectOption({ index: 3 });
            await expect(xp).toHaveText('8');

            // New skill / new discipline cost 2 XP each (on top of the 8 above)
            const newSkill = dialog.locator('select[name="new-skill"]');
            if ((await newSkill.locator('option').count()) > 1) {
                await newSkill.selectOption({ index: 1 });
                await expect(xp).toHaveText('10');
            }
            const newDiscipline = dialog.locator('select[name="new-discipline"]');
            if ((await newDiscipline.locator('option').count()) > 1) {
                await newDiscipline.selectOption({ index: 1 });
                await expect(xp).not.toHaveText('8');
            }
        } finally {
            await page.evaluate(() => {
                delete game.user.isGM;
            });
        }
    });

    test('XP dialog — Cancel closes without changing actor XP', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 5 } });
        const sheet = await openActorSheet(page, actorId);

        await sheet.locator('.xp-button').click();
        const dialog = page.locator('.xp-dialog-window').last();
        await dialog.locator('input[name="xpChange"]').fill('99');
        await dialog.locator('[data-action="xpCancel"]').click();

        await expect(dialog).toHaveCount(0);
        expect(await page.evaluate((id) => game.actors.get(id)?.system.xp.value, actorId)).toBe(5);
    });

    test('Luck dialog — opens from a chat roll, spends Luck, and updates the actor', async ({ page }) => {
        const actorId = await createTestActor(page, { stats: { str: { value: 5 }, luck: { value: 3, max: 5 } } });
        const sheet = await openActorSheet(page, actorId);

        await sheet.locator('.stat-box a.rollable[data-roll-type="stat"][data-key="str"]:has(.fa-dice-d20)').click();
        await confirmRollDialog(page);
        await expect
            .poll(
                async () =>
                    page.evaluate(() =>
                        globalThis.game?.messages?.contents?.some((m) => /STR\s+CHECK/i.test(String(m.content ?? '')))
                    ),
                { timeout: 15_000 }
            )
            .toBe(true);

        // The chat sidebar's message cards render partially past the browser viewport's right
        // edge (confirmed live via getBoundingClientRect()) — Foundry's own chrome, not something
        // this system's markup controls. The button is genuinely visible and clickable, but
        // Playwright's mouse-simulated click requires real on-screen coordinates to land a pointer
        // event, which `force: true` does not provide for an off-viewport element. Dispatch the
        // click directly in-page instead — still a real DOM `click` event, just not mouse-driven.
        const luckBtn = page.locator('.chat-btn-luck').last();
        await expect(luckBtn).toBeVisible();
        await luckBtn.evaluate((el) => el.click());

        const dialog = page.locator('.luck-dialog').last();
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('role', 'dialog');
        await expect(dialog.locator('[data-action="rerollSd"]')).toBeVisible();
        await expect(dialog.locator('input[name="modAmount"]')).toBeVisible();
        // A stat check has no skill dice, so the reroll section explains that instead of showing nothing
        await expect(dialog.locator('.sla-dialog-dice-list .sla-dialog-hint')).toBeVisible();

        await dialog.locator('[data-action="addMod"]').click();

        await expect
            .poll(async () => page.evaluate((id) => game.actors.get(id)?.system.stats.luck.value, actorId))
            .toBe(2);
    });

    test('Attack dialog — opens for a melee weapon, rolls, and closes', async ({ page }) => {
        const originalTargetSetting = await page.evaluate(() =>
            game.settings.get('sla-industries', 'enableTargetRequiredFeatures')
        );
        await page.evaluate(() => game.settings.set('sla-industries', 'enableTargetRequiredFeatures', false));

        try {
            const actorId = await createTestActor(page, { stats: { str: { value: 4 } } });
            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                await actor.createEmbeddedDocuments('Item', [
                    { name: 'Combat Knife', type: 'weapon', system: { attackType: 'melee', equipped: true } }
                ]);
            }, actorId);

            const sheet = await openActorSheet(page, actorId);
            await clickActorSheetTab(sheet, 'combat');

            await sheet
                .locator('.item.sla-combat-row')
                .filter({ hasText: 'Combat Knife' })
                .locator('a.rollable.sla-combat-action[data-roll-type="item"]')
                .click();

            const dialog = page.locator('.sla-dialog-window.dialog').last();
            await expect(dialog).toBeVisible();
            await expect(dialog.locator('.sla-simple-dialog-root[role="dialog"]')).toHaveCount(1);
            await expect(dialog.locator('input[name="modifier"]')).toBeVisible();
            await expect(dialog.locator('input[name="charging"]')).toBeVisible();

            await dialog.locator('[data-action="confirmDialog"]').click();
            await expect(dialog).toHaveCount(0);
        } finally {
            await page.evaluate(
                (value) => game.settings.set('sla-industries', 'enableTargetRequiredFeatures', value),
                originalTargetSetting
            );
        }
    });

    test('Reload dialog — appears when 2+ magazines match, and loads the selected one', async ({ page }) => {
        const actorId = await createTestActor(page, {});
        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('Item', [
                {
                    name: 'Assault Rifle',
                    type: 'weapon',
                    system: { attackType: 'ranged', equipped: true, ammo: 0, maxAmmo: 30 }
                }
            ]);
            const [magA] = await actor.createEmbeddedDocuments('Item', [
                { name: 'Standard Mag', type: 'magazine', system: { linkedWeapon: 'Assault Rifle', quantity: 2 } }
            ]);
            await actor.createEmbeddedDocuments('Item', [
                { name: 'AP Mag', type: 'magazine', system: { linkedWeapon: 'Assault Rifle', quantity: 1 } }
            ]);
            return magA.id;
        }, actorId);

        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');

        await sheet.locator('.item.sla-combat-row a.item-reload.sla-combat-action').click();

        const dialog = page.locator('.sla-dialog-window').last();
        await expect(dialog).toBeVisible();
        const select = dialog.locator('select#magazine-select');
        await expect(select).toBeVisible();
        await expect(select.locator('option')).toHaveCount(2);

        await dialog.locator('[data-action="confirmDialog"]').click();
        await expect(dialog).toHaveCount(0);

        await expect
            .poll(async () =>
                page.evaluate(
                    (id) => game.actors.get(id)?.items.find((i) => i.name === 'Assault Rifle')?.system.ammo,
                    actorId
                )
            )
            .toBeGreaterThan(0);
    });

    // SlaSimpleContentDialog shows a Cancel button by default (a confirm/roll dialog without one
    // leaves the window's close control as the only way out). Both ways of dismissing must leave the
    // confirm callback uncalled.
    test('Simple content dialog — Cancel and the window close control both dismiss without invoking confirm', async ({
        page
    }) => {
        const actorId = await createTestActor(page, {});
        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('Item', [
                {
                    name: 'Pistol',
                    type: 'weapon',
                    system: { attackType: 'ranged', equipped: true, ammo: 0, maxAmmo: 12 }
                }
            ]);
            await actor.createEmbeddedDocuments('Item', [
                { name: 'Mag One', type: 'magazine', system: { linkedWeapon: 'Pistol', quantity: 1 } },
                { name: 'Mag Two', type: 'magazine', system: { linkedWeapon: 'Pistol', quantity: 1 } }
            ]);
        }, actorId);

        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');

        await sheet.locator('.item.sla-combat-row a.item-reload.sla-combat-action').click();
        const dialog = page.locator('.sla-dialog-window').last();
        await expect(dialog).toBeVisible();

        // Cancel is visible and closes the dialog.
        await expect(dialog.locator('[data-action="closeDialog"]')).toBeVisible();
        await dialog.locator('[data-action="closeDialog"]').click();
        await expect(dialog).toHaveCount(0);

        // ApplicationV2's native window-close control is a header-control button identified by
        // `data-action="close"` (confirmed from the rendered dialog markup), not a `.close` class.
        await sheet.locator('.item.sla-combat-row a.item-reload.sla-combat-action').click();
        const second = page.locator('.sla-dialog-window').last();
        await expect(second).toBeVisible();
        await second.locator('.window-header [data-action="close"]').click();
        await expect(second).toHaveCount(0);

        expect(
            await page.evaluate(
                (id) => game.actors.get(id)?.items.find((i) => i.name === 'Pistol')?.system.ammo,
                actorId
            )
        ).toBe(0);
    });
});
