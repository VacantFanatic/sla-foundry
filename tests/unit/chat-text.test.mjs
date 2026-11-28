/**
 * Text that ends up in chat messages is built through helpers/chat/text.mjs (`t`, `esc`): language keys, never English
 * literals, and every name that came from the world is escaped before it goes into HTML.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { esc, strong, t, tone } from '../../module/helpers/chat/text.mjs';

const root = new URL('../../', import.meta.url).pathname;
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

const walk = (dir) =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : path.endsWith('.mjs') ? [path] : [];
    });
const sources = walk(join(root, 'module')).map((path) => [relative(root, path), readFileSync(path, 'utf8')]);

describe('helpers/chat/text.mjs', () => {
    test('esc neutralises markup in a name', () => {
        assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
        assert.equal(esc(`Kade "The Blade" O'Neil & co`), 'Kade &quot;The Blade&quot; O&#39;Neil &amp; co');
        assert.equal(esc(undefined), '');
        assert.equal(esc(42), '42');
    });

    test('t returns the key when there is no Foundry, and formats when there is', () => {
        const saved = globalThis.game;
        try {
            globalThis.game = undefined;
            assert.equal(t('SLA.Chat.Outcome.Failed'), 'SLA.Chat.Outcome.Failed');
            globalThis.game = { i18n: { localize: (k) => `L:${k}`, format: (k, d) => `F:${k}:${JSON.stringify(d)}` } };
            assert.equal(t('K'), 'L:K');
            assert.equal(t('K', { a: 1 }), 'F:K:{"a":1}');
        } finally {
            globalThis.game = saved;
        }
    });

    test('strong and tone wrap already-escaped text in the shared classes', () => {
        assert.equal(strong('x'), '<strong>x</strong>');
        assert.equal(strong('x', 'danger'), '<strong class="sla-text-danger">x</strong>');
        assert.equal(tone('x', 'warning'), '<span class="sla-text-warning">x</span>');
    });
});

describe('chat text in the modules', () => {
    const calls = sources.flatMap(([file, src]) =>
        [...src.matchAll(/\bt\(\s*(['"])(SLA\.[^'"]+)\1/g)].map((m) => ({ file, key: m[2] }))
    );

    test('every key passed to t() exists in en.json', () => {
        assert.ok(calls.length > 60, `only ${calls.length} t() calls found; the scan is probably broken`);
        for (const { file, key } of calls) assert.ok(key in en, `${file}: missing key ${key}`);
    });

    test('chat note, outcome and flavor assignments hold no English literals', () => {
        const english = /^(['"`])[A-Z][a-z]+[ '+(<]/; // a capitalised word at the start of a literal
        const assignments = [
            /notes\.push\(\s*(['"`][^'"`]*)/,
            /mosEffectText\s*=\s*(['"`][^'"`]*)/,
            /flavorText\s*=\s*(['"`][^'"`]*)/,
            /failureConsequence\s*=\s*(['"`][^'"`]*)/,
            /outcomeText\s*=\s*(['"`][^'"`]*)/
        ];
        for (const [file, src] of sources) {
            for (const pattern of assignments) {
                for (const line of src.split('\n')) {
                    const m = line.match(pattern);
                    if (!m) continue;
                    assert.doesNotMatch(m[1], english, `${file}: English literal in chat text: ${line.trim()}`);
                }
            }
        }
    });

    test('names from the world are escaped before they go into chat HTML', () => {
        const pure = readFileSync(join(root, 'module/helpers/chat/pure.mjs'), 'utf8');
        assert.doesNotMatch(pure, /\$\{targetName\}/, 'targetName is interpolated without esc()');
        assert.match(pure, /esc\(targetName\)/);
        const gates = readFileSync(join(root, 'module/sheets/actor/weapon-gates.mjs'), 'utf8');
        assert.doesNotMatch(gates, /\$\{item\.name\}/, 'item.name is interpolated without esc()');
    });
});
