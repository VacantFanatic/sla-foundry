/**
 * A template can only include a partial (`{{> "systems/sla-industries/templates/..."}}`) if that partial was registered
 * up front: `preloadHandlebarsTemplates` in module/helpers/templates.mjs. Otherwise the sheet fails to render with
 * "Failed to render Application" and no hint of the cause (this happened when the vitals strip was added).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const templatesDir = join(root, 'templates');
const preloadSource = readFileSync(join(root, 'module/helpers/templates.mjs'), 'utf8');

test('every partial a template includes is in the preload list', () => {
    const missing = [];
    const files = readdirSync(templatesDir, { recursive: true }).filter((f) => f.endsWith('.hbs'));
    for (const file of files) {
        const src = readFileSync(join(templatesDir, file), 'utf8');
        for (const m of src.matchAll(/\{\{>\s*"(systems\/sla-industries\/templates\/[^"]+)"/g)) {
            if (!preloadSource.includes(`'${m[1]}'`)) missing.push(`${file} includes ${m[1]}`);
        }
    }
    assert.deepEqual([...new Set(missing)], []);
});
