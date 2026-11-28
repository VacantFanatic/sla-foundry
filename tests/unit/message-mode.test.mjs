/**
 * Unit tests for the chat message-mode helpers every roll goes through (issue #420).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    evaluateRoll,
    getMessageMode,
    postRollMessage,
    resolveMessageMode
} from '../../module/helpers/message-mode.mjs';

const MODES = { public: {}, gm: {}, blind: {}, self: {}, ic: {} };

describe('resolveMessageMode', () => {
    test('keeps a valid requested mode', () => {
        assert.equal(resolveMessageMode('blind', MODES, 'public'), 'blind');
    });

    test('falls back when nothing is requested', () => {
        assert.equal(resolveMessageMode(undefined, MODES, 'gm'), 'gm');
        assert.equal(resolveMessageMode('', MODES, 'gm'), 'gm');
    });

    test('rejects an unknown mode instead of passing it to Foundry', () => {
        assert.equal(resolveMessageMode('shout', MODES, 'public'), 'public');
    });

    test('does not treat inherited object keys as modes', () => {
        assert.equal(resolveMessageMode('toString', MODES, 'public'), 'public');
    });
});

describe('getMessageMode', () => {
    test('public message', () => {
        assert.equal(getMessageMode({ blind: false, whisper: [] }), 'public');
    });

    test('blind message', () => {
        assert.equal(getMessageMode({ blind: true, whisper: ['gm1'] }), 'blind');
    });

    test('GM whisper', () => {
        assert.equal(getMessageMode({ blind: false, whisper: ['gm1'], author: { id: 'p1' } }), 'gm');
    });

    test('whisper to only the author is a self roll', () => {
        assert.equal(getMessageMode({ blind: false, whisper: ['p1'], author: { id: 'p1' } }), 'self');
    });

    test('a GM author whispering to the GM list of one is self', () => {
        assert.equal(getMessageMode({ blind: false, whisper: ['gm1'], author: { id: 'gm1' } }), 'self');
    });

    test('whisper to the author plus others is a GM/private roll', () => {
        assert.equal(getMessageMode({ blind: false, whisper: ['p1', 'gm1'], author: { id: 'p1' } }), 'gm');
    });

    test('missing message is public', () => {
        assert.equal(getMessageMode(null), 'public');
        assert.equal(getMessageMode(undefined), 'public');
    });
});

describe('evaluateRoll', () => {
    const fakeRoll = () => {
        const calls = [];
        return { calls, evaluate: async (opts) => calls.push(opts) };
    };

    test('blind rolls are not interactive', async () => {
        const roll = fakeRoll();
        await evaluateRoll(roll, 'blind');
        assert.deepEqual(roll.calls, [{ allowInteractive: false }]);
    });

    test('every other mode stays interactive', async () => {
        for (const mode of ['public', 'gm', 'self', 'ic']) {
            const roll = fakeRoll();
            await evaluateRoll(roll, mode);
            assert.deepEqual(roll.calls, [{ allowInteractive: true }], mode);
        }
    });
});

describe('postRollMessage', () => {
    test('forwards the data and mode to toMessage and returns the message', async () => {
        const calls = [];
        const message = { id: 'm1' };
        const roll = {
            toMessage: async (...args) => {
                calls.push(args);
                return message;
            }
        };
        const data = { content: 'x' };
        assert.equal(await postRollMessage(roll, data, { messageMode: 'gm' }), message);
        assert.deepEqual(calls, [[data, { messageMode: 'gm' }]]);
    });
});
