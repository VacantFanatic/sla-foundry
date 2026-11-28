/**
 * Unit tests for the chat message-mode helpers every roll goes through (issue #420).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyBlindToggle,
    buildVisibilityChoices,
    evaluateRoll,
    getMessageMode,
    getVisibilityBadge,
    planStatSkillRoll,
    postRollMessage,
    resolveMessageMode,
    shouldShowBlindPlaceholder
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

describe('buildVisibilityChoices', () => {
    const modes = {
        public: { label: 'CHAT.Public' },
        gm: { label: 'CHAT.GM' },
        blind: { label: 'CHAT.Blind' },
        self: { label: 'CHAT.Self' },
        ic: { label: 'CHAT.IC' }
    };
    const localize = (key) => `L(${key})`;

    test('lists every mode except Public as Character', () => {
        const values = buildVisibilityChoices(modes, localize, 'public').map((c) => c.value);
        assert.deepEqual(values, ['public', 'gm', 'blind', 'self']);
    });

    test('localizes labels and marks only the selected mode', () => {
        const choices = buildVisibilityChoices(modes, localize, 'blind');
        assert.equal(choices[2].label, 'L(CHAT.Blind)');
        assert.deepEqual(
            choices.map((c) => c.selected),
            [false, false, true, false]
        );
    });

    test('falls back to the key when a mode has no label', () => {
        const [choice] = buildVisibilityChoices({ public: {} }, localize, 'public');
        assert.equal(choice.label, 'public');
    });

    test('a selected mode that is hidden selects nothing', () => {
        const choices = buildVisibilityChoices(modes, localize, 'ic');
        assert.ok(choices.every((c) => !c.selected));
    });
});

describe('applyBlindToggle', () => {
    test('an explicit mode always wins', () => {
        assert.equal(applyBlindToggle('gm', true), 'gm');
    });

    test('the toggle makes an unspecified roll blind', () => {
        assert.equal(applyBlindToggle(undefined, true), 'blind');
    });

    test('with the toggle off nothing changes', () => {
        assert.equal(applyBlindToggle(undefined, false), undefined);
    });
});

describe('planStatSkillRoll', () => {
    const base = { altKey: false, shiftKey: false, askSetting: true, blindToggle: false };

    test('a plain click asks', () => {
        assert.deepEqual(planStatSkillRoll(base), { prompt: true, messageMode: undefined });
    });

    test('alt-click rolls blind without asking', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, altKey: true }), { prompt: false, messageMode: 'blind' });
    });

    test('shift-click skips the prompt and uses the default', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, shiftKey: true }), { prompt: false, messageMode: undefined });
    });

    test('alt beats shift', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, altKey: true, shiftKey: true }), {
            prompt: false,
            messageMode: 'blind'
        });
    });

    test('the setting off never asks', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, askSetting: false }), { prompt: false, messageMode: undefined });
    });

    test('the blind toggle never asks and rolls blind', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, blindToggle: true }), { prompt: false, messageMode: 'blind' });
    });

    test('no event (hotbar) never asks', () => {
        assert.deepEqual(planStatSkillRoll({ ...base, hasEvent: false }), { prompt: false, messageMode: undefined });
    });
});

describe('getVisibilityBadge', () => {
    const gm = { isGM: true, id: 'gm1' };
    const player = { isGM: false, id: 'p1' };

    test('GMs see the mode on non-public cards', () => {
        assert.equal(getVisibilityBadge({ blind: true, whisper: ['gm1'] }, gm), 'blind');
        assert.equal(getVisibilityBadge({ blind: false, whisper: ['gm1', 'gm2'], author: { id: 'p1' } }, gm), 'gm');
        assert.equal(getVisibilityBadge({ blind: false, whisper: ['p1'], author: { id: 'p1' } }, gm), 'self');
    });

    test('public cards get no badge', () => {
        assert.equal(getVisibilityBadge({ blind: false, whisper: [] }, gm), null);
    });

    test('players never get a badge', () => {
        assert.equal(getVisibilityBadge({ blind: true, whisper: ['gm1'] }, player), null);
    });
});

describe('shouldShowBlindPlaceholder', () => {
    test('shown to the non-GM author of a blind message', () => {
        const message = { blind: true, author: { id: 'p1' } };
        assert.equal(shouldShowBlindPlaceholder(message, { id: 'p1', isGM: false }), true);
    });

    test('not shown to the GM, other users, or for other modes', () => {
        const message = { blind: true, author: { id: 'p1' } };
        assert.equal(shouldShowBlindPlaceholder(message, { id: 'gm1', isGM: true }), false);
        assert.equal(shouldShowBlindPlaceholder(message, { id: 'p2', isGM: false }), false);
        assert.equal(shouldShowBlindPlaceholder({ blind: false, author: { id: 'p1' } }, { id: 'p1' }), false);
    });
});
