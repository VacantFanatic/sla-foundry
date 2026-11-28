/**
 * Guards against a bulk edit silently deleting layout rules (a range replace once removed the whole
 * Status & wounds layout along with the banner it was meant to replace). Each selector below carries
 * layout that no template or other rule provides.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../src/scss/', import.meta.url).pathname;
const all = readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith('.scss'))
    .map((f) => readFileSync(join(root, f), 'utf8'))
    .join('\n');

const REQUIRED = [
    '.sla-sheet .sla-health-row',
    '.sla-sheet .sla-vitals-col',
    '.sla-sheet .sla-wounds-col',
    '.sla-sheet .sla-wounds-row',
    '.sla-sheet .sla-hp-bar__track',
    '.sla-sheet .sla-hp-bar__fill',
    '.sla-sheet .sla-wound-diagram',
    '.sla-sheet .sla-wound-diagram__slot',
    '.sla-sheet .sla-encumbrance-warning'
];

test('layout rules for the Status & wounds panel still exist', () => {
    const missing = REQUIRED.filter((sel) => !all.includes(sel));
    assert.deepEqual(missing, []);
});
