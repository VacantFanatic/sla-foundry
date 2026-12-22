/**
 * Source scan: module code never assigns interpolated text to `innerHTML`. World names (tokens, actors,
 * items) are player-controlled, so a template literal with `${...}` set as HTML is a stored XSS path.
 * Build labels with `textContent`, `createTextNode` or `replaceChildren` instead.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const moduleDir = join(root, 'module');

/** Drops block and line comments so prose that mentions the pattern does not trip the scan. */
function stripComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

const files = readdirSync(moduleDir, { recursive: true })
    .filter((f) => f.endsWith('.mjs') || f.endsWith('.js'))
    .map((f) => join(moduleDir, f))
    .map((abs) => ({
        rel: relative(root, abs).split('\\').join('/'),
        src: stripComments(readFileSync(abs, 'utf8'))
    }));

describe('module code never assigns interpolated text to innerHTML', () => {
    test('no innerHTML assignment uses a template literal with a ${...} interpolation', () => {
        const pattern = /innerHTML\s*\+?=\s*`[^`]*\$\{/;
        const hits = files.filter((f) => pattern.test(f.src)).map((f) => f.rel);
        assert.deepEqual(hits, [], `interpolated innerHTML found in: ${hits.join(', ')}`);
    });
});
