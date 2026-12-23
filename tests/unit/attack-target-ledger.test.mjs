/**
 * The GM-written record of each attack card's targets (helpers/chat/attack-target-ledger.mjs). Pure functions only;
 * the create hook and setting are exercised through the real settings in the two-client spec.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_LEDGER_ENTRIES,
    recordAttackTargets,
    recordedTargetsFor
} from '../../module/helpers/chat/attack-target-ledger.mjs';

describe('recordAttackTargets', () => {
    test('records a card with its targets and leaves the input ledger untouched', () => {
        const before = { a: ['Actor.x'] };
        const after = recordAttackTargets(before, 'msg1', ['Actor.y']);
        assert.deepEqual(after, { a: ['Actor.x'], msg1: ['Actor.y'] });
        assert.deepEqual(before, { a: ['Actor.x'] });
    });

    test('does not record a card without a valid target list', () => {
        const ledger = { a: ['Actor.x'] };
        assert.equal(recordAttackTargets(ledger, 'msg1', []), ledger);
        assert.equal(recordAttackTargets(ledger, 'msg1', undefined), ledger);
        assert.equal(recordAttackTargets(ledger, 'msg1', [42]), ledger);
        assert.equal(recordAttackTargets(ledger, '', ['Actor.y']), ledger);
    });

    test('keeps only the newest MAX_LEDGER_ENTRIES cards', () => {
        let ledger = {};
        for (let i = 0; i < MAX_LEDGER_ENTRIES + 5; i++) ledger = recordAttackTargets(ledger, `m${i}`, [`Actor.${i}`]);
        assert.equal(Object.keys(ledger).length, MAX_LEDGER_ENTRIES);
        assert.equal(recordedTargetsFor(ledger, 'm0'), null);
        assert.deepEqual(recordedTargetsFor(ledger, `m${MAX_LEDGER_ENTRIES + 4}`), [`Actor.${MAX_LEDGER_ENTRIES + 4}`]);
    });
});

describe('recordedTargetsFor', () => {
    test('returns the recorded targets, or null for an unknown or empty record', () => {
        assert.deepEqual(recordedTargetsFor({ msg1: ['Actor.y'] }, 'msg1'), ['Actor.y']);
        assert.equal(recordedTargetsFor({}, 'msg1'), null);
        assert.equal(recordedTargetsFor({ msg1: [] }, 'msg1'), null);
        assert.equal(recordedTargetsFor(undefined, 'msg1'), null);
    });
});
