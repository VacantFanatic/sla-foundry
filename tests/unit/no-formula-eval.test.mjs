/**
 * Source scan: module code must never evaluate strings as code, and must not write Roll's private
 * `_total`. Formula text is item data a player can edit, and a GM's client re-renders it, so an
 * eval-style evaluator is a cross-user code-execution path. Use `resolveStaticFormula` for static
 * formulas and `new Roll(...)` for dice.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const moduleDir = join(root, 'module');

/**
 * Reassigning Roll's private total is allowed only at the Luck dialog's reroll sites. Core's public `Roll.fromTerms`
 * rejects a roll that mixes evaluated and unevaluated terms, which the Luck "+ amount" term creates, so that path
 * keeps the private write. The weapon ROF path uses `rollWithRecomputedTotal` (dice.mjs) instead.
 */
const ROLL_TOTAL_WRITE_ALLOWLIST = new Set(['module/apps/luck-dialog.mjs']);

function listModuleFiles(dir) {
    return readdirSync(dir, { recursive: true })
        .filter((f) => f.endsWith('.mjs') || f.endsWith('.js'))
        .map((f) => join(dir, f));
}

/** Drops line and block comments so prose that mentions a banned pattern does not trip the scan. */
function stripComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

const files = listModuleFiles(moduleDir).map((abs) => ({
    rel: relative(root, abs).split('\\').join('/'),
    src: stripComments(readFileSync(abs, 'utf8'))
}));

describe('module code never evaluates strings as code', () => {
    test('no Function constructor or eval call appears in module/', () => {
        const pattern = /\bnew\s+Function\s*\(|(?<![\w.])Function\s*\(|(?<![\w.])eval\s*\(/;
        const hits = files.filter((f) => pattern.test(f.src)).map((f) => f.rel);
        assert.deepEqual(hits, [], `string-evaluation found in: ${hits.join(', ')}`);
    });
});

describe('module code does not write Roll private totals outside the known reroll sites', () => {
    test('roll._total is only reassigned in the allowlisted reroll files', () => {
        const pattern = /\._total\s*=(?!=)/;
        const hits = files
            .filter((f) => pattern.test(f.src) && !ROLL_TOTAL_WRITE_ALLOWLIST.has(f.rel))
            .map((f) => f.rel);
        assert.deepEqual(hits, [], `unexpected roll._total write in: ${hits.join(', ')}`);
    });
});
