/**
 * E2E coverage for explosive casting (review items 9 and 10), through the real processExplosiveRoll path:
 * - a throwing roll must leave the item's quantity unchanged, because the item is used up only once its card posts;
 * - the card a successful throw posts must keep its damage through a Luck reroll (the reroll rebuild needs the isEbb
 *   attack marker that the card flags now carry).
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe('GM: explosive casting (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('a throwing roll leaves the explosive quantity unchanged', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Explosive Throw ${stamp}`, type: 'character' }]);
            const [grenade] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Frag Throw ${stamp}`,
                    type: 'explosive',
                    system: { quantity: 3, damage: '2d10', blastRadiusInner: 0, blastRadiusOuter: 5 }
                }
            ]);

            const original = game.settings.get('sla-industries', 'enableExplosiveThrowAutomation');
            await game.settings.set('sla-industries', 'enableExplosiveThrowAutomation', false);

            const { generateSheetTooltip, buildSlaRollFlags } =
                await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
            // No _resolveDamageDisplay: the card build throws after the roll is evaluated and before anything posts.
            const sheet = {
                actor,
                _generateTooltip: (roll, mod, sdMod) => generateSheetTooltip(roll, mod, sdMod),
                _buildSlaRollFlags: (params) => buildSlaRollFlags(params)
            };

            const { processExplosiveRoll } =
                await import('/systems/sla-industries/module/sheets/actor/explosive-rolls.mjs');
            const messagesBefore = game.messages.size;
            let threw = false;
            try {
                await processExplosiveRoll(sheet, grenade, document.createElement('form'));
            } catch (_err) {
                threw = true;
            }

            const quantity = game.actors.get(actor.id).items.get(grenade.id)?.system.quantity ?? null;
            const messagesAfter = game.messages.size;
            await game.settings.set('sla-industries', 'enableExplosiveThrowAutomation', original);
            await actor.delete();
            return { threw, quantity, posted: messagesAfter - messagesBefore };
        });

        expect(result.threw).toBe(true);
        expect(result.posted).toBe(0);
        expect(result.quantity).toBe(3);
    });

    test('the card a throw posts keeps its damage through a Luck reroll rebuild', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([{ name: `E2E Explosive Reroll ${stamp}`, type: 'character' }]);
            const [grenade] = await actor.createEmbeddedDocuments('Item', [
                {
                    name: `E2E Frag Reroll ${stamp}`,
                    type: 'explosive',
                    system: { quantity: 2, damage: '2d10', blastRadiusInner: 0, blastRadiusOuter: 5 }
                }
            ]);

            const original = game.settings.get('sla-industries', 'enableExplosiveThrowAutomation');
            await game.settings.set('sla-industries', 'enableExplosiveThrowAutomation', false);

            const { generateSheetTooltip, resolveSheetDamageDisplay, buildSlaRollFlags } =
                await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
            const sheet = {
                actor,
                _generateTooltip: (roll, mod, sdMod) => generateSheetTooltip(roll, mod, sdMod),
                _resolveDamageDisplay: (formula) => resolveSheetDamageDisplay(formula, actor),
                _buildSlaRollFlags: (params) => buildSlaRollFlags(params)
            };

            const messagesBefore = game.messages.size;
            const { processExplosiveRoll } =
                await import('/systems/sla-industries/module/sheets/actor/explosive-rolls.mjs');
            await processExplosiveRoll(sheet, grenade, document.createElement('form'));

            const card = [...game.messages].slice(messagesBefore).find((m) => m.flags?.sla);
            const flags = card?.flags?.sla ?? {};
            const { resolveRerollDamage } =
                await import('/systems/sla-industries/module/helpers/luck-reroll-damage.mjs');
            const rebuilt = resolveRerollDamage(flags, 0);

            await game.settings.set('sla-industries', 'enableExplosiveThrowAutomation', original);
            await actor.delete();
            return { hasCard: Boolean(card), baseDmg: rebuilt.baseDmg };
        });

        expect(result.hasCard).toBe(true);
        expect(result.baseDmg).toBe('2d10');
    });
});
