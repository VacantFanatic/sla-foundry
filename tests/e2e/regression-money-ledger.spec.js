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
                system: { finance: { credits: 0, unis: 0 } }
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
                // Sheet: the finance box has a Ledger button; the old tab is gone
                await actor.sheet.render({ force: true });
                await new Promise((r) => setTimeout(r, 1500));
                out.sheetButton = Boolean(actor.sheet.element.querySelector('.ledger-button'));
                out.noTab = !actor.sheet.element.querySelector('[data-tab="ledger"]');
                actor.sheet.element.querySelector('.ledger-button').click();
                await new Promise((r) => setTimeout(r, 1500));
                const win = document.querySelector(`#sla-ledger-${actor.id}`);
                out.gmWindow = Boolean(win);
                out.gmAddForm = Boolean(win?.querySelector('[data-action="addEntry"]'));
                out.gmRows = win?.querySelectorAll('table.xp-ledger tbody tr').length ?? 0;
                // GM CRUD: edit the note, then delete a line and watch balances recalculate
                await game.sla.ledger.logPurchase(actor, {
                    amount: 10,
                    currency: 'unis',
                    category: 'gear',
                    description: 'crud'
                });
                const buy = actor.system.moneyLedger.at(-1);
                await game.sla.ledger.updateEntry(actor, buy.id, { description: 'edited note' });
                out.edited = actor.system.moneyLedger.find((e) => e.id === buy.id).description;
                const before = actor.system.finance.unis;
                await game.sla.ledger.removeEntry(actor, buy.id);
                out.afterDeleteUnis = actor.system.finance.unis - before;
                out.deletedGone = !actor.system.moneyLedger.some((e) => e.id === buy.id);
                await foundry.applications.instances.get(`sla-ledger-${actor.id}`)?.close();
                await actor.sheet.close();
                // Debt rank 2 = 20%: a 75-credit earning deposits 60 and the Debt field shows 20 (not an amount owed)
                const small = await Actor.create({ name: 'Ledger E2E rank 2', type: 'character' });
                try {
                    await small.createEmbeddedDocuments('Item', [
                        { name: 'Debt', type: 'trait', system: { rank: '2' } }
                    ]);
                    await game.sla.ledger.addEarning(small, { amount: 75 });
                    out.rank2Credits = small.system.finance.credits;
                    out.rank2Percent = small.system.finance.debt;
                    out.rank2Lines = small.system.moneyLedger.map((e) => [e.type, e.amount]);
                    game.sla.openLedger(small);
                    await new Promise((r) => setTimeout(r, 1500));
                    out.dialogShowsPercent = (
                        document.querySelector(`#sla-ledger-${small.id}`)?.textContent ?? ''
                    ).includes('20%');
                    await foundry.applications.instances.get(`sla-ledger-${small.id}`)?.close();
                } finally {
                    await small.delete();
                }
            } finally {
                await actor.delete();
                await credBpn.delete();
                await unisBpn.delete();
            }
            return out;
        });
        expect(result.afterCredits).toMatchObject({ credits: 70, debt: 30 }); // Debt rank 3 = 30% deducted
        expect(result.completed).toBe(true);
        expect(result.afterUnis).toMatchObject({ credits: 70, unis: 100, debt: 30 });
        // 130 unis: 100 held, 30 short -> 3 credits converted to 30 unis
        expect(result.afterShortfall).toMatchObject({ credits: 67, unis: 0 });
        expect(result.afterUndo.unis).toBe(130);
        expect(result.reversedBy).toBe(true);
        expect(result.types).toContain('debt-payment');
        expect(result.types).toContain('convert');
        expect(result.external).toBe('purchase');
        expect(result.sheetButton).toBe(true);
        expect(result.noTab).toBe(true);
        expect(result.gmWindow).toBe(true);
        expect(result.gmAddForm).toBe(true);
        expect(result.gmRows).toBeGreaterThan(3);
        expect(result.edited).toBe('edited note');
        expect(result.deletedGone).toBe(true);
        expect(result.afterDeleteUnis).toBe(10); // deleting the 10-unis purchase refunds it
        expect(result.rank2Credits).toBe(60);
        expect(result.rank2Percent).toBe(20);
        expect(result.rank2Lines).toEqual([
            ['earning', 75],
            ['debt-payment', -15]
        ]);
        expect(result.dialogShowsPercent).toBe(true);
    });

    test('a player sees purchase tracking, not the GM controls', async ({ page }) => {
        const out = await page.evaluate(async () => {
            const actor = await Actor.create({
                name: 'Ledger E2E player view',
                type: 'character',
                system: { finance: { credits: 100, unis: 50 } }
            });
            const out = {};
            const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(game.user), 'isGM');
            try {
                await game.sla.ledger.logPurchase(actor, {
                    amount: 20,
                    currency: 'credits',
                    category: 'gear',
                    description: 'kit'
                });
                await game.sla.ledger.logPurchase(actor, {
                    amount: 30,
                    currency: 'unis',
                    category: 'lifestyle',
                    description: 'noodles'
                });
                // Present the GM as a player (the dialog only reads game.user.isGM when rendering)
                Object.defineProperty(game.user, 'isGM', { get: () => false, configurable: true });
                game.sla.openLedger(actor);
                await new Promise((r) => setTimeout(r, 1500));
                const win = document.querySelector(`#sla-ledger-${actor.id}`);
                out.hasPurchaseForm = Boolean(win?.querySelector('[data-action="logPurchase"]'));
                out.noGmForm = !win?.querySelector('[data-action="addEntry"]');
                out.noRowControls = !win?.querySelector('[data-action="deleteRow"], [data-action="editRow"]');
                out.hasConvert = Boolean(win?.querySelector('[data-action="convert"]'));
                out.spending = [...(win?.querySelectorAll('.sla-ledger-spending li') ?? [])].map((li) =>
                    li.textContent.trim()
                );
                out.rowTypes = [...(win?.querySelectorAll('table.xp-ledger tbody .xp-type') ?? [])].map((e) =>
                    e.textContent.trim()
                );
            } finally {
                delete game.user.isGM;
                if (desc) Object.defineProperty(Object.getPrototypeOf(game.user), 'isGM', desc);
                await foundry.applications.instances.get(`sla-ledger-${actor.id}`)?.close();
                await actor.delete();
            }
            return out;
        });
        expect(out.hasPurchaseForm).toBe(true);
        expect(out.noGmForm).toBe(true);
        expect(out.noRowControls).toBe(true);
        expect(out.hasConvert).toBe(true);
        expect(out.spending).toHaveLength(2);
        expect(out.rowTypes).toEqual(['Purchase', 'Purchase']);
    });

    test('the BPN payout dialog lists characters without a player owner and asks before paying twice (#502)', async ({
        page
    }) => {
        const actorId = await page.evaluate(async () => {
            const actor = await Actor.create({ name: 'Ledger E2E payee', type: 'character' });
            const bpn = await Item.create({
                name: 'E2E payout BPN',
                type: 'blueprintNews',
                system: { reward: 50, payoutCurrency: 'unis' }
            });
            window.__e2e = { actorId: actor.id, bpnId: bpn.id };
            await bpn.sheet.render({ force: true });
            await new Promise((r) => setTimeout(r, 1500));
            return actor.id;
        });
        try {
            const clickPay = async () => {
                await page.evaluate(() => {
                    game.items
                        .get(window.__e2e.bpnId)
                        .sheet.element.querySelector('[data-action="completeBpn"]')
                        .click();
                });
            };
            await clickPay();
            const dialog = page
                .locator('dialog.application, .application.dialog')
                .filter({ hasText: 'Pay which characters' });
            await expect(dialog).toBeVisible();
            const box = dialog.locator(`input[name="pay-${actorId}"]`);
            await expect(box).toBeVisible();
            await box.check();
            await dialog.getByRole('button', { name: 'Complete and pay out' }).click();
            await expect(dialog).toHaveCount(0);
            await expect.poll(() => page.evaluate((id) => game.actors.get(id).system.finance.unis, actorId)).toBe(50);

            // Already Completed: confirm first; cancelling pays nothing
            await clickPay();
            const again = page
                .locator('dialog.application, .application.dialog')
                .filter({ hasText: 'Already paid out' });
            await expect(again).toBeVisible();
            await again.getByRole('button', { name: 'No' }).click();
            await expect(again).toHaveCount(0);
            expect(await page.evaluate((id) => game.actors.get(id).system.finance.unis, actorId)).toBe(50);
        } finally {
            await page.evaluate(async () => {
                await game.items.get(window.__e2e.bpnId)?.sheet.close();
                await game.items.get(window.__e2e.bpnId)?.delete();
                await game.actors.get(window.__e2e.actorId)?.delete();
            });
        }
    });
});
