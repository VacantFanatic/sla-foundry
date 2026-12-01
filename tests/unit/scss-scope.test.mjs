/**
 * Rules for generic elements and classes Foundry itself uses (select, .form-group, .rollable, the ProseMirror toolbar,
 * .sheet-header/-tabs/-body) restyled Foundry's own windows because they were written without a scope. They go under
 * `$sla-scope` (utils/_variables.scss), a :where() list that adds no specificity.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../src/scss/', import.meta.url).pathname;
// A selector that starts a rule at column 0 and names one of these without a scope in front of it
const GENERIC =
    /^(select\b|\.form-group\b|\.rollable\b|\.prosemirror-menu\b|\.editor\b|\.editor-edit\b|\.sheet-(?:header|tabs|body)(?![\w-]|\.single-view))/;

test('generic selectors that Foundry also uses are scoped to the system UI', () => {
    const offenders = [];
    for (const file of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.scss'))) {
        readFileSync(join(root, file), 'utf8')
            .split('\n')
            .forEach((line, i) => {
                const selector = line.replace(/,\s*$/, '').replace(/\s*\{\s*$/, '');
                if (GENERIC.test(selector)) offenders.push(`${file}:${i + 1} ${line.trim()}`);
            });
    }
    assert.deepEqual(offenders, [], 'put these under #{$sla-scope} (see utils/_variables.scss)');
});
