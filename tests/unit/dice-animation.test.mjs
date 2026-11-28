/**
 * Unit tests for the Dice So Nice argument helper used by Luck rerolls (issue #420).
 * A reroll must be animated only to the people who may see the message it edits.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyDiceSoNiceVisibility,
    getDiceAnimationArgs,
    isRollHiddenFromUser,
    showRollAnimation
} from '../../module/helpers/dice-animation.mjs';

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

describe('isRollHiddenFromUser', () => {
    const gm = { id: 'gm1', isGM: true };
    const roller = { id: 'p1', isGM: false };
    const observer = { id: 'p2', isGM: false };
    const author = { id: 'p1' };

    test('public rolls are hidden from nobody', () => {
        for (const user of [gm, roller, observer]) {
            assert.equal(isRollHiddenFromUser({ blind: false, whisper: [], author }, user), false);
        }
    });

    test('blind: hidden from the non-GM roller and from observers, not from the GM', () => {
        const message = { blind: true, whisper: ['gm1'], author };
        assert.equal(isRollHiddenFromUser(message, roller), true);
        assert.equal(isRollHiddenFromUser(message, observer), true);
        assert.equal(isRollHiddenFromUser(message, gm), false);
    });

    test('GM whisper: the roller still sees their own dice, observers do not', () => {
        const message = { blind: false, whisper: ['gm1'], author };
        assert.equal(isRollHiddenFromUser(message, roller), false);
        assert.equal(isRollHiddenFromUser(message, observer), true);
        assert.equal(isRollHiddenFromUser(message, gm), false);
    });

    test('self: only the roller sees it', () => {
        const message = { blind: false, whisper: ['p1'], author };
        assert.equal(isRollHiddenFromUser(message, roller), false);
        assert.equal(isRollHiddenFromUser(message, observer), true);
        assert.equal(isRollHiddenFromUser(message, gm), true);
    });

    test('a missing message is never hidden', () => {
        assert.equal(isRollHiddenFromUser(null, observer), false);
    });
});

describe('applyDiceSoNiceVisibility', () => {
    const observer = { id: 'p2', isGM: false };
    const hidden = { blind: true, whisper: ['gm1'], author: { id: 'p1' } };
    const deps = (over = {}) => ({
        getMessage: (id) => (id === 'm1' ? hidden : undefined),
        user: observer,
        enabled: true,
        ...over
    });

    test('blinds the animation for a user who may not see the roll', () => {
        const context = { blind: false };
        assert.equal(applyDiceSoNiceVisibility('m1', context, deps()), true);
        assert.equal(context.blind, true);
    });

    test('leaves the animation alone for a user who may see it', () => {
        const context = { blind: false };
        assert.equal(applyDiceSoNiceVisibility('m1', context, deps({ user: { id: 'gm1', isGM: true } })), false);
        assert.equal(context.blind, false);
    });

    test('never un-blinds a roll Dice So Nice already blinded', () => {
        const context = { blind: true };
        applyDiceSoNiceVisibility('m1', context, deps({ user: { id: 'gm1', isGM: true } }));
        assert.equal(context.blind, true);
    });

    test('does nothing when the setting is off, for API rolls without a message, or for unknown messages', () => {
        const off = { blind: false };
        assert.equal(applyDiceSoNiceVisibility('m1', off, deps({ enabled: false })), false);
        assert.equal(off.blind, false);
        const api = { blind: false };
        assert.equal(applyDiceSoNiceVisibility(null, api, deps()), false);
        assert.equal(api.blind, false);
        const unknown = { blind: false };
        assert.equal(applyDiceSoNiceVisibility('nope', unknown, deps()), false);
        assert.equal(unknown.blind, false);
    });
});
