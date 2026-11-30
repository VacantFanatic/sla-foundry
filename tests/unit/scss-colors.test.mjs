/**
 * Colours live in tokens. A raw hex in a stylesheet bypasses the contrast checks and the shared
 * palette, so it is only allowed where colours are defined (the token files) and for pure
 * black / white. Everything else uses `var(--sla-*)`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../src/scss/', import.meta.url).pathname;
const DEFINITION_FILES = new Set([
    'global/_variables.scss',
    'utils/_variables.scss',
    'utils/_colors.scss',
    'sheets/item/_tokens.scss'
]);
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
const ALLOWED = new Set(['#000', '#000000', '#fff', '#ffffff']);

test('no raw hex colours outside the token files', () => {
    const offenders = [];
    const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.scss'));
    for (const file of files) {
        if (DEFINITION_FILES.has(file.replaceAll('\\', '/'))) continue;
        const lines = readFileSync(join(root, file), 'utf8').split('\n');
        let inBlockComment = false;
        lines.forEach((line, i) => {
            const trimmed = line.trim();
            if (inBlockComment) {
                if (trimmed.includes('*/')) inBlockComment = false;
                return;
            }
            if (trimmed.startsWith('/*') && !trimmed.includes('*/')) inBlockComment = true;
            if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
            if (/^(--[\w-]+|\$[\w-]+):/.test(trimmed)) return; // token / Sass variable definition
            for (const m of line.matchAll(HEX)) {
                if (!ALLOWED.has(m[0].toLowerCase())) offenders.push(`${file}:${i + 1} ${m[0]}`);
            }
        });
    }
    assert.deepEqual(offenders, []);
});

test('no literal rgba() of the accent orange outside the token files', () => {
    // A tint written as rgba(208, 94, 26, a) ignores the theme (the New theme sets --sla-accent-rgb instead).
    const offenders = [];
    const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.scss'));
    for (const file of files) {
        const name = file.replaceAll('\\', '/');
        if (DEFINITION_FILES.has(name)) continue;
        readFileSync(join(root, file), 'utf8')
            .split('\n')
            .forEach((line, i) => {
                if (/rgba?\(\s*208\s*,\s*94\s*,\s*26\b/.test(line)) offenders.push(`${name}:${i + 1}`);
            });
    }
    assert.deepEqual(offenders, [], 'use rgba(var(--sla-accent-rgb), alpha) so the tint follows the theme');
});
