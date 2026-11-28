/**
 * Actor sheet labels must be localizable and programmatically named:
 *  - no hard-coded visible English in the templates (it can never be translated);
 *  - every <input> has a name a screen reader can announce (aria-label, a wrapping <label>,
 *    or a `for`/`id` pair), because most sheet labels sit next to, not around, their inputs;
 *  - every localization key the templates use exists in en.json.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const actorDir = join(root, 'templates/actor');
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

// Legacy partials no sheet renders (only preloaded in helpers/templates.mjs).
const LEGACY = new Set(['bio-traits-tab.hbs', 'traits.hbs', 'ebb.hbs', 'ebb-drop-zone.hbs']);
const targets = [
    ...readdirSync(actorDir)
        .filter((f) => f.endsWith('.hbs'))
        .map((f) => [f, join(actorDir, f)]),
    ...readdirSync(join(actorDir, 'parts'))
        .filter((f) => f.endsWith('.hbs') && !LEGACY.has(f))
        .map((f) => [`parts/${f}`, join(actorDir, 'parts', f)])
];

const stripTemplateSyntax = (src) =>
    src
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '')
        .replace(/\{\{![\s\S]*?\}\}/g, '')
        .replace(/\{\{\{?[\s\S]*?\}?\}\}/g, '');

/** Visible text nodes (letters only) left after removing tags and template expressions. */
function hardcodedText(src) {
    const html = stripTemplateSyntax(src);
    return [...html.matchAll(/>([^<>]+)</g)]
        .map((m) => m[1].replace(/&[a-z]+;/gi, ' ').trim())
        .filter((t) => /[A-Za-z]{2,}/.test(t));
}

for (const [file, path] of targets) {
    const src = readFileSync(path, 'utf8');

    test(`${file}: no hard-coded visible text`, () => {
        assert.deepEqual(hardcodedText(src), []);
    });

    test(`${file}: placeholders, titles and aria-labels are localized`, () => {
        const html = stripTemplateSyntax(src.replace(/\{\{[^}]*\}\}/g, 'X'));
        const literal = [...html.matchAll(/\s(?:placeholder|title|aria-label)="([^"]*[A-Za-z]{2,}[^"]*)"/g)]
            .map((m) => m[1])
            .filter((v) => v !== 'X' && !/^(?:X\s*)+$/.test(v));
        assert.deepEqual(literal, []);
    });

    test(`${file}: every input has an accessible name`, () => {
        const inputs = [...src.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
        for (const tag of inputs) {
            if (/type="(?:hidden|checkbox)"/.test(tag)) continue; // checkboxes sit inside their <label>
            assert.match(tag, /aria-label=|aria-labelledby=|\sid=|type="hidden"/, `${file}: ${tag.slice(0, 100)}`);
        }
    });

    test(`${file}: localization keys exist in en.json`, () => {
        const keys = [...src.matchAll(/localize\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
        for (const key of keys) assert.ok(key in en, `${file} uses missing key ${key}`);
    });
}
