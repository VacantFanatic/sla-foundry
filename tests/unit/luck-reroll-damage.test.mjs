/**
 * Unit tests for damage gating when Luck re-rolls rebuild a chat card.
 *
 * Spec: a plain skill check (no attack flags) must never gain damage or a
 * DAMAGE button from a Luck reroll. Only weapon/attack cards may.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { resolveRerollDamage } from '../../module/helpers/luck-reroll-damage.mjs';

describe('resolveRerollDamage', () => {
    test('plain skill check gets no damage from MOS after a reroll', () => {
        const flags = { itemName: 'PISTOL', baseModifier: 0 };
        const out = resolveRerollDamage(flags, 1);
        assert.equal(out.totalMod, 0);
        assert.equal(out.formula, '0');
    });

    test('plain skill check ignores a stored damageMod', () => {
        const flags = { itemName: 'LANGUAGE', damageMod: 3 };
        const out = resolveRerollDamage(flags, 2);
        assert.equal(out.formula, '0');
    });

    test('weapon attack keeps base damage and MOS bonus', () => {
        const flags = { isWeapon: true, damageBase: '2d10', damageMod: 1 };
        const out = resolveRerollDamage(flags, 1);
        assert.equal(out.formula, '2d10 + 2');
    });

    test('explosive or Ebb damage card keeps its base damage', () => {
        const flags = { isEbb: true, damageBase: '4' };
        const out = resolveRerollDamage(flags, 1);
        assert.equal(out.formula, '4 + 1');
    });

    test('weapon attack with no damage bonus stays at base', () => {
        const flags = { isWeapon: true, damageBase: '3' };
        const out = resolveRerollDamage(flags, 0);
        assert.equal(out.formula, '3');
    });
});
