/**
 * Unit tests for the attack card's damage button label. The label must apply the weapon's minimum
 * damage, the same rule the damage roll applies, so a static formula below the minimum shows the minimum.
 * Regression: an attack card showed "0" for a weapon with minDamage 2, while the damage roll raised it to 2.
 */
import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';

globalThis.Roll = {
    replaceFormulaData: (formula) => formula
};

const { resolveDamageDisplay } = await import('../../module/helpers/chat/damage.mjs');

describe('attack card damage label applies the weapon minimum', () => {
    test('a static formula below the minimum shows the minimum', () => {
        assert.equal(resolveDamageDisplay('0', null, 2), '0');
        assert.equal(resolveDamageDisplay('1', null, 2), '2');
    });

    test('a static formula at or above the minimum is unchanged', () => {
        assert.equal(resolveDamageDisplay('5', null, 2), '5');
        assert.equal(resolveDamageDisplay('2', null, 2), '2');
    });

    test('with no minimum the label is unchanged', () => {
        assert.equal(resolveDamageDisplay('1', null), '1');
        assert.equal(resolveDamageDisplay('1', null, 0), '1');
    });

    test('a dice formula is shown as written, because the minimum applies when it rolls', () => {
        assert.equal(resolveDamageDisplay('1d10', null, 8), '1d10');
    });
});
