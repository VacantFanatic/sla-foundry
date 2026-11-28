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

const targets = [
    ...readdirSync(actorDir)
        .filter((f) => f.endsWith('.hbs'))
        .map((f) => [f, join(actorDir, f)]),
    ...readdirSync(join(actorDir, 'parts'))
        .filter((f) => f.endsWith('.hbs'))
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

test('the stat mode banner row is gone; mode is a screen-reader status plus an Edit-only tag', () => {
    const sheet = readFileSync(join(actorDir, 'actor-sheet-v2.hbs'), 'utf8');
    assert.ok(!sheet.includes('sla-stat-mode-banner'), 'the permanent banner row came back');
    assert.match(sheet, /class="sla-stat-mode-status" role="status"/);
    assert.match(sheet, /\{\{#if \(eq statSheetMode "edit"\)\}\}\s*<span class="sla-stat-mode-tag"/);
    for (const key of [
        'SLA.ActorSheet.ModeTagEdit',
        'SLA.ActorSheet.ModeBannerPlay',
        'SLA.ActorSheet.ModeBannerEdit'
    ]) {
        assert.ok(en[key], `${key} missing from en.json`);
    }
});
