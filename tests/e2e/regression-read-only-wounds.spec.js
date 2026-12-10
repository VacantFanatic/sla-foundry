/**
 * A player who only observes a character sees its wound diagram and condition toggles, but cannot flip them. Before,
 * the click handler ran an update that Foundry rejected (a console error and a silently dead control); now the
 * controls are marked aria-disabled and the handler does nothing. Uses two real clients: the GM and an observer.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, joinAs, waitForSLASystem } = require('./fixtures');

const OBSERVER = 'E2E Wound Observer';
const OWNER = 'E2E Wound Owner';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test.describe('wound diagram and conditions — observer vs owner', () => {
    let gmContext;
    let gm;
    let setup;
    let observer;
    let owner;

    test.beforeAll(async ({ browser, baseURL }) => {
        // Two logins plus a GM setup on a loaded runner ran close to 180s on CI shard 5/6; allow a real margin.
        test.setTimeout(300_000);
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        gmContext = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await gmContext.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
        test.skip(!(await gm.evaluate(() => game.user?.isGM === true)), 'Requires a Gamemaster account');

        setup = await gm.evaluate(
            async (names) => {
                for (const u of game.users.filter((x) => [names.observer, names.owner].includes(x.name)))
                    await u.delete();
                const observerUser = await User.create({ name: names.observer, role: CONST.USER_ROLES.PLAYER });
                const ownerUser = await User.create({ name: names.owner, role: CONST.USER_ROLES.PLAYER });
                const actor = await Actor.create({
                    name: 'E2E Wound Actor',
                    type: 'character',
                    ownership: { default: 0, [observerUser.id]: 2, [ownerUser.id]: 3 }
                });
                return { actorId: actor.id, observerId: observerUser.id, ownerId: ownerUser.id };
            },
            { observer: OBSERVER, owner: OWNER }
        );
        // Both clients join at once: each join costs a /join load plus a world boot, and serial joins alone used
        // to exhaust this hook's budget on CI shard 5/6 (the hook timed out at 180s, then passed on retry).
        [observer, owner] = await Promise.all([joinAs(browser, OBSERVER, baseURL), joinAs(browser, OWNER, baseURL)]);
    });

    test.afterAll(async () => {
        await observer?.context.close().catch(() => {});
        await owner?.context.close().catch(() => {});
        if (gm && setup) {
            await gm
                .evaluate(async (s) => {
                    await game.actors.get(s.actorId)?.delete();
                    await game.users.get(s.observerId)?.delete();
                    await game.users.get(s.ownerId)?.delete();
                }, setup)
                .catch(() => {});
        }
        await gmContext?.close().catch(() => {});
    });

    const openCombatTab = async (page) => {
        await page.evaluate((id) => game.actors.get(id).sheet.render(true), setup.actorId);
        const sheet = page.locator('form.application.sla-industries.actor').last();
        await sheet.waitFor({ state: 'visible', timeout: 20_000 });
        await sheet.locator('nav.sheet-tabs a[data-tab="combat"]').evaluate((el) => el.click());
        // The sheet attaches its click handler and marks its controls keyboard-operable in the same render pass; a click
        // before that is silently lost
        await sheet
            .locator('.sla-wound-diagram__slot[data-wound="head"][data-sla-action]')
            .waitFor({ timeout: 15_000 });
        return sheet;
    };

    test('an observer sees the controls disabled and cannot change wounds or conditions', async () => {
        const sheet = await openCombatTab(observer.page);
        const headSlot = sheet.locator('.sla-wound-diagram__slot[data-wound="head"]');
        const prone = sheet.locator('.condition-toggle[data-condition="prone"]');
        await expect(headSlot).toHaveAttribute('aria-disabled', 'true');
        await expect(prone).toHaveAttribute('aria-disabled', 'true');

        await headSlot.click({ force: true });
        // `force`: Playwright would otherwise wait forever for an aria-disabled control to become enabled
        await prone.click({ force: true });
        await observer.page.waitForTimeout(800);

        const state = await gm.evaluate((id) => {
            const actor = game.actors.get(id);
            return { head: actor.system.wounds.head, prone: actor.effects.some((e) => e.statuses.has('prone')) };
        }, setup.actorId);
        expect(state).toEqual({ head: false, prone: false });
        expect(observer.errors.filter((e) => /Error updating wound|permission/i.test(e))).toEqual([]);
    });

    test('the owner can still toggle both, and the controls are not disabled', async () => {
        const sheet = await openCombatTab(owner.page);
        const headSlot = sheet.locator('.sla-wound-diagram__slot[data-wound="head"]');
        await expect(headSlot).not.toHaveAttribute('aria-disabled', 'true');
        await headSlot.click();
        await expect.poll(() => gm.evaluate((id) => game.actors.get(id).system.wounds.head, setup.actorId)).toBe(true);

        // A head wound also adds Stunned and Bleeding by itself (a game rule), so toggling Bleeding here would flip it
        // OFF depending on timing: use a condition nothing adds automatically. The head update also re-renders the
        // owner's sheet, and a click during that render is lost, so wait for the new controls to be ready first.
        await expect(headSlot).toHaveClass(/is-wounded/);
        const prone = sheet.locator('.condition-toggle[data-condition="prone"][data-sla-action]');
        await prone.waitFor({ timeout: 15_000 });
        await prone.click();
        await expect
            .poll(() =>
                gm.evaluate((id) => game.actors.get(id).effects.some((e) => e.statuses.has('prone')), setup.actorId)
            )
            .toBe(true);
    });
});
