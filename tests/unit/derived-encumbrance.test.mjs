/**
 * Unit tests for derived encumbrance helpers (no Foundry runtime).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyResistanceToPv,
    computeArmorPiecePv,
    computeCarriedItemWeight,
    computeEncumbranceState,
    computeEffectiveArmorPv,
    computeShieldPieceBonus
} from '../../module/documents/derived/encumbrance.mjs';

describe('computeCarriedItemWeight', () => {
    test('multiplies weight by quantity', () => {
        const w = computeCarriedItemWeight({ type: 'item', system: { weight: 2, quantity: 3 } });
        assert.equal(w, 6);
    });

    test('destroyed powered armor counts as 6 weight', () => {
        const w = computeCarriedItemWeight({
            type: 'armor',
            system: { weight: 1, quantity: 1, powered: true, resistance: { value: 0, max: 10 } }
        });
        assert.equal(w, 6);
    });

    test('intact powered armor uses nominal weight', () => {
        const w = computeCarriedItemWeight({
            type: 'armor',
            system: { weight: 4, quantity: 1, powered: true, resistance: { value: 5, max: 10 } }
        });
        assert.equal(w, 4);
    });
});

describe('computeEncumbranceState', () => {
    test('max carry is max(8, STR × 3)', () => {
        const s = computeEncumbranceState(0, 2);
        assert.equal(s.max, 8);
        assert.equal(s.penalty, 0);
    });

    test('1 remaining capacity applies -1 DEX and rushing cap 1', () => {
        const s = computeEncumbranceState(11, 4);
        assert.equal(s.max, 12);
        assert.equal(s.penalty, 1);
        assert.equal(s.moveCap, 1);
        assert.equal(s.immobile, false);
    });

    test('0 remaining capacity applies -2 DEX and rushing cap 1', () => {
        const s = computeEncumbranceState(12, 4);
        assert.equal(s.penalty, 2);
        assert.equal(s.moveCap, 1);
    });

    test('over capacity marks immobile', () => {
        const s = computeEncumbranceState(13, 4);
        assert.equal(s.immobile, true);
    });
});

describe('computeEffectiveArmorPv', () => {
    test('returns max of base and equipped armor PV', () => {
        assert.equal(computeEffectiveArmorPv(2, 5), 5);
        assert.equal(computeEffectiveArmorPv(10, 5), 10);
    });
});

describe('computeArmorPiecePv', () => {
    test('no resistance data returns raw PV unchanged', () => {
        assert.equal(computeArmorPiecePv({ pv: 6 }), 6);
    });

    test('resistance at or below 0 zeroes the PV', () => {
        assert.equal(computeArmorPiecePv({ pv: 6, resistance: { value: 0, max: 10 } }), 0);
        assert.equal(computeArmorPiecePv({ pv: 6, resistance: { value: -1, max: 10 } }), 0);
    });

    test('resistance below half max halves PV (floored)', () => {
        assert.equal(computeArmorPiecePv({ pv: 7, resistance: { value: 4, max: 10 } }), 3);
    });

    test('resistance at or above half max leaves PV unchanged', () => {
        assert.equal(computeArmorPiecePv({ pv: 6, resistance: { value: 5, max: 10 } }), 6);
        assert.equal(computeArmorPiecePv({ pv: 6, resistance: { value: 10, max: 10 } }), 6);
    });
});

describe('applyResistanceToPv', () => {
    test('no resistance data returns PV unchanged', () => {
        assert.equal(applyResistanceToPv(6, null), 6);
        assert.equal(applyResistanceToPv(6, undefined), 6);
    });

    test('resistance at or below 0 zeroes the PV', () => {
        assert.equal(applyResistanceToPv(6, { value: 0, max: 10 }), 0);
        assert.equal(applyResistanceToPv(6, { value: -1, max: 10 }), 0);
    });

    test('resistance below half max halves PV (floored)', () => {
        assert.equal(applyResistanceToPv(7, { value: 4, max: 10 }), 3);
    });

    test('resistance at or above half max leaves PV unchanged', () => {
        assert.equal(applyResistanceToPv(6, { value: 5, max: 10 }), 6);
    });
});

// SlaActor extends Foundry's global Actor, which does not exist under node --test. Stub it
// before importing actor.mjs so the real _calculateEncumbrance method can be exercised.
globalThis.Actor ??= class {};
const { SlaActor } = await import('../../module/documents/actor.mjs');

describe('SlaActor#_calculateEncumbrance armor resistance', () => {
    /** Minimal stand-in for the actor's items Collection (values() and filter() only). */
    const fakeActor = (type, items) => ({
        type,
        items: { values: () => items.values(), filter: (fn) => items.filter(fn) }
    });

    test('equipped armor with resistance does not throw when system.armor is missing', () => {
        const armor = {
            type: 'armor',
            system: { equipped: true, pv: 5, weight: 1, quantity: 1, resistance: { value: 10, max: 10 } }
        };
        const system = {};

        assert.doesNotThrow(() =>
            SlaActor.prototype._calculateEncumbrance.call(fakeActor('character', [armor]), system)
        );
        assert.equal(system.armor.pv, 5);
        assert.deepEqual(system.armor.resist, { value: 10, max: 10 });
    });

    test('missing system.armor with no armor items still gets the default', () => {
        const system = {};
        SlaActor.prototype._calculateEncumbrance.call(fakeActor('npc', []), system);
        assert.equal(system.armor.pv, 0);
        assert.equal(system.armor.value, 0);
    });
});

describe('computeShieldPieceBonus', () => {
    test('selects pvMelee for a melee attack', () => {
        const bonus = computeShieldPieceBonus({ pvMelee: 2, pvRanged: 4, resistance: { value: 12, max: 12 } }, 'melee');
        assert.equal(bonus, 2);
    });

    test('selects pvRanged for a ranged attack', () => {
        const bonus = computeShieldPieceBonus(
            { pvMelee: 2, pvRanged: 4, resistance: { value: 12, max: 12 } },
            'ranged'
        );
        assert.equal(bonus, 4);
    });

    test('halves the bonus when resistance is below half max', () => {
        const bonus = computeShieldPieceBonus({ pvMelee: 3, pvRanged: 3, resistance: { value: 5, max: 12 } }, 'melee');
        assert.equal(bonus, 1);
    });

    test('zeroes the bonus when resistance is destroyed', () => {
        const bonus = computeShieldPieceBonus({ pvMelee: 2, pvRanged: 2, resistance: { value: 0, max: 12 } }, 'ranged');
        assert.equal(bonus, 0);
    });

    test('defaults an unset attack-type PV to 0', () => {
        assert.equal(computeShieldPieceBonus({ pvMelee: 2, resistance: { value: 12, max: 12 } }, 'ranged'), 0);
    });
});
