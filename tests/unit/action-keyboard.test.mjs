import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SHEET_ACTION_PARTS,
    SHEET_ACTION_SELECTOR,
    actionFocusKey,
    findActionByFocusKey,
    isActivationKey,
    isNativelyActivatable,
    makeSheetActionsKeyboardOperable
} from '../../module/helpers/action-keyboard.mjs';

/** Minimal element stub: enough surface for the helpers without a DOM. */
function el({ tag = 'A', attrs = {}, matches = [], row = null, text = '' } = {}) {
    const a = new Map(Object.entries(attrs));
    return {
        tagName: tag,
        textContent: text,
        hasAttribute: (n) => a.has(n),
        getAttribute: (n) => (a.has(n) ? a.get(n) : null),
        setAttribute: (n, v) => a.set(n, v),
        matches: (sel) => matches.includes(sel),
        closest: (sel) => (sel === '[data-item-id]' ? row : null),
        attrs: a
    };
}

test('Enter and Space activate; other keys do not', () => {
    assert.equal(isActivationKey('Enter'), true);
    assert.equal(isActivationKey(' '), true);
    assert.equal(isActivationKey('Tab'), false);
    assert.equal(isActivationKey('a'), false);
    assert.equal(isActivationKey('Escape'), false);
});

test('anchors without href need help; buttons and real links do not', () => {
    assert.equal(isNativelyActivatable(el({ tag: 'A' })), false);
    assert.equal(isNativelyActivatable(el({ tag: 'A', attrs: { href: '#' } })), true);
    assert.equal(isNativelyActivatable(el({ tag: 'BUTTON' })), true);
    assert.equal(isNativelyActivatable(el({ tag: 'INPUT' })), true);
    assert.equal(isNativelyActivatable(el({ tag: 'circle' })), false);
});

test('the selector covers every control the sheet click handler acts on', () => {
    for (const cls of [
        '.rollable',
        '.item-edit',
        '.item-delete',
        '.item-create',
        '.item-toggle',
        '.item-stash',
        '.item-reload',
        '.item-roll-damage',
        '.item-use-drug',
        '.item-use-toxicant',
        '.chip-delete',
        '.open-compendium',
        '.condition-toggle',
        '.sla-wound-diagram__slot'
    ]) {
        assert.ok(SHEET_ACTION_SELECTOR.includes(cls), `missing ${cls}`);
    }
    // Derived (read-only) indicators must never be offered as controls.
    assert.match(SHEET_ACTION_SELECTOR, /condition-toggle:not\(\.condition-automatic\)/);
});

test('makeSheetActionsKeyboardOperable adds tabindex/role/label, skips native controls, keeps existing tabindex', () => {
    const plain = el({ attrs: { title: 'Edit item' } });
    const native = el({ tag: 'BUTTON' });
    const slot = el({ tag: 'circle', attrs: { tabindex: '0', role: 'button' } });
    const root = { querySelectorAll: () => [plain, native, slot] };

    const count = makeSheetActionsKeyboardOperable(root);

    assert.equal(count, 2);
    assert.equal(plain.attrs.get('tabindex'), '0');
    assert.equal(plain.attrs.get('role'), 'button');
    assert.equal(plain.attrs.get('aria-label'), 'Edit item');
    assert.equal(plain.attrs.has('data-sla-action'), true);
    assert.equal(native.attrs.has('data-sla-action'), false);
    assert.equal(slot.attrs.get('tabindex'), '0');
    assert.equal(slot.attrs.has('data-sla-action'), true);
});

test('a control that already has a name keeps it', () => {
    const named = el({ attrs: { 'aria-label': 'Roll skill: Brawl', title: 'Roll skill' } });
    makeSheetActionsKeyboardOperable({ querySelectorAll: () => [named] });
    assert.equal(named.attrs.get('aria-label'), 'Roll skill: Brawl');
});

test('focus keys find the same control after a re-render, even among look-alikes', () => {
    const rowA = el({ attrs: { 'data-item-id': 'A' } });
    const rowB = el({ attrs: { 'data-item-id': 'B' } });
    const part = SHEET_ACTION_PARTS.find((p) => p === '.item-delete');
    const delA = el({ matches: [part], row: rowA });
    const delB = el({ matches: [part], row: rowB });
    const key = actionFocusKey(delB);
    assert.equal(key.itemId, 'B');

    const root = { querySelectorAll: (sel) => (sel === part ? [delA, delB] : []) };
    assert.equal(findActionByFocusKey(root, key), delB);
});

test('focus keys distinguish condition toggles by data-condition', () => {
    const part = '.condition-toggle:not(.condition-automatic)';
    const stunned = el({ matches: [part], attrs: { 'data-condition': 'stunned' } });
    const burning = el({ matches: [part], attrs: { 'data-condition': 'burning' } });
    const key = actionFocusKey(burning);
    const root = { querySelectorAll: () => [stunned, burning] };
    assert.equal(findActionByFocusKey(root, key), burning);
});
