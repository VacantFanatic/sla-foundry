/**
 * Notifications (toasts) are localized, consistently worded, and only sent through helpers/notify.mjs.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { notify } from '../../module/helpers/notify.mjs';

const root = new URL('../../', import.meta.url).pathname;
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

const walk = (dir) =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : path.endsWith('.mjs') ? [path] : [];
    });
// Read from the source, not imported: weapon-gates.mjs pulls in modules that need Foundry's globals.
const UNEQUIPPED_WEAPON_LINE_COUNT = Number(
    readFileSync(join(root, 'module/sheets/actor/weapon-gates.mjs'), 'utf8').match(
        /UNEQUIPPED_WEAPON_LINE_COUNT\s*=\s*(\d+)/
    )?.[1]
);
const sources = walk(join(root, 'module')).map((path) => [relative(root, path), readFileSync(path, 'utf8')]);

/** Arguments of the call whose '(' is at `start - 1`, split at top-level commas (strings and brackets respected). */
function callArgs(src, start) {
    const args = [];
    let depth = 0;
    let quote = null;
    let current = '';
    for (let i = start; i < src.length; i++) {
        const c = src[i];
        if (quote) {
            current += c;
            if (c === '\\') current += src[++i];
            else if (c === quote) quote = null;
            continue;
        }
        if (c === "'" || c === '"' || c === '`') {
            quote = c;
            current += c;
        } else if ('([{'.includes(c)) {
            depth++;
            current += c;
        } else if (')]}'.includes(c)) {
            if (depth === 0) return [...args, current.trim()];
            depth--;
            current += c;
        } else if (c === ',' && depth === 0) {
            args.push(current.trim());
            current = '';
        } else current += c;
    }
    return args;
}

const calls = sources.flatMap(([file, src]) =>
    [...src.matchAll(/\bnotify\.(info|warn|error)\(/g)].map((m) => ({
        file,
        level: m[1],
        args: callArgs(src, m.index + m[0].length)
    }))
);

describe('helpers/notify.mjs', () => {
    let shown;
    beforeEach(() => {
        shown = [];
        globalThis.ui = {
            notifications: {
                info: (...a) => shown.push(['info', ...a]),
                warn: (...a) => shown.push(['warn', ...a]),
                error: (...a) => shown.push(['error', ...a])
            }
        };
        globalThis.game = {
            i18n: {
                localize: (k) => `L:${k}`,
                format: (k, d) => `F:${k}:${JSON.stringify(d)}`
            }
        };
    });

    test('localizes a plain key at each level', () => {
        notify.info('K.a');
        notify.warn('K.b');
        notify.error('K.c');
        assert.deepEqual(shown, [
            ['info', 'L:K.a'],
            ['warn', 'L:K.b'],
            ['error', 'L:K.c']
        ]);
    });

    test('formats a key with data, and passes Foundry options through', () => {
        notify.warn('K.d', { name: 'Kade' });
        notify.info('K.e', undefined, { permanent: true });
        assert.deepEqual(shown[0], ['warn', 'F:K.d:{"name":"Kade"}']);
        assert.deepEqual(shown[1], ['info', 'L:K.e', { permanent: true }]);
    });

    test('does nothing (and does not throw) when there is no UI yet', () => {
        globalThis.ui = undefined;
        assert.doesNotThrow(() => notify.warn('K.f'));
        assert.equal(shown.length, 0);
    });
});

describe('every notification in the system', () => {
    test('is sent through notify, never ui.notifications directly', () => {
        for (const [file, src] of sources) {
            if (file.endsWith('helpers/notify.mjs')) continue;
            assert.doesNotMatch(src, /\bui\.notifications\b/, `${file} calls ui.notifications directly`);
        }
    });

    test('uses a language key that exists (literal keys are checked, dynamic ones are covered below)', () => {
        let checked = 0;
        for (const { file, args } of calls) {
            const m = args[0].match(/^(['"])(SLA\.[^'"]+)\1$/);
            if (!m) continue;
            assert.ok(m[2] in en, `${file}: missing key ${m[2]}`);
            checked++;
        }
        assert.ok(checked > 60, `only ${checked} literal keys found; the scan is probably broken`);
    });

    test('dynamic keys resolve: unequipped-weapon lines, clock errors, undo reasons', () => {
        for (let n = 1; n <= UNEQUIPPED_WEAPON_LINE_COUNT; n++)
            assert.ok(en[`SLA.Notify.Unequipped.${n}`], `Unequipped.${n}`);
        assert.equal(
            en[`SLA.Notify.Unequipped.${UNEQUIPPED_WEAPON_LINE_COUNT + 1}`],
            undefined,
            'count is out of step'
        );
        for (const code of [
            'gm-only',
            'invalid-year',
            'invalid-month',
            'invalid-day',
            'invalid-hour',
            'invalid-minute',
            'unreachable-date'
        ]) {
            assert.ok(en[`SLA.GameClock.Error.${code}`], code);
        }
        for (const key of ['NoData', 'ActorDeleted', 'ItemDeleted', 'ValueChanged', 'Generic']) {
            assert.ok(en[`SLA.UndoFailed${key}`], key);
        }
    });

    test('data passed to a message supplies every {placeholder} it uses', () => {
        for (const { file, args } of calls) {
            const m = args[0].match(/^(['"])(SLA\.[^'"]+)\1$/);
            if (!m || !en[m[2]]) continue;
            const placeholders = [...en[m[2]].matchAll(/\{(\w+)\}/g)].map((p) => p[1]);
            if (placeholders.length === 0) continue;
            const data = args[1] ?? '';
            for (const name of placeholders) {
                assert.match(
                    data,
                    new RegExp(`(?:^|[{,\\s])${name}\\s*(?::|,|\\})`),
                    `${file}: ${m[2]} needs {${name}}`
                );
            }
        }
    });
});

describe('notification wording (SLA.Notify.*)', () => {
    const messages = Object.entries(en).filter(([key]) => key.startsWith('SLA.Notify.'));

    test('there are messages to check', () => {
        assert.ok(messages.length > 80);
    });

    test('no "SLA |" prefix, no "see the console", sentence case, ends with a full stop', () => {
        for (const [key, text] of messages) {
            assert.doesNotMatch(text, /^SLA\b/, `${key}: system-name prefix`);
            assert.doesNotMatch(text, /console|F12/i, `${key}: tells the user to open the console`);
            assert.match(text, /^[A-Z“"{]/, `${key}: should start with a capital`);
            assert.match(text, /[.…?]$/, `${key}: should end with a full stop`);
            assert.doesNotMatch(text, /!$/, `${key}: no exclamation marks`);
        }
    });

    test('messages stay short enough for a toast', () => {
        for (const [key, text] of messages) {
            assert.ok(text.length <= 220, `${key}: ${text.length} characters`);
        }
    });

    test('older notification keys follow the same rules', () => {
        for (const key of Object.keys(en).filter((k) => /^SLA\.UndoFailed/.test(k))) {
            assert.doesNotMatch(en[key], /^SLA\b/, key);
        }
    });
});
