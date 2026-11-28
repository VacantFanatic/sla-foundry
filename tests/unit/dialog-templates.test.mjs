/**
 * Dialog templates are styled by src/scss/components/_dialog.scss and localized through lang/en.json.
 * They must not use inline styles or hard-coded visible English, every form control needs an accessible
 * name (a wrapping <label>, a for/id pair, or aria-label), and every localization key must exist.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const dir = join(root, 'templates/dialogs');
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));
const files = readdirSync(dir).filter((f) => f.endsWith('.hbs'));

const strip = (src) =>
    src
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/\{\{\{?[\s\S]*?\}?\}\}/g, '');

for (const file of files) {
    const src = readFileSync(join(dir, file), 'utf8');

    test(`${file}: no inline styles`, () => {
        assert.doesNotMatch(src, /\sstyle\s*=/i);
    });

    test(`${file}: no hard-coded visible text`, () => {
        const text = [...strip(src).matchAll(/>([^<>]+)</g)]
            .map((m) => m[1].replace(/&[a-z]+;/gi, ' ').trim())
            .filter((t) => /[A-Za-z]{2,}/.test(t));
        assert.deepEqual(text, []);
    });

    test(`${file}: localization keys exist in en.json`, () => {
        for (const [, key] of src.matchAll(/localize\s+['"]([^'"]+)['"]/g)) {
            assert.ok(key in en, `${file} uses missing key ${key}`);
        }
    });

    test(`${file}: every input and select is labelled`, () => {
        // Remove each <label>…</label> block that wraps a control, then every remaining control needs its own name.
        const withoutWrapped = src.replace(/<label\b[^>]*>[\s\S]*?<\/label>/g, (block) =>
            /<(?:input|select)\b/.test(block) ? '' : block
        );
        const controls = [...withoutWrapped.matchAll(/<(?:input|select)\b[^>]*>/g)].map((m) => m[0]);
        for (const tag of controls) {
            if (/type="hidden"/.test(tag)) continue;
            assert.match(tag, /aria-label=|aria-labelledby=|\sid=/, `${file}: ${tag.slice(0, 90)}`);
        }
    });

    test(`${file}: buttons declare type="button"`, () => {
        for (const [tag] of src.matchAll(/<button\b[^>]*>/g)) {
            assert.match(tag, /type="button"/, `${file}: ${tag.slice(0, 80)}`);
        }
    });
}
