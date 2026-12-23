/**
 * Toasts render their text as HTML, so values from the world (actor, item and token names) must be escaped before
 * they are formatted into a message. Literal wording and numbers are left alone.
 */
import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { notify, escapeValues } from '../../module/helpers/notify.mjs';

describe('escapeValues', () => {
    test('escapes markup in string values and keeps other values as they are', () => {
        assert.deepEqual(escapeValues({ name: '<img src="x">&', n: 3, flag: true }), {
            name: '&lt;img src=&quot;x&quot;&gt;&amp;',
            n: 3,
            flag: true
        });
    });
});

describe('notify sends escaped text to the toast', () => {
    let sent;
    beforeEach(() => {
        sent = [];
        globalThis.ui = { notifications: { info: (text) => sent.push(text) } };
        globalThis.game = {
            i18n: {
                localize: (key) => key,
                format: (key, data) => `${key}: ${data.name}`
            }
        };
    });
    afterEach(() => {
        delete globalThis.ui;
        delete globalThis.game;
    });

    test('a world-derived name with markup reaches the toast as text', () => {
        notify.info('SLA.Notify.Probe', { name: '<b onmouseover="x">Probe</b>' });
        assert.deepEqual(sent, ['SLA.Notify.Probe: &lt;b onmouseover=&quot;x&quot;&gt;Probe&lt;/b&gt;']);
    });
});
