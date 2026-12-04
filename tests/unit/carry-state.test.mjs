import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    CARRY_STATES,
    canDualWield,
    carriesWeight,
    carryStateAfter,
    checkEquipHands,
    dualWieldPenalty,
    handsInUse,
    hasAmbidextrous,
    isNaturalWeapon,
    nextCarryState,
    normalizeCarryState,
    reconcileCarryChanges,
    resolveCarryState,
    validateDualWield,
    weaponHands
} from '../../module/documents/derived/carry-state.mjs';
import { computeCarriedItemWeight } from '../../module/documents/derived/encumbrance.mjs';

const weapon = (id, system = {}, name = id) => ({ id, name, type: 'weapon', system: { skill: 'pistol', ...system } });

describe('carry states', () => {
    it('has the three states', () => {
        assert.deepEqual([...CARRY_STATES], ['owned', 'carried', 'equipped']);
    });

    it('the main control moves Owned -> Carried -> Equipped -> Carried (holstering never leaves it behind)', () => {
        assert.equal(nextCarryState('owned'), 'carried');
        assert.equal(nextCarryState('carried'), 'equipped');
        assert.equal(nextCarryState('equipped'), 'carried');
    });

    it('treats an unknown state as carried', () => {
        assert.equal(normalizeCarryState('nonsense'), 'carried');
        assert.equal(normalizeCarryState(undefined), 'carried');
    });

    it('only Owned items are free of encumbrance', () => {
        assert.equal(carriesWeight('owned'), false);
        assert.equal(carriesWeight('carried'), true);
        assert.equal(carriesWeight('equipped'), true);
        const base = { type: 'item', system: { weight: 3, quantity: 2 } };
        assert.equal(computeCarriedItemWeight({ ...base, system: { ...base.system, carryState: 'owned' } }), 0);
        assert.equal(computeCarriedItemWeight({ ...base, system: { ...base.system, carryState: 'carried' } }), 6);
        assert.equal(computeCarriedItemWeight({ ...base, system: { ...base.system, carryState: 'equipped' } }), 6);
        assert.equal(computeCarriedItemWeight(base), 6);
    });
});

describe('legacy data and reconciliation', () => {
    it('maps equipped true to Equipped and false to Carried (totals unchanged)', () => {
        assert.equal(resolveCarryState({ equipped: true }), 'equipped');
        assert.equal(resolveCarryState({ equipped: false }), 'carried');
        assert.equal(resolveCarryState({}), 'carried');
    });

    it('a document that already has carryState keeps it', () => {
        assert.equal(resolveCarryState({ equipped: true, carryState: 'owned' }), 'owned');
        assert.equal(resolveCarryState({ carryState: 'bogus', equipped: true }), 'equipped');
    });

    it('keeps equipped in step when carryState changes', () => {
        assert.deepEqual(reconcileCarryChanges({ 'system.carryState': 'equipped' }, {}), {
            'system.carryState': 'equipped',
            'system.equipped': true
        });
        assert.deepEqual(reconcileCarryChanges({ system: { carryState: 'owned' } }, { carryState: 'equipped' }), {
            'system.carryState': 'owned',
            'system.equipped': false
        });
    });

    it('derives carryState from a legacy equipped write', () => {
        assert.deepEqual(reconcileCarryChanges({ 'system.equipped': true }, { carryState: 'owned' }), {
            'system.carryState': 'equipped'
        });
        assert.deepEqual(reconcileCarryChanges({ 'system.equipped': false }, { carryState: 'equipped' }), {
            'system.carryState': 'carried'
        });
        // Unequipping an item that was never equipped must not pull an Owned item onto the character.
        assert.deepEqual(reconcileCarryChanges({ 'system.equipped': false }, { carryState: 'owned' }), {
            'system.carryState': 'owned'
        });
    });

    it('a carryState write beats an equipped write in the same update', () => {
        const out = reconcileCarryChanges({ 'system.carryState': 'carried', 'system.equipped': true }, {});
        assert.equal(out['system.equipped'], false);
    });

    it('ignores updates that do not touch carry state', () => {
        assert.deepEqual(reconcileCarryChanges({ name: 'x', 'system.ammo': 3 }, { carryState: 'equipped' }), {});
        assert.equal(carryStateAfter({ name: 'x' }), null);
        assert.equal(carryStateAfter({ 'system.equipped': true }), 'equipped');
        assert.equal(carryStateAfter({ 'system.carryState': 'owned' }), 'owned');
    });
});

describe('hand limit (rulebook: two one-handed weapons or one two-handed weapon)', () => {
    const two = { system: { hands: 2 } };

    it('defaults a weapon to one hand and reads two-handed weapons', () => {
        assert.equal(weaponHands({ system: {} }), 1);
        assert.equal(weaponHands(two), 2);
    });

    it('allows two one-handed weapons, blocks a third', () => {
        const items = [weapon('a', { carryState: 'equipped' }), weapon('b', { carryState: 'carried' })];
        assert.equal(checkEquipHands({ items, candidate: items[1], handLimit: 2 }).allowed, true);
        const full = [weapon('a', { carryState: 'equipped' }), weapon('b', { carryState: 'equipped' }), weapon('c')];
        const r = checkEquipHands({ items: full, candidate: full[2], handLimit: 2 });
        assert.equal(r.allowed, false);
        assert.equal(r.used, 2);
    });

    it('allows one two-handed weapon but not with another weapon', () => {
        const alone = [weapon('rifle', { hands: 2 })];
        assert.equal(checkEquipHands({ items: alone, candidate: alone[0], handLimit: 2 }).allowed, true);
        const withPistol = [weapon('pistol', { carryState: 'equipped' }), weapon('rifle', { hands: 2 })];
        assert.equal(checkEquipHands({ items: withPistol, candidate: withPistol[1], handLimit: 2 }).allowed, false);
        const withRifle = [weapon('rifle', { hands: 2, carryState: 'equipped' }), weapon('pistol')];
        assert.equal(checkEquipHands({ items: withRifle, candidate: withRifle[1], handLimit: 2 }).allowed, false);
    });

    it('does not count the candidate itself (re-equipping an equipped weapon)', () => {
        const items = [weapon('a', { carryState: 'equipped' }), weapon('b', { carryState: 'equipped' })];
        assert.equal(checkEquipHands({ items, candidate: items[0], handLimit: 2 }).allowed, true);
    });

    it('natural weapons never use a hand', () => {
        const punch = { id: 'p', name: 'Punch/Kick', type: 'weapon', system: { carryState: 'equipped' } };
        const claws = weapon('c', { natural: true, carryState: 'equipped' }, 'Tail');
        assert.equal(isNaturalWeapon(punch), true);
        assert.equal(isNaturalWeapon(claws), true);
        const items = [
            punch,
            claws,
            weapon('a', { carryState: 'equipped' }),
            weapon('b', { carryState: 'equipped' }),
            weapon('c2')
        ];
        assert.equal(handsInUse(items), 2);
        assert.equal(checkEquipHands({ items, candidate: punch, handLimit: 0 }).allowed, true);
    });

    it('honours an actor with a different number of hands and falls back to 2', () => {
        const items = [weapon('a', { carryState: 'equipped' }), weapon('b')];
        assert.equal(checkEquipHands({ items, candidate: items[1], handLimit: 1 }).allowed, false);
        assert.equal(checkEquipHands({ items, candidate: items[1], handLimit: 4 }).allowed, true);
        assert.equal(checkEquipHands({ items, candidate: items[1], handLimit: undefined }).allowed, true);
    });

    it('non-weapons never take hands', () => {
        const gear = { id: 'g', type: 'item', system: { carryState: 'equipped' } };
        assert.equal(handsInUse([gear]), 0);
        assert.equal(checkEquipHands({ items: [gear], candidate: gear, handLimit: 0 }).allowed, true);
    });
});

describe('dual wielding (rulebook table: -2 same target, -4 different targets)', () => {
    it('applies -2 / -4, and nothing when not dual wielding', () => {
        assert.equal(dualWieldPenalty('none', false), 0);
        assert.equal(dualWieldPenalty('same', false), -2);
        assert.equal(dualWieldPenalty('different', false), -4);
    });

    it('Ambidextrous reduces the penalty to 0 / -2', () => {
        assert.equal(dualWieldPenalty('same', true), 0);
        assert.equal(dualWieldPenalty('different', true), -2);
        assert.equal(dualWieldPenalty('none', true), 0);
    });

    it('detects the Ambidextrous trait by name only on trait items', () => {
        assert.equal(hasAmbidextrous([{ type: 'trait', name: ' Ambidextrous ' }]), true);
        assert.equal(hasAmbidextrous([{ type: 'skill', name: 'Ambidextrous' }]), false);
        assert.equal(hasAmbidextrous([]), false);
    });

    it('needs two equipped Pistol-skill weapons', () => {
        const a = weapon('a', { carryState: 'equipped' });
        const b = weapon('b', { carryState: 'equipped' });
        assert.equal(canDualWield({ attacker: a, items: [a, b] }), true);
        assert.equal(canDualWield({ attacker: a, items: [a] }), false);
        assert.equal(canDualWield({ attacker: a, items: [a, weapon('b', { carryState: 'carried' })] }), false);
        const knife = weapon('k', { carryState: 'equipped', skill: 'melee' });
        assert.equal(canDualWield({ attacker: a, items: [a, knife] }), false);
        assert.equal(canDualWield({ attacker: knife, items: [a, knife] }), false);
    });

    it('only Pistol-skill weapons, no suppressive fire, no aiming', () => {
        const pistol = weapon('p');
        assert.equal(validateDualWield({ choice: 'same', weapon: pistol }), null);
        assert.equal(validateDualWield({ choice: 'none', weapon: weapon('r', { skill: 'rifle' }) }), null);
        assert.equal(validateDualWield({ choice: 'same', weapon: weapon('r', { skill: 'rifle' }) }), 'notPistol');
        assert.equal(
            validateDualWield({ choice: 'different', weapon: pistol, fireMode: 'suppressive' }),
            'suppressive'
        );
        assert.equal(validateDualWield({ choice: 'same', weapon: pistol, aimSd: 1 }), 'aiming');
        assert.equal(validateDualWield({ choice: 'same', weapon: pistol, aimAuto: 2 }), 'aiming');
    });
});
