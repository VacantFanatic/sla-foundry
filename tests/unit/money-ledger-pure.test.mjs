import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    applyEntries,
    canReverse,
    commitLines,
    creditEquivalent,
    debtRepaymentRate,
    entryForExternalChange,
    filterEntries,
    isDebtCleared,
    parseDebtRank,
    parseRewardText,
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
        const lines = planEarning({ amount: 100, debtRank: 3, debt: 500, ctx });
        assert.deepEqual(
            lines.map((l) => [l.type, l.currency, l.amount]),
            [
                ['earning', 'credits', 100],
                ['debt-payment', 'credits', -30]
            ]
        );
        const res = applyEntries({ credits: 0, unis: 0, debt: 500 }, lines);
        assert.equal(res.credits, 70);
        assert.equal(res.debt, 470);
        assert.equal(res.entries[1].balanceAfter, 70);
    });

    it('never repays more than is owed, and nothing when debt is 0', () => {
        assert.equal(planEarning({ amount: 100, debtRank: 3, debt: 12, ctx })[1].amount, -12);
        assert.equal(planEarning({ amount: 100, debtRank: 3, debt: 0, ctx }).length, 1);
    });

    it('unis earnings, auto-pay off and no Debt trait skip repayment', () => {
        assert.equal(planEarning({ amount: 100, currency: 'unis', debtRank: 3, debt: 500, ctx }).length, 1);
        assert.equal(planEarning({ amount: 100, debtRank: 3, debt: 500, autoPay: false, ctx }).length, 1);
        assert.equal(planEarning({ amount: 100, debtRank: 0, debt: 500, ctx }).length, 1);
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
        const res = applyEntries({ credits: 10, unis: 0, debt: 0 }, r.entries);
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

    it('reversal negates the entry and restores debt for debt payments', () => {
        const [earn, pay] = planEarning({ amount: 100, debtRank: 1, debt: 50, ctx });
        pay.id = 'p1';
        const rev = planReversal(pay, ctx);
        assert.equal(rev.type, 'reversal');
        assert.equal(rev.amount, 10);
        const res = applyEntries({ credits: 90, unis: 0, debt: 40 }, [rev]);
        assert.equal(res.debt, 50);
        assert.equal(res.credits, 100);
        assert.equal(planReversal({ ...earn, reversedBy: 'x' }, ctx), null);
        assert.equal(planReversal(rev, ctx), null);
    });

    it('manual debt payment is capped by credits and debt', () => {
        assert.equal(planDebtPayment({ amount: 100, credits: 30, debt: 50, ctx })[0].amount, -30);
        assert.equal(planDebtPayment({ amount: 10, credits: 30, debt: 0, ctx }).length, 0);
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
        const lines = planEarning({ amount: 100, debtRank: 1, debt: 50, ctx });
        const first = commitLines({ credits: 0, unis: 0, debt: 50, ledger: [] }, lines);
        assert.equal(first.credits, 90);
        assert.equal(first.debt, 40);
        const target = first.ledger[0];
        const rev = planReversal(target, ctx);
        const second = commitLines(first, [rev]);
        assert.equal(second.credits, 0);
        assert.equal(second.ledger[0].reversedBy, rev.id);
        assert.equal(canReverse(second.ledger[0]), false);
        assert.equal(canReverse(second.ledger[1]), true);
    });

    it('flags a Debt trait with nothing owed, and nothing else', () => {
        assert.equal(isDebtCleared({ debtRank: '3', debt: 0 }), true);
        assert.equal(isDebtCleared({ debtRank: '3', debt: 10 }), false);
        assert.equal(isDebtCleared({ debtRank: 0, debt: 0 }), false);
    });
});
