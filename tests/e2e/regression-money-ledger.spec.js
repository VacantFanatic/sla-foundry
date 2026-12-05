/**
 * E2E coverage for the money ledger (#497) against the real world: BPN payout with Debt, unis cash payout,
 * purchase with automatic conversion, GM undo, the character Ledger tab and the GM ledger window.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem, dismissFoundryNotifications } = require('./fixtures');

test.describe.configure({ timeout: 300_000 });

test.describe('GM: money ledger', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM');
        await dismissFoundryNotifications(page);
    });

    test('BPN payouts, debt repayment, purchases and undo', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const actor = await Actor.create({
                name: 'Ledger E2E',
                type: 'character',
                system: { finance: { credits: 0, unis: 0, debt: 500 } }
            });
            await actor.createEmbeddedDocuments('Item', [{ name: 'Debt', type: 'trait', system: { rank: '3' } }]);
            const credBpn = await Item.create({
                name: 'E2E BPN credits',
                type: 'blueprintNews',
                system: { reward: 100, payoutCurrency: 'credits' }
            });
            const unisBpn = await Item.create({
                name: 'E2E BPN unis',
                type: 'blueprintNews',
                system: { reward: 100, payoutCurrency: 'unis' }
            });
            const out = {};
            try {
                await game.sla.ledger.completeBpn(credBpn, [{ actor }]);
                out.afterCredits = { ...actor.system.finance };
                out.completed = credBpn.system.completed;
                await game.sla.ledger.completeBpn(unisBpn, [{ actor }]);
                out.afterUnis = { ...actor.system.finance };
                // 150 unis? we hold 100 unis; buy a 45-unis item and a 30-credit item
                await game.sla.ledger.logPurchase(actor, {
                    amount: 130,
                    currency: 'unis',
                    category: 'gear',
                    description: 'x'
                });
                out.afterShortfall = { ...actor.system.finance };
                const last = actor.system.moneyLedger.at(-1);
                await game.sla.ledger.reverseEntry(actor, last.id);
                out.afterUndo = { ...actor.system.finance };
                out.reversedBy = Boolean(actor.system.moneyLedger.find((e) => e.id === last.id).reversedBy);
                out.types = actor.system.moneyLedger.map((e) => e.type);
                // Out-of-ledger change is recorded
                await actor.update({ 'system.finance.credits': actor.system.finance.credits - 5 });
                out.external = actor.system.moneyLedger.at(-1).type;
                // Sheet
                await actor.sheet.render({ force: true });
                await new Promise((r) => setTimeout(r, 1500));
                out.sheetTab = Boolean(actor.sheet.element.querySelector('[data-tab="ledger"]'));
                out.sheetForm = Boolean(actor.sheet.element.querySelector('.sla-ledger-tab'));
                await actor.sheet.close();
                // Debt trait stays; once nothing is owed the Ledger tab says to remove it
                const small = await Actor.create({
                    name: 'Ledger E2E small debt',
                    type: 'character',
                    system: { finance: { debt: 20 } }
                });
                try {
                    await small.createEmbeddedDocuments('Item', [
                        { name: 'Debt', type: 'trait', system: { rank: '3' } }
                    ]);
                    await game.sla.ledger.addEarning(small, { amount: 100 });
                    out.smallDebt = small.system.finance.debt;
                    out.traitKept = small.items.some((i) => i.name === 'Debt');
                    await small.sheet.render({ force: true });
                    await new Promise((r) => setTimeout(r, 1500));
                    out.debtMessage = Boolean(small.sheet.element.querySelector('.sla-ledger-debt-cleared'));
                    await small.sheet.close();
                } finally {
                    await small.delete();
                }
                // GM window
                game.sla.openGmLedger();
                await new Promise((r) => setTimeout(r, 1500));
                out.gmWindow = Boolean(document.querySelector('#sla-gm-ledger'));
                await foundry.applications.instances.get('sla-gm-ledger')?.close();
            } finally {
                await actor.delete();
                await credBpn.delete();
                await unisBpn.delete();
            }
            return out;
        });
        expect(result.afterCredits).toMatchObject({ credits: 70, debt: 470 });
        expect(result.completed).toBe(true);
        expect(result.afterUnis).toMatchObject({ credits: 70, unis: 100, debt: 470 });
        // 130 unis: 100 held, 30 short -> 3 credits converted to 30 unis
        expect(result.afterShortfall).toMatchObject({ credits: 67, unis: 0 });
        expect(result.afterUndo.unis).toBe(130);
        expect(result.reversedBy).toBe(true);
        expect(result.types).toContain('debt-payment');
        expect(result.types).toContain('convert');
        expect(result.external).toBe('purchase');
        expect(result.sheetTab).toBe(true);
        expect(result.sheetForm).toBe(true);
        expect(result.gmWindow).toBe(true);
        expect(result.smallDebt).toBe(0);
        expect(result.traitKept).toBe(true);
        expect(result.debtMessage).toBe(true);
    });
});
