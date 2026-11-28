/**
 * Unit tests for the Dice So Nice argument helper used by Luck rerolls (issue #420).
 * A reroll must be animated only to the people who may see the message it edits.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getDiceAnimationArgs, showRollAnimation } from '../../module/helpers/dice-animation.mjs';

const gmUser = { id: 'gm1', isGM: true };
const player = { id: 'p1', isGM: false };

describe('getDiceAnimationArgs', () => {
    test('public message: everyone sees it, nothing is blind', () => {
        assert.deepEqual(getDiceAnimationArgs({ whisper: [], blind: false }, player), { whisper: null, blind: false });
    });

    test('whispered message: only the recipients see it', () => {
        assert.deepEqual(getDiceAnimationArgs({ whisper: ['gm1'], blind: false }, player), {
            whisper: ['gm1'],
            blind: false
        });
    });

    test('blind message is blind for a non-GM roller', () => {
        assert.deepEqual(getDiceAnimationArgs({ whisper: ['gm1'], blind: true }, player), {
            whisper: ['gm1'],
            blind: true
        });
    });

    test('blind message is not blind for the GM', () => {
        assert.deepEqual(getDiceAnimationArgs({ whisper: ['gm1'], blind: true }, gmUser), {
            whisper: ['gm1'],
            blind: false
        });
    });

    test('missing message falls back to public', () => {
        assert.deepEqual(getDiceAnimationArgs(null, player), { whisper: null, blind: false });
    });
});

describe('showRollAnimation', () => {
    test('is a no-op without Dice So Nice', async () => {
        assert.equal(await showRollAnimation({}, { whisper: [], blind: false }, player, undefined), false);
    });

    test('passes whisper and blind through to showForRoll', async () => {
        const calls = [];
        const dice3d = { showForRoll: async (...args) => calls.push(args) };
        const roll = { id: 'r' };
        await showRollAnimation(roll, { whisper: ['gm1'], blind: true, id: 'm1' }, player, dice3d);
        assert.deepEqual(calls, [[roll, player, true, ['gm1'], true, 'm1']]);
    });
});
