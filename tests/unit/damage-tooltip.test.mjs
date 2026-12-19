/**
 * Unit tests for the damage/heal card breakdown (buildDamageTooltip). The card's total is a roll-toggle button,
 * so the breakdown must start collapsed and show the formula, each die, the total before the minimum, and
 * whether the weapon minimum raised it.
 */
import './support/i18n.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDamageTooltip } from '../../module/helpers/dice.mjs';

/** Minimal evaluated Roll shape for a damage formula such as "2d10 - 4". */
function mockDamageRoll({ formula = '2d10 - 4', dice = [7, 3] } = {}) {
    return {
        formula,
        terms: [{ results: dice.map((result) => ({ result })) }, { operator: '-' }, { number: 4 }]
    };
}

describe('damage roll breakdown tooltip', () => {
    test('starts collapsed and shows the formula, each die, and the roll total', () => {
        const html = buildDamageTooltip(mockDamageRoll(), { rawTotal: 6, minDamage: 0 });
        assert.match(html, /^<div class="dice-tooltip is-collapsed">/);
        assert.match(html, /2d10 - 4/);
        assert.match(html, /7, 3/);
        assert.match(html, /Roll total: 6/);
    });

    test('omits the minimum line when the roll was not raised', () => {
        const html = buildDamageTooltip(mockDamageRoll(), { rawTotal: 6, minDamage: 5 });
        assert.doesNotMatch(html, /Raised to minimum/);
    });

    test('shows the raw total and the final value when the minimum raised the roll', () => {
        const html = buildDamageTooltip(mockDamageRoll({ dice: [1, 2] }), { rawTotal: -1, minDamage: 5 });
        assert.match(html, /Roll total: -1/);
        assert.match(html, /Raised to minimum damage 5 \(final 5\)/);
    });

    test('escapes the formula so world text cannot inject markup', () => {
        const html = buildDamageTooltip(mockDamageRoll({ formula: '<b>1d10</b>' }), { rawTotal: 3, minDamage: 0 });
        assert.doesNotMatch(html, /<b>/);
        assert.match(html, /&lt;b&gt;1d10&lt;\/b&gt;/);
    });
});
