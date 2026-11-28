/**
 * Actor sheet icons are icon-only by design (to avoid clutter), so each must be decorative to
 * assistive tech (`aria-hidden`) while its parent control carries the accessible name, and the
 * equipped state must differ by glyph (filled check vs hollow circle), not only by colour.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(new URL('../../', import.meta.url).pathname, 'templates/actor/parts');
// Legacy partials no sheet renders (only preloaded in helpers/templates.mjs); ignore them here.
const LEGACY = new Set(['bio-traits-tab.hbs', 'traits.hbs', 'ebb.hbs', 'ebb-drop-zone.hbs']);
const files = readdirSync(dir).filter((f) => f.endsWith('.hbs') && !LEGACY.has(f));

const sheetDir = join(new URL('../../', import.meta.url).pathname, 'templates/actor');
const sheetTemplates = readdirSync(sheetDir).filter((f) => f.endsWith('.hbs'));
const targets = [...files.map((f) => [f, join(dir, f)]), ...sheetTemplates.map((f) => [f, join(sheetDir, f)])];

for (const [file, path] of targets) {
    const src = readFileSync(path, 'utf8');
    test(`${file}: every Font Awesome icon is aria-hidden`, () => {
        const icons = [...src.matchAll(/<i\s+class="[^"]*\bfa[srb]?\s[^"]*"[^>]*>/g)].map((m) => m[0]);
        for (const tag of icons) assert.match(tag, /aria-hidden="true"/, `${file}: ${tag}`);
    });

    test(`${file}: every icon-only roll/edit/delete anchor has an accessible name`, () => {
        const anchors = [
            ...src.matchAll(
                /<a\s[^>]*class="[^"]*\b(?:rollable|item-edit|item-delete|item-create)\b[^"]*"[^>]*>\s*<i\b/g
            )
        ].map((m) => m[0]);
        for (const tag of anchors) assert.match(tag, /aria-label=/, `${file}: ${tag.slice(0, 90)}`);
    });
}

test('equipped state differs by glyph, not just colour', () => {
    for (const file of ['combat-loadout.hbs', 'inventory-tab.hbs']) {
        const src = readFileSync(join(dir, file), 'utf8');
        assert.match(src, /fa-check-circle sla-combat-equipped/, file);
        assert.match(src, /far fa-circle sla-combat-unequipped/, file);
    }
});

test('weapon-type glyph is not the Attack action glyph', () => {
    const src = readFileSync(join(dir, 'combat-loadout.hbs'), 'utf8');
    assert.match(src, /fa-gun sla-combat-weapon-icon/);
    assert.doesNotMatch(src, /fa-crosshairs sla-combat-weapon-icon/);
});
