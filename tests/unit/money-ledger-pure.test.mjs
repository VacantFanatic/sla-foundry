import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    applyEntries,
    canReverse,
    deleteEntry,
    editEntry,
    recomputeLedger,
    spendingByCategory,
    commitLines,
    creditEquivalent,
    debtPercent,
    debtRankOf,
    debtRepaymentRate,
    effectiveReward,
    entryForExternalChange,
    filterEntries,
    parseDebtRank,
    parseRewardText,
    payoutCandidates,
    planConvert,
    planDebtPayment,
    planEarning,
    planPurchase,
    planReversal
} from '../../module/helpers/money-ledger-pure.mjs';

let n = 0;
const ctx = { now: 1000, id: () => `e${++n}` };

describe('money-ledger-pure', () => {
    it('parses the String rank of the Debt trait', () => {
        assert.equal(parseDebtRank('3'), 3);
        assert.equal(parseDebtRank(2), 2);
        assert.equal(parseDebtRank(''), 0);
        assert.equal(parseDebtRank('x'), 0);
    });

    it('repays 10% per rank by default and honours a configured percentage', () => {
        assert.equal(debtRepaymentRate('1'), 0.1);
        assert.equal(debtRepaymentRate('3'), 0.3);
        assert.equal(debtRepaymentRate('2', 5), 0.1);
    });

    it('parses a leading number from free-text rewards', () => {
        assert.equal(parseRewardText('75c'), 75);
        assert.equal(parseRewardText('1000c upwards'), 1000);
        assert.equal(parseRewardText('[D-NOTICE]'), 0);
    });

    it('credit earnings write an earning line and a debt-payment line', () => {
        const lines = planEarning({ amount: 100, debtRank: 3, ctx });
        assert.deepEqual(
            lines.map((l) => [l.type, l.currency, l.amount]),
            [
                ['earning', 'credits', 100],
                ['debt-payment', 'credits', -30]
            ]
        );
        const res = applyEntries({ credits: 0, unis: 0 }, lines);
        assert.equal(res.credits, 70);
        assert.equal(res.entries[1].balanceAfter, 70);
    });

    it('deducts the percentage from every credit earning, with no balance to run out of', () => {
        // Debt rank 2 = 20%: 75 credits pay 15 and deposit 60 (the screenshot case from #497)
        const lines = planEarning({ amount: 75, debtRank: '2', ctx });
        assert.deepEqual(
            lines.map((l) => [l.type, l.amount]),
            [
                ['earning', 75],
                ['debt-payment', -15]
            ]
        );
        assert.equal(applyEntries({ credits: 0, unis: 0 }, lines).credits, 60);
    });

    it("finds the Debt trait rank among an actor's items", () => {
        const items = [
            { type: 'trait', name: 'Brave', system: { rank: '1' } },
            { type: 'trait', name: ' debt ', system: { rank: '2' } },
            { type: 'skill', name: 'Debt', system: { rank: '4' } }
        ];
        assert.equal(debtRankOf(items), 2);
        assert.equal(debtRankOf([]), 0);
        assert.equal(debtRankOf(undefined), 0);
    });

    it('turns a Debt rank into the 0-30% shown in the Debt field', () => {
        assert.equal(debtPercent(0), 0);
        assert.equal(debtPercent('2'), 20);
        assert.equal(debtPercent(3), 30);
        assert.equal(debtPercent(3, 5), 15);
    });

    it('unis earnings, auto-pay off and no Debt trait skip repayment', () => {
        assert.equal(planEarning({ amount: 100, currency: 'unis', debtRank: 3, ctx }).length, 1);
        assert.equal(planEarning({ amount: 100, debtRank: 3, autoPay: false, ctx }).length, 1);
        assert.equal(planEarning({ amount: 100, debtRank: 0, ctx }).length, 1);
    });

    it('converts at 10 unis = 1 credit in both directions', () => {
        const a = planConvert({ from: 'unis', amount: 50, ctx });
        assert.deepEqual(
            a.map((l) => [l.currency, l.amount]),
            [
                ['unis', -50],
                ['credits', 5]
            ]
        );
        const b = planConvert({ from: 'credits', amount: 2, ctx });
        assert.deepEqual(
            b.map((l) => [l.currency, l.amount]),
            [
                ['credits', -2],
                ['unis', 20]
            ]
        );
        assert.equal(creditEquivalent(25, 'unis'), 2.5);
    });

    it('purchase uses the matching balance with no conversion when affordable', () => {
        const r = planPurchase({ cost: 40, currency: 'credits', credits: 100, unis: 0, ctx });
        assert.deepEqual(
            r.entries.map((l) => l.type),
            ['purchase']
        );
    });

    it('purchase shortfall converts from the other currency, rounded up to a whole credit', () => {
        const r = planPurchase({ cost: 45, currency: 'unis', credits: 10, unis: 0, ctx });
        assert.equal(r.ok, true);
        assert.deepEqual(
            r.entries.map((l) => [l.type, l.currency, l.amount]),
            [
                ['convert', 'credits', -5],
                ['convert', 'unis', 50],
                ['purchase', 'unis', -45]
            ]
        );
        const res = applyEntries({ credits: 10, unis: 0 }, r.entries);
        assert.equal(res.credits, 5);
        assert.equal(res.unis, 5);
    });

    it('credits purchase paid partly from unis rounds the shortfall up', () => {
        const r = planPurchase({ cost: 10, currency: 'credits', credits: 7.5, unis: 100, ctx });
        assert.deepEqual(r.entries.map((l) => [l.currency, l.amount]).slice(0, 2), [
            ['unis', -30],
            ['credits', 3]
        ]);
    });

    it('purchase is blocked when the combined balance is insufficient', () => {
        assert.equal(planPurchase({ cost: 100, currency: 'credits', credits: 5, unis: 20, ctx }).ok, false);
    });

    it('reversal negates the entry, so undoing a deduction gives the credits back', () => {
        const [earn, pay] = planEarning({ amount: 100, debtRank: 1, ctx });
        pay.id = 'p1';
        const rev = planReversal(pay, ctx);
        assert.equal(rev.type, 'reversal');
        assert.equal(rev.amount, 10);
        const res = applyEntries({ credits: 90, unis: 0 }, [rev]);
        assert.equal(res.credits, 100);
        assert.equal(planReversal({ ...earn, reversedBy: 'x' }, ctx), null);
        assert.equal(planReversal(rev, ctx), null);
    });

    it('a manual debt payment is capped by the credits held', () => {
        assert.equal(planDebtPayment({ amount: 100, credits: 30, ctx })[0].amount, -30);
        assert.equal(planDebtPayment({ amount: 10, credits: 0, ctx }).length, 0);
    });

    it('external changes become purchases (drops) or adjustments (rises), never earnings', () => {
        assert.equal(entryForExternalChange({ currency: 'credits', before: 50, after: 20, ctx }).type, 'purchase');
        assert.equal(entryForExternalChange({ currency: 'credits', before: 20, after: 50, ctx }).type, 'adjustment');
        assert.equal(entryForExternalChange({ currency: 'credits', before: 5, after: 5, ctx }), null);
    });

    it('filters by type and currency, newest first', () => {
        const rows = [
            { type: 'earning', currency: 'credits', timestamp: 1 },
            { type: 'purchase', currency: 'unis', timestamp: 3 },
            { type: 'purchase', currency: 'credits', timestamp: 2 }
        ];
        assert.deepEqual(
            filterEntries(rows, { type: 'purchase' }).map((r) => r.timestamp),
            [3, 2]
        );
        assert.equal(filterEntries(rows, { currency: 'credits' }).length, 2);
    });

    it('commitLines appends lines, updates balances and marks reversed entries', () => {
        const lines = planEarning({ amount: 100, debtRank: 1, ctx });
        const first = commitLines({ credits: 0, unis: 0, ledger: [] }, lines);
        assert.equal(first.credits, 90);
        const target = first.ledger[0];
        const rev = planReversal(target, ctx);
        const second = commitLines(first, [rev]);
        assert.equal(second.credits, 0);
        assert.equal(second.ledger[0].reversedBy, rev.id);
        assert.equal(canReverse(second.ledger[0]), false);
        assert.equal(canReverse(second.ledger[1]), true);
    });

    const seed = () => {
        const lines = [
            ...planEarning({ amount: 100, debtRank: 1, ctx }),
            ...planPurchase({ cost: 20, currency: 'credits', credits: 90, unis: 0, category: 'gear', ctx }).entries
        ];
        // Opening balance of 5 credits that predates the ledger.
        return commitLines({ credits: 5, unis: 0, ledger: [] }, lines);
    };

    it('editing an amount shifts the balance by the difference and keeps the opening balance', () => {
        const st = seed();
        assert.equal(st.credits, 75);
        const purchase = st.ledger.find((e) => e.type === 'purchase');
        const res = editEntry(st, purchase.id, { amount: -30, description: 'rifle' });
        assert.equal(res.credits, 65);
        assert.equal(res.ledger.find((e) => e.id === purchase.id).description, 'rifle');
        assert.equal(res.ledger.at(-1).balanceAfter, 65);
    });

    it('deleting a line gives the money back, and takes its reversal with it', () => {
        const st = seed();
        const purchase = st.ledger.find((e) => e.type === 'purchase');
        const afterUndo = commitLines(st, [planReversal(purchase, ctx)]);
        assert.equal(afterUndo.credits, 95);
        const res = deleteEntry(afterUndo, purchase.id);
        assert.equal(
            res.ledger.some((e) => e.type === 'reversal'),
            false
        );
        assert.equal(res.credits, 95); // purchase and its reversal cancel out
        const earning = st.ledger.find((e) => e.type === 'earning');
        const noEarning = deleteEntry(st, earning.id);
        assert.equal(noEarning.credits, 0); // 75 - 100, floored at zero
    });

    it('deleting a deduction line gives the credits back; deleting a reversal frees the original', () => {
        const st = seed();
        const pay = st.ledger.find((e) => e.type === 'debt-payment');
        assert.equal(deleteEntry(st, pay.id).credits, st.credits + 10);
        const earning = st.ledger.find((e) => e.type === 'earning');
        const reversed = commitLines(st, [planReversal(earning, ctx)]);
        const rev = reversed.ledger.find((e) => e.type === 'reversal');
        const freed = deleteEntry(reversed, rev.id);
        assert.equal(freed.ledger.find((e) => e.id === earning.id).reversedBy, '');
    });

    it('locks the amount of undone and reversal lines but still lets the note change', () => {
        const st = seed();
        const earning = st.ledger.find((e) => e.type === 'earning');
        const reversed = commitLines(st, [planReversal(earning, ctx)]);
        const res = editEntry(reversed, earning.id, { amount: 999, description: 'x' });
        assert.equal(res.ledger.find((e) => e.id === earning.id).amount, 100);
        assert.equal(res.ledger.find((e) => e.id === earning.id).description, 'x');
        assert.equal(editEntry(st, 'nope', {}), null);
        assert.equal(recomputeLedger({ credits: 5 }, [], []).credits, 5);
    });

    it('totals spending per category in credit equivalents, ignoring undone purchases', () => {
        const rows = [
            { type: 'purchase', currency: 'credits', amount: -20, category: 'gear' },
            { type: 'purchase', currency: 'unis', amount: -50, category: 'gear' },
            { type: 'purchase', currency: 'credits', amount: -9, category: 'skills', reversedBy: 'r' },
            { type: 'purchase', currency: 'credits', amount: -3, category: 'weird' },
            { type: 'earning', currency: 'credits', amount: 100 }
        ];
        assert.deepEqual(spendingByCategory(rows), [
            { category: 'gear', total: 25 },
            { category: 'other', total: 3 }
        ]);
    });

    it('payout candidates list every character and pre-select the players', () => {
        const rows = payoutCandidates([
            { id: 'c', name: 'Zed' },
            { id: 'a', name: 'Ann', isAssigned: true },
            { id: 'b', name: 'Bob', hasPlayerOwner: true }
        ]);
        assert.deepEqual(
            rows.map((r) => [r.name, r.selected]),
            [
                ['Ann', true],
                ['Bob', true],
                ['Zed', false]
            ]
        );
        assert.deepEqual(payoutCandidates(undefined), []);
    });

    it('a BPN pays its set reward, else the number printed on the card', () => {
        assert.equal(effectiveReward({ reward: 40, creditsReward: '75c' }), 40);
        assert.equal(effectiveReward({ reward: 0, creditsReward: '75c' }), 75);
        assert.equal(effectiveReward({ reward: 0, creditsReward: '[D-NOTICE]' }), 0);
        assert.equal(effectiveReward(undefined), 0);
    });
});
