/**
 * The weapon ROF reroll changes an evaluated die and must leave the roll's total equal to its dice. The reroll now
 * rebuilds the roll with Foundry's public Roll.fromTerms (dice.mjs rollWithRecomputedTotal), so this runs the real
 * helper against a real evaluated roll in Foundry.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe('Weapon ROF reroll: total follows the changed die (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
    });

    test('a rebuilt roll totals its terms after a success die is changed', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const { createSLARoll, rollWithRecomputedTotal } =
                await import('/systems/sla-industries/module/helpers/dice.mjs');
            const roll = createSLARoll('1d10 + 2d10');
            await roll.evaluate();

            const sdBefore = roll.terms[0].results[0].result;
            const sdSet = sdBefore >= 10 ? 1 : 10;
            roll.terms[0].results[0].result = sdSet;
            const staleTotal = roll.total;
            const fresh = rollWithRecomputedTotal(roll);
            const expected = Roll.safeEval(fresh.terms.map((term) => term.total).join(' '));

            return {
                isNewObject: fresh !== roll,
                staleTotal,
                total: fresh.total,
                expected,
                sdSet,
                sdAfter: fresh.terms[0].results[0].result,
                optionsKept: fresh.options === roll.options
            };
        });

        expect(result.isNewObject).toBe(true);
        expect(result.sdAfter).toBe(result.sdSet);
        expect(result.optionsKept).toBe(true);
        expect(result.total).toBe(result.expected);
        // The stale total was computed before the die changed, so a correct rebuild must differ from it.
        expect(result.total).not.toBe(result.staleTotal);
    });
});
