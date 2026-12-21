/**
 * E2E coverage for the Luck dialog (review items 6 and 7), driven through its real buttons:
 * - spending Luck on a weapon card with a success-die modifier keeps the success total in agreement with the card's
 *   own dice (the recalculation must carry the modifier, or the total is off by it);
 * - a negative or non-numeric amount typed into the dialog spends nothing.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

/** Creates a GM-owned character with Luck and a weapon card carrying a success-die modifier of -2. */
const setupCard = (page) =>
    page.evaluate(async () => {
        const stamp = Date.now();
        const [actor] = await Actor.createDocuments([
            { name: `E2E Luck ${stamp}`, type: 'character', system: { stats: { luck: { value: 5, max: 5 } } } }
        ]);
        const roll = await new Roll('1d10 + 1d10').evaluate();
        const sdRaw = roll.terms[0].results[0].result;
        const message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: '<div class="sla-chat-card"></div>',
            rolls: [roll],
            flags: {
                sla: {
                    isWeapon: true,
                    itemName: `E2E Pistol ${stamp}`,
                    baseModifier: 0,
                    tn: 10,
                    successDieModifier: -2,
                    autoSkillSuccesses: 0
                }
            }
        });
        return { actorId: actor.id, messageId: message.id, sdRaw };
    });

const openDialog = (page, ids) =>
    page.evaluate(async ({ actorId, messageId }) => {
        const actor = game.actors.get(actorId);
        const message = game.messages.get(messageId);
        const { LuckDialog } = await import('/systems/sla-industries/module/apps/luck-dialog.mjs');
        const context = await LuckDialog.prepareContext(actor, message.rolls[0], messageId);
        const dialog = new LuckDialog(actor, message.rolls[0], messageId, context, {});
        await dialog.render(true);
    }, ids);

const cleanup = (page, ids) =>
    page.evaluate(async ({ actorId, messageId }) => {
        await game.messages.get(messageId)?.delete();
        await game.actors.get(actorId)?.delete();
    }, ids);

/** The success total printed on the card, read from the rendered message content. */
const cardTotal = (page, messageId) =>
    page.evaluate((id) => {
        const html = game.messages.get(id).content;
        const match = /aria-label="[^"]*: (-?\d+)"/.exec(html);
        return match ? Number(match[1]) : null;
    }, messageId);

const luck = (page, actorId) => page.evaluate((id) => game.actors.get(id).system.stats.luck.value, actorId);

test.describe('GM: Luck dialog (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('spending Luck on a card with a success-die modifier keeps the total in agreement with its dice', async ({
        page
    }) => {
        const ids = await setupCard(page);
        try {
            await openDialog(page, ids);
            await page.locator('input[name="modAmount"]').fill('2');
            await page.locator('[data-action="addMod"]').click();
            await expect.poll(() => luck(page, ids.actorId), { timeout: 15_000 }).toBe(3);

            // The modifier is +2 Luck and -2 from the card, so the total must equal the success die.
            await expect.poll(() => cardTotal(page, ids.messageId), { timeout: 15_000 }).toBe(ids.sdRaw);
        } finally {
            await cleanup(page, ids);
        }
    });

    test('a negative amount spends no Luck', async ({ page }) => {
        const ids = await setupCard(page);
        try {
            await openDialog(page, ids);
            await page.locator('input[name="modAmount"]').fill('-5');
            await page.locator('[data-action="addMod"]').click();
            await page.waitForTimeout(1500);
            expect(await luck(page, ids.actorId)).toBe(5);
        } finally {
            await cleanup(page, ids);
        }
    });

    test('a non-numeric amount spends no Luck and writes no NaN', async ({ page }) => {
        const ids = await setupCard(page);
        try {
            await openDialog(page, ids);
            // A number input rejects letters, so clear it to an empty value, which the dialog must also refuse.
            await page.locator('input[name="modAmount"]').fill('');
            await page.locator('[data-action="addMod"]').click();
            await page.waitForTimeout(1500);
            const value = await luck(page, ids.actorId);
            expect(value).toBe(5);
            expect(Number.isNaN(value)).toBe(false);
        } finally {
            await cleanup(page, ids);
        }
    });
});
