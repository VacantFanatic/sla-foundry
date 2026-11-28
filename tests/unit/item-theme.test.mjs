import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyItemTheme, itemThemeClasses } from '../../module/helpers/item-theme.mjs';

test('itemThemeClasses returns the root and per-type theme classes', () => {
    assert.deepEqual(itemThemeClasses('drug'), ['sla-item-root', 'drug-theme']);
    assert.deepEqual(itemThemeClasses(undefined), ['sla-item-root']);
});

test('applyItemTheme puts the classes and type on the surviving content element', () => {
    const added = [];
    const el = { classList: { add: (...c) => added.push(...c) }, dataset: {} };
    applyItemTheme(el, 'weapon');
    assert.deepEqual(added, ['sla-item-root', 'weapon-theme']);
    assert.equal(el.dataset.itemType, 'weapon');
    assert.doesNotThrow(() => applyItemTheme(null, 'weapon'));
});

test('the item sheet applies the theme after every render', () => {
    const src = readFileSync(new URL('../../module/sheets/item-sheet.mjs', import.meta.url), 'utf8');
    assert.match(src, /applyItemTheme\(this\.element\?\.querySelector\?\.\('\.window-content'\), this\.item\?\.type\)/);
});
