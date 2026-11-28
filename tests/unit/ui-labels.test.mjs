/**
 * User-facing labels in module code must be language keys, not English literals: window titles,
 * sheet-registration labels and inventory group headings can never be translated otherwise.
 * Stored data (fire-mode labels saved on weapons, migrations) and bare stat abbreviations are exempt.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const moduleDir = join(root, 'module');
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

// Fire-mode labels are persisted on items, tab labels are resolved from SLA.SheetTab.* at render.
const EXEMPT_FILES = new Set(['data/natural-weapons.mjs', 'migration/pure.mjs']);
const LITERAL = /\b(title|label):\s*'([^'$]+)'/g;

const files = readdirSync(moduleDir, { recursive: true }).filter((f) => f.endsWith('.mjs') && !EXEMPT_FILES.has(f));

test('no English literals in title/label positions', () => {
    const offenders = [];
    for (const file of files) {
        const src = readFileSync(join(moduleDir, file), 'utf8');
        for (const m of src.matchAll(LITERAL)) {
            const value = m[2];
            if (value.startsWith('SLA.')) continue;
            if (/^[A-Z]{2,5}$/.test(value)) continue; // stat abbreviation
            if (/^(Single|Burst|Full Auto)$/.test(value)) continue; // stored fire modes
            offenders.push(`${file}: ${m[1]}: '${value}'`);
        }
    }
    assert.deepEqual(offenders, []);
});

test('every SLA.* key used as a title/label exists in en.json', () => {
    const missing = [];
    for (const file of files) {
        const src = readFileSync(join(moduleDir, file), 'utf8');
        for (const m of src.matchAll(LITERAL)) {
            if (m[2].startsWith('SLA.') && !(m[2] in en)) missing.push(`${file}: ${m[2]}`);
        }
        for (const m of src.matchAll(/\bt\('(SLA\.[\w.]+)'/g)) {
            if (!(m[1] in en)) missing.push(`${file}: ${m[1]}`);
        }
    }
    assert.deepEqual(missing, []);
});
