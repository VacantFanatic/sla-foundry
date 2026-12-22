/**
 * Unit tests for the static (dice-free) damage formula resolver.
 *
 * Formula text is item data a player can edit, so the resolver must never run it as code. These
 * tests pin the arithmetic it accepts and prove that code-shaped input is rejected without running.
 */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { isDiceFormula, resolveDamageDisplay, resolveStaticFormula } from '../../module/helpers/static-formula.mjs';

const sentinel = '__slaStaticFormulaRanPayload';

describe('isDiceFormula', () => {
    test('detects dice notation', () => {
        assert.equal(isDiceFormula('1d6'), true);
        assert.equal(isDiceFormula('2d4+1'), true);
        assert.equal(isDiceFormula('d6'), true);
        assert.equal(isDiceFormula('(1d8)*2'), true);
    });

    test('does not treat a variable containing the letter d as dice', () => {
        assert.equal(isDiceFormula('@dmgMod'), false);
        assert.equal(isDiceFormula('@adValue'), false);
        assert.equal(isDiceFormula('@stats.d10'), false);
    });

    test('does not treat a static number as dice', () => {
        assert.equal(isDiceFormula('12'), false);
        assert.equal(isDiceFormula('@str + 2'), false);
    });
});

describe('resolveStaticFormula', () => {
    before(() => {
        globalThis.Roll = {
            replaceFormulaData: (formula, data) =>
                formula.replace(/@([\w.]+)/g, (_match, path) =>
                    String(path.split('.').reduce((o, k) => o?.[k], data) ?? 0)
                )
        };
    });
    after(() => {
        delete globalThis.Roll;
        delete globalThis[sentinel];
    });

    test('evaluates arithmetic with precedence and parentheses', () => {
        assert.equal(resolveStaticFormula('2 + 3 * 4', {}), 14);
        assert.equal(resolveStaticFormula('(2 + 3) * 4', {}), 20);
        assert.equal(resolveStaticFormula('10 - 4 - 3', {}), 3);
        assert.equal(resolveStaticFormula('8 / 2 / 2', {}), 2);
    });

    test('handles unary signs', () => {
        assert.equal(resolveStaticFormula('-3 + 5', {}), 2);
        assert.equal(resolveStaticFormula('+4', {}), 4);
    });

    test('substitutes roll data before evaluating', () => {
        assert.equal(resolveStaticFormula('@str + 2', { str: 5 }), 7);
        assert.equal(resolveStaticFormula('@stats.str * 2', { stats: { str: 3 } }), 6);
    });

    test('rounds the result to a whole number', () => {
        assert.equal(resolveStaticFormula('7 / 2', {}), 4);
    });

    test('returns null for division by zero and for empty input', () => {
        assert.equal(resolveStaticFormula('1 / 0', {}), null);
        assert.equal(resolveStaticFormula('', {}), null);
    });

    test('returns null for any text outside the arithmetic grammar', () => {
        assert.equal(resolveStaticFormula('2 ** 3', {}), null);
        assert.equal(resolveStaticFormula('5 % 2', {}), null);
        assert.equal(resolveStaticFormula('(2 + 3', {}), null);
        assert.equal(resolveStaticFormula('2 3', {}), null);
        assert.equal(resolveStaticFormula('abc', {}), null);
    });

    test('never runs code-shaped formula text', () => {
        const payloads = [
            `1);globalThis.${sentinel}=true;(`,
            `1+globalThis.${sentinel}=true`,
            `process.exit(1)`,
            `constructor.constructor("globalThis.${sentinel}=true")()`
        ];
        for (const payload of payloads) {
            assert.equal(resolveStaticFormula(payload, {}), null, `payload should be rejected: ${payload}`);
        }
        assert.equal(globalThis[sentinel], undefined);
    });

    test('a malicious payload in a variable value is rejected, not executed', () => {
        const data = { evil: `1);globalThis.${sentinel}=true;(` };
        assert.equal(resolveStaticFormula('@evil', data), null);
        assert.equal(globalThis[sentinel], undefined);
    });
});

describe('resolveDamageDisplay', () => {
    before(() => {
        globalThis.Roll = {
            replaceFormulaData: (formula, data) =>
                formula.replace(/@([\w.]+)/g, (_match, path) =>
                    String(path.split('.').reduce((o, k) => o?.[k], data) ?? 0)
                )
        };
    });
    after(() => {
        delete globalThis.Roll;
    });

    const actor = (data) => ({ getRollData: () => data });

    test('shows dice formulas as written', () => {
        assert.equal(resolveDamageDisplay('1d6+1', actor({}), 3), '1d6+1');
    });

    test('resolves a static formula with a variable that contains the letter d', () => {
        assert.equal(resolveDamageDisplay('@dmgMod + 1', actor({ dmgMod: 4 }), 0), '5');
        assert.equal(resolveDamageDisplay('@adValue', actor({ adValue: 6 }), 0), '6');
    });

    test('raises a resolved static formula to the weapon minimum', () => {
        assert.equal(resolveDamageDisplay('@str', actor({ str: 1 }), 3), '3');
    });

    test('returns the formula unresolved when it cannot be evaluated', () => {
        assert.equal(resolveDamageDisplay('@str ** 2', actor({ str: 2 }), 0), '@str ** 2');
    });

    test('shows zero for an empty or zero formula', () => {
        assert.equal(resolveDamageDisplay('0', actor({}), 0), '0');
        assert.equal(resolveDamageDisplay('', actor({}), 0), '0');
    });
});
