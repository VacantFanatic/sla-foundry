/**
 * Dedicated accessibility / keyboard-only coverage. Previously the only accessibility
 * assertions anywhere in the suite were incidental aria-attribute checks embedded inside
 * UI specs written for other purposes (regression-actor-sheets, regression-item-sheets,
 * regression-dialogs) — none of them actually drove a sheet or dialog by keyboard alone.
 * This file exercises the WAI-ARIA APG "Tabs" keyboard pattern (Arrow/Home/End) added to
 * both sheet tab rails, and Escape-to-close on a dialog.
 */
const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    createWorldItem,
    openActorSheet,
    openItemSheet,
    deleteTestActors,
    closeApplicationWindows
} = require('./fixtures');

// On the CI runners dialog and multi-sheet work runs about 4x slower than locally (the XP dialog Escape test takes
// about 50s and the duplicate-id test about 57s), so the default 60s left no headroom.
test.describe.configure({ timeout: 180_000 });

test.describe('SLA accessibility — keyboard-only regression', () => {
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

    test('character sheet tab rail — ArrowRight/ArrowLeft move focus and activate the tab', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        const mainTab = sheet.locator('nav.sheet-tabs a[data-tab="main"]');
        await mainTab.focus();
        await expect(mainTab).toHaveAttribute('aria-selected', 'true');

        await page.keyboard.press('ArrowRight');
        const combatTab = sheet.locator('nav.sheet-tabs a[data-tab="combat"]');
        await expect(combatTab).toHaveAttribute('aria-selected', 'true');
        await expect(mainTab).toHaveAttribute('aria-selected', 'false');
        await expect(combatTab).toBeFocused();

        await page.keyboard.press('ArrowLeft');
        await expect(mainTab).toHaveAttribute('aria-selected', 'true');
        await expect(mainTab).toBeFocused();
    });

    test('character sheet tab rail — Home/End jump to the first/last tab', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        const tabs = sheet.locator('nav.sheet-tabs [role="tab"]');
        const count = await tabs.count();
        const firstTab = tabs.first();
        const lastTab = tabs.last();

        await firstTab.focus();
        await page.keyboard.press('End');
        await expect(lastTab).toHaveAttribute('aria-selected', 'true');
        await expect(lastTab).toBeFocused();

        await page.keyboard.press('Home');
        await expect(firstTab).toHaveAttribute('aria-selected', 'true');
        await expect(firstTab).toBeFocused();
        expect(count).toBeGreaterThan(1);
    });

    test('character sheet tab rail — ArrowRight wraps from the last tab to the first', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        const tabs = sheet.locator('nav.sheet-tabs [role="tab"]');
        const firstTab = tabs.first();
        const lastTab = tabs.last();

        await lastTab.focus();
        await page.keyboard.press('ArrowRight');
        await expect(firstTab).toHaveAttribute('aria-selected', 'true');
        await expect(firstTab).toBeFocused();
    });

    test('item sheet tab rail — ArrowRight moves focus and activates the tab (weapon sheet)', async ({ page }) => {
        const itemId = await createWorldItem(page, 'weapon');
        const sheet = await openItemSheet(page, itemId);

        const detailsTab = sheet.locator('nav.sheet-tabs a[data-tab="attributes"]');
        await detailsTab.focus();
        await expect(detailsTab).toHaveAttribute('aria-selected', 'true');

        await page.keyboard.press('ArrowRight');
        const descriptionTab = sheet.locator('nav.sheet-tabs a[data-tab="description"]');
        await expect(descriptionTab).toHaveAttribute('aria-selected', 'true');
        await expect(detailsTab).toHaveAttribute('aria-selected', 'false');
        await expect(descriptionTab).toBeFocused();
    });

    test('Escape closes the XP dialog without committing a change', async ({ page }) => {
        const actorId = await createTestActor(page, { xp: { value: 5 } });
        const sheet = await openActorSheet(page, actorId);

        await sheet.locator('.xp-button').click();
        const dialog = page.locator('.xp-dialog-window').last();
        await expect(dialog).toBeVisible();

        await dialog.locator('input[name="xpChange"]').fill('99');
        await page.keyboard.press('Escape');

        await expect(dialog).toHaveCount(0);
        expect(await page.evaluate((id) => game.actors.get(id)?.system.xp.value, actorId)).toBe(5);
    });
    test('character sheet icon actions are Tab-reachable and Enter/Space-activatable', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        // No action anchor may be left outside the Tab order (they have no href).
        const unreachable = await sheet.locator('a.rollable:not([href]):not([tabindex])').count();
        expect(unreachable).toBe(0);

        await sheet.locator('nav.sheet-tabs a[data-tab="combat"]').click();
        const prone = sheet.locator('.condition-toggle[data-condition="prone"]');
        await expect(prone).toHaveAttribute('tabindex', '0');

        const readProne = () => page.evaluate((id) => game.actors.get(id).system.conditions.prone, actorId);
        expect(await readProne()).toBe(false);

        await prone.focus();
        await page.keyboard.press('Enter');
        await expect.poll(readProne).toBe(true);

        // The sheet re-renders after the update; focus must come back to the same toggle.
        await expect(sheet.locator('.condition-toggle[data-condition="prone"]')).toBeFocused();

        await page.keyboard.press('Space');
        await expect.poll(readProne).toBe(false);
    });
    test('NPC sheet — stat and initiative rolls are named, Tab-reachable and keyboard-activatable', async ({
        page
    }) => {
        const actorId = await createTestActor(page, {}, 'npc');
        const sheet = await openActorSheet(page, actorId);

        const statRolls = sheet.locator('th a.rollable[data-roll-type="stat"]');
        expect(await statRolls.count()).toBe(6);
        for (let i = 0; i < 6; i++) {
            const roll = statRolls.nth(i);
            await expect(roll).toHaveAttribute('tabindex', '0');
            await expect(roll).toHaveAttribute('role', 'button');
            expect(((await roll.getAttribute('aria-label')) ?? '').trim().length).toBeGreaterThan(0);
        }

        // A stat roll now opens the roll-modifier dialog first; the chat message comes after it is confirmed.
        await statRolls.first().focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('.sla-dialog-window').first()).toBeVisible();
    });

    test('vehicle sheet — weapon roll and edit/delete controls are keyboard-reachable', async ({ page }) => {
        const actorId = await createTestActor(page, {}, 'vehicle');
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('Item', [{ name: 'E2E Cannon', type: 'weapon' }]);
        }, actorId);
        const sheet = await openActorSheet(page, actorId);

        for (const selector of ['.item-name.rollable', 'a.item-edit', 'a.item-delete']) {
            const control = sheet.locator(`.threat-item ${selector}`).first();
            await expect(control).toHaveAttribute('tabindex', '0');
            await expect(control).toHaveAttribute('role', 'button');
        }

        // Without a target the roll is refused when target-required features are on, so turn them off. And count
        // messages from now on: a leftover message from an earlier test must not satisfy the assertion.
        const target = await page.evaluate(() => game.settings.get('sla-industries', 'enableTargetRequiredFeatures'));
        await page.evaluate(() => game.settings.set('sla-industries', 'enableTargetRequiredFeatures', false));
        try {
            const before = await page.evaluate(() => game.messages.size);
            await sheet.locator('.threat-item .item-name.rollable').first().focus();
            await page.keyboard.press('Enter');
            await expect
                .poll(
                    () =>
                        page.evaluate(
                            (before) =>
                                game.messages.size > before || Boolean(document.querySelector('.sla-dialog-window')),
                            before
                        ),
                    { message: 'Enter on the weapon name starts a roll' }
                )
                .toBe(true);
        } finally {
            await page.evaluate((v) => game.settings.set('sla-industries', 'enableTargetRequiredFeatures', v), target);
        }
    });
    test('weapon item sheet — fields are programmatically labelled and the portrait is keyboard-operable', async ({
        page
    }) => {
        const itemId = await createWorldItem(page, 'weapon', { damage: '1d10' });
        const sheet = await openItemSheet(page, itemId);

        // Clicking a field's label text focuses that field (for/id pairing), and the id embeds the item id.
        const damageInput = sheet.locator('input[name="system.damage"]');
        await expect(damageInput).toHaveAttribute('id', new RegExp(`^sla-${itemId}-system-damage$`));
        await sheet.locator(`label[for="sla-${itemId}-system-damage"]`).click();
        await expect(damageInput).toBeFocused();

        // Every visible input has an accessible name.
        const unnamed = await sheet
            .locator('input:not([type="hidden"]), select, textarea')
            .evaluateAll(
                (els) =>
                    els.filter(
                        (el) => !el.getAttribute('aria-label') && !(el.labels && el.labels.length) && el.offsetParent
                    ).length
            );
        expect(unnamed).toBe(0);

        // The portrait is an <img data-edit>: it must be focusable and announced as a button.
        const portrait = sheet.locator('.profile-img[data-edit="img"]');
        await expect(portrait).toHaveAttribute('tabindex', '0');
        await expect(portrait).toHaveAttribute('role', 'button');
        await portrait.focus();
        await page.keyboard.press('Enter');
        await expect(
            page.locator('#file-picker, .application.file-picker, .application.filepicker, .filepicker').first()
        ).toBeVisible();
    });

    test('two open sheets of the same kind never share an element id', async ({ page }) => {
        // Duplicate ids break aria-controls, aria-labelledby and <label for>, which then point at the wrong sheet.
        const itemIds = [];
        try {
            const actorIds = [
                await createTestActor(page),
                await createTestActor(page),
                await createTestActor(page, {}, 'npc')
            ];
            for (const type of ['weapon', 'weapon', 'armor', 'armor', 'blueprintNews', 'blueprintNews']) {
                itemIds.push(await createWorldItem(page, type));
            }
            await page.evaluate(
                async ({ actors, items }) => {
                    for (const id of actors) await game.actors.get(id).sheet.render(true);
                    for (const id of items) await game.items.get(id).sheet.render(true);
                },
                { actors: actorIds, items: itemIds }
            );
            await expect(page.locator('.application.sla-industries')).toHaveCount(actorIds.length + itemIds.length, {
                timeout: 20_000
            });
            await page.waitForTimeout(500);

            const result = await page.evaluate(() => {
                const scope = [...document.querySelectorAll('.application.sla-industries')];
                const seen = new Map();
                for (const win of scope) {
                    for (const el of win.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
                }
                const duplicates = [...seen].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
                // Every reference must resolve to exactly one element
                const dangling = [];
                for (const win of scope) {
                    for (const el of win.querySelectorAll('[aria-controls],[aria-labelledby],label[for]')) {
                        for (const attr of ['aria-controls', 'aria-labelledby', 'for']) {
                            const ref = el.getAttribute(attr);
                            if (ref && document.querySelectorAll(`[id="${CSS.escape(ref)}"]`).length !== 1) {
                                dangling.push(`${attr}="${ref}"`);
                            }
                        }
                    }
                }
                return { duplicates, dangling: [...new Set(dangling)] };
            });
            expect(result.duplicates).toEqual([]);
            expect(result.dangling).toEqual([]);
        } finally {
            await closeApplicationWindows(page);
            await page.evaluate(async (ids) => {
                for (const id of ids) await game.items.get(id)?.delete();
            }, itemIds);
        }
    });

    test('rollable skill and trait names are buttons inside the cell, not a role on the table cell', async ({
        page
    }) => {
        const actorId = await createTestActor(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('Item', [
                { name: 'E2E Skill', type: 'skill', system: { rank: 1 } },
                { name: 'E2E Trait', type: 'trait' }
            ]);
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        await expect(sheet.locator('td.item-name')).not.toHaveCount(0);
        // A role on <td> replaces its cell semantics for screen readers
        await expect(sheet.locator('td[role]')).toHaveCount(0);
        const name = sheet.locator('td.item-name > .rollable').first();
        await expect(name).toHaveAttribute('role', 'button');
        await expect(name).toHaveAttribute('tabindex', '0');
        await name.focus();
        await page.keyboard.press('Enter');
        await expect
            .poll(() => page.evaluate(() => game.messages.size > 0 || document.querySelector('.sla-dialog-window')))
            .toBeTruthy();
    });

    test('the Edit/Play switch shows a focus ring when reached by keyboard', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        const toggle = sheet.locator('.sla-header-stat-switch');
        await expect(toggle).toBeVisible();
        // Reach it by keyboard so :focus-visible applies (a programmatic focus() alone does not): step to the next
        // control and back
        await toggle.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(toggle).toBeFocused();
        const outline = await toggle.evaluate((el) => {
            const style = getComputedStyle(el);
            return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
        });
        expect(outline.style).not.toBe('none');
        expect(outline.width).toBeGreaterThanOrEqual(2);
    });

    test('visible text on the actor sheets is at least 11px, and the small controls are at least 24px', async ({
        page
    }) => {
        test.setTimeout(120_000);
        // Josefin Sans has a small x-height; below 11px labels stop being legible. Measured on rendered sheets.
        const tooSmall = () =>
            page.evaluate(() => {
                const out = [];
                for (const win of document.querySelectorAll('.application.sla-industries')) {
                    for (const el of win.querySelectorAll('*')) {
                        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
                        if (!hasText) continue;
                        const style = getComputedStyle(el);
                        const box = el.getBoundingClientRect();
                        if (style.display === 'none' || style.visibility === 'hidden' || !box.width || !box.height)
                            continue;
                        const px = parseFloat(style.fontSize);
                        if (px < 10.9)
                            out.push(
                                `${px.toFixed(1)}px ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 20)}"`
                            );
                    }
                }
                return [...new Set(out)];
            });

        const characterId = await createTestActor(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('Item', [
                { name: 'E2E Knife', type: 'weapon', system: { equipped: true } },
                { name: 'E2E Vest', type: 'armor', system: { equipped: true } }
            ]);
        }, characterId);
        const sheet = await openActorSheet(page, characterId);
        for (const tab of ['main', 'combat', 'inventory', 'effects', 'traits', 'notes']) {
            await sheet.locator(`nav.sheet-tabs a[data-tab="${tab}"]`).evaluate((el) => el.click());
            await page.waitForTimeout(200);
            expect(await tooSmall(), `Operative ${tab} tab`).toEqual([]);
        }

        // Small controls: the XP button and the Edit/Play switch
        await sheet.locator('nav.sheet-tabs a[data-tab="main"]').evaluate((el) => el.click());
        for (const selector of ['.sla-xp-button', '.sla-header-stat-switch']) {
            const box = await sheet.locator(selector).first().boundingBox();
            expect(box.height, `${selector} height`).toBeGreaterThanOrEqual(24);
            expect(box.width, `${selector} width`).toBeGreaterThanOrEqual(24);
        }
        await closeApplicationWindows(page);

        const npcId = await createTestActor(page, {}, 'npc');
        const vehicleId = await createTestActor(page, {}, 'vehicle');
        for (const [id, label] of [
            [npcId, 'NPC'],
            [vehicleId, 'vehicle']
        ]) {
            await openActorSheet(page, id);
            await page.waitForTimeout(300);
            expect(await tooSmall(), `${label} sheet`).toEqual([]);
            await closeApplicationWindows(page);
        }
    });
});
