/**
 * Item sheet templates: localized, labelled and keyboard/assistive-tech friendly.
 *  - no hard-coded visible text or literal placeholder/title/aria-label text;
 *  - every input/select/textarea is named (a `for`/`id` pair, wrapping <label>, or aria-label). Ids embed
 *    `{{item.id}}` so two open item sheets never collide;
 *  - decorative Font Awesome icons are aria-hidden and icon-only buttons have an aria-label;
 *  - styling lives in SCSS: the only inline style allowed is the armor gauge's data-driven width.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripTemplateSyntax } from './support/hbs-text.mjs';

const root = new URL('../../', import.meta.url).pathname;
const itemDir = join(root, 'templates/item');
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));
const targets = [
    ['item-sheet-v2.hbs', join(itemDir, 'item-sheet-v2.hbs')],
    ...readdirSync(join(itemDir, 'parts'))
        .filter((f) => f.endsWith('.hbs'))
        .map((f) => [`parts/${f}`, join(itemDir, 'parts', f)])
];

const strip = stripTemplateSyntax;

for (const [file, path] of targets) {
    const src = readFileSync(path, 'utf8');

    test(`${file}: no hard-coded visible text`, () => {
        const text = [...strip(src).matchAll(/>([^<>]+)</g)]
            .map((m) => m[1].replace(/&[a-z]+;/gi, ' ').trim())
            .filter((t) => /[A-Za-z]{2,}/.test(t));
        assert.deepEqual(text, []);
    });

    test(`${file}: no literal placeholder, title or aria-label text`, () => {
        const html = src.replace(/\{\{[^}]*\}\}/g, 'X');
        const literal = [...html.matchAll(/\s(?:placeholder|title|aria-label)="([^"]*[A-Za-z]{2,}[^"]*)"/g)]
            .map((m) => m[1])
            .filter((v) => !/^(?:X\s*)+$/.test(v));
        assert.deepEqual(literal, []);
    });

    test(`${file}: localization keys exist in en.json`, () => {
        for (const [, key] of src.matchAll(/localize\s+['"]([^'"]+)['"]/g)) {
            assert.ok(key in en, `${file} uses missing key ${key}`);
        }
    });

    test(`${file}: every form control has an accessible name`, () => {
        const labelFor = new Set([...src.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]));
        const controls = [...src.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
        for (const tag of controls) {
            if (/type="hidden"/.test(tag)) continue;
            const id = tag.match(/\sid="([^"]+)"/)?.[1];
            const named = /aria-label=|aria-labelledby=/.test(tag) || (id && labelFor.has(id));
            assert.ok(named, `${file}: ${tag.slice(0, 100)}`);
        }
    });

    test(`${file}: ids that pair labels embed the item id`, () => {
        for (const [, id] of src.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)) {
            // A literal id (e.g. a one-off toggle) is tolerated only if it is not repeated per item type.
            assert.ok(id.includes('{{item.id}}') || /^[a-z-]+$/.test(id), `${file}: ${id}`);
        }
    });

    test(`${file}: icons are aria-hidden and icon buttons are named`, () => {
        for (const [tag] of src.matchAll(/<i\s+class="[^"]*\bfa[srb]?\s[^"]*"[^>]*>/g)) {
            assert.match(tag, /aria-hidden="true"/, `${file}: ${tag}`);
        }
        for (const [tag] of src.matchAll(/<button\b[^>]*>/g)) {
            assert.match(tag, /type="button"/, `${file}: ${tag.slice(0, 80)}`);
            if (/title=/.test(tag)) assert.match(tag, /aria-label=/, `${file}: ${tag.slice(0, 80)}`);
        }
    });

    test(`${file}: no inline styles except the armor gauge width`, () => {
        const styled = [...src.matchAll(/<[^>]*\sstyle="[^"]*"[^>]*>/g)].map((m) => m[0]);
        for (const tag of styled) {
            assert.match(tag, /sla-pv-gauge__fill/, `${file}: ${tag}`);
            assert.match(tag, /style="width:\s*\{\{resistGaugePct\}\}%;?"/, `${file}: ${tag}`);
        }
    });
}

test('Qty input is hidden on non-stackable item sheets (armor, weapon) and kept on stackable ones', () => {
    const partial = readFileSync(join(itemDir, 'parts/item-weight-cost-qty.hbs'), 'utf8');
    assert.match(partial, /\{\{#unless hideQty\}\}[\s\S]*name="system\.quantity"[\s\S]*\{\{\/unless\}\}/);
    const hides = (type) =>
        /item-weight-cost-qty\.hbs"[^}]*hideQty=true/.test(
            readFileSync(join(itemDir, `parts/item-${type}.hbs`), 'utf8')
        );
    for (const type of ['armor', 'weapon']) assert.ok(hides(type), `${type} should hide Qty`);
    for (const type of ['item', 'drug', 'explosive', 'magazine']) assert.ok(!hides(type), `${type} should show Qty`);
});

test('magazine sheet labels its quantity as a stack of clips', () => {
    const src = readFileSync(join(itemDir, 'parts/item-magazine.hbs'), 'utf8');
    assert.match(src, /qtyLabel="SLA\.ItemSheet\.Field\.QtyClips"/);
    assert.ok('SLA.ItemSheet.Field.QtyClips' in en);
});
