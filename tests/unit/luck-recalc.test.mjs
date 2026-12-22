/**
 * Luck dialog and difficulty recalculation: the success-die modifier must survive a recalculation, and a typed
 * Luck amount must be a whole number that the actor can pay.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { buildRecalcOptions, clampLuckModifier } from '../../module/helpers/luck-recalc.mjs';

describe('buildRecalcOptions', () => {
    test('keeps the success-die modifier so a Luck spend matches the original card', () => {
        const opts = buildRecalcOptions({ autoSkillSuccesses: 1, successDieModifier: -2 }, 3);
        assert.deepEqual(opts, { luckBonus: 3, autoSkillSuccesses: 1, successDieModifier: -2 });
    });

    test('defaults every option to zero when the card has no flags', () => {
        assert.deepEqual(buildRecalcOptions({}), { luckBonus: 0, autoSkillSuccesses: 0, successDieModifier: 0 });
        assert.deepEqual(buildRecalcOptions(undefined), { luckBonus: 0, autoSkillSuccesses: 0, successDieModifier: 0 });
    });

    test('coerces numeric strings and drops non-numeric values to zero', () => {
        const opts = buildRecalcOptions({ successDieModifier: '2', autoSkillSuccesses: 'x' });
        assert.equal(opts.successDieModifier, 2);
        assert.equal(opts.autoSkillSuccesses, 0);
    });
});

describe('clampLuckModifier', () => {
    test('accepts a whole number from 1 up to the current Luck', () => {
        assert.equal(clampLuckModifier('2', 5), 2);
        assert.equal(clampLuckModifier(3, 5), 3);
        assert.equal(clampLuckModifier(' 4 ', 5), 4);
    });

    test('clamps an amount above the current Luck to the current Luck', () => {
        assert.equal(clampLuckModifier('9', 5), 5);
    });

    test('rejects a negative amount, which would otherwise gain Luck', () => {
        assert.equal(clampLuckModifier('-5', 5), null);
        assert.equal(clampLuckModifier(-1, 5), null);
    });

    test('rejects zero, empty, non-numeric and fractional input', () => {
        assert.equal(clampLuckModifier('0', 5), null);
        assert.equal(clampLuckModifier('', 5), null);
        assert.equal(clampLuckModifier(undefined, 5), null);
        assert.equal(clampLuckModifier('abc', 5), null);
        assert.equal(clampLuckModifier('2.5', 5), null);
        assert.equal(clampLuckModifier('NaN', 5), null);
    });

    test('returns null when the actor has no Luck to spend', () => {
        assert.equal(clampLuckModifier('1', 0), null);
        assert.equal(clampLuckModifier('1', undefined), null);
    });
});
