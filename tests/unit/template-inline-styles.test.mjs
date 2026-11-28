/**
 * Templates must not carry inline styles: they bypass the tokens, the contrast rules and the
 * dark/orange theme. The only allowed exception is a style whose value is computed at render
 * time (a gauge width), recognisable by a Handlebars expression inside the attribute.
 * Also: every partial in templates/ must be rendered somewhere, so dead markup cannot rot unnoticed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const templatesDir = join(root, 'templates');
const files = readdirSync(templatesDir, { recursive: true }).filter((f) => f.endsWith('.hbs'));

test('templates have no static inline styles', () => {
    const offenders = [];
    for (const file of files) {
        const src = readFileSync(join(templatesDir, file), 'utf8');
        for (const m of src.matchAll(/\sstyle="([^"]*)"/g)) {
            if (!m[1].includes('{{')) offenders.push(`${file}: style="${m[1]}"`);
        }
    }
    assert.deepEqual(offenders, []);
});

test('every template is referenced by code or another template', () => {
    const code = [
        ...readdirSync(join(root, 'module'), { recursive: true })
            .filter((f) => f.endsWith('.mjs'))
            .map((f) => readFileSync(join(root, 'module', f), 'utf8')),
        ...files.map((f) => readFileSync(join(templatesDir, f), 'utf8'))
    ].join('\n');
    const orphans = files.filter((f) => !code.includes(`templates/${f}`));
    assert.deepEqual(orphans, []);
});
