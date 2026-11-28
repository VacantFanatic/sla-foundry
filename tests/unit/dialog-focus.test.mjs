import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    INITIAL_FOCUS_CONTROLS,
    INITIAL_FOCUS_PRIMARY,
    focusInitialControl,
    pickInitialFocusTarget,
    restoreReturnFocus
} from '../../module/helpers/dialog-keyboard.mjs';

const rootWith = (map) => ({ querySelector: (sel) => map[sel] ?? null });

test('a dialog with a text field starts focus on that field, not on the buttons', () => {
    const field = { name: 'field' };
    const primary = { name: 'primary' };
    const root = rootWith({ [INITIAL_FOCUS_CONTROLS]: field, [INITIAL_FOCUS_PRIMARY]: primary });
    assert.equal(pickInitialFocusTarget(root), field);
});

test('a dialog with no fields starts focus on its primary action', () => {
    const primary = { name: 'primary' };
    assert.equal(pickInitialFocusTarget(rootWith({ [INITIAL_FOCUS_PRIMARY]: primary })), primary);
});

test('a dialog with neither yields no target and does not throw', () => {
    assert.equal(pickInitialFocusTarget(rootWith({})), null);
    assert.doesNotThrow(() => focusInitialControl(rootWith({})));
});

test('checkboxes and disabled controls are not initial targets; primary buttons are enabled ones', () => {
    assert.match(INITIAL_FOCUS_CONTROLS, /:not\(\[type="checkbox"\]\)/);
    assert.match(INITIAL_FOCUS_CONTROLS, /:not\(\[disabled\]\)/);
    assert.match(INITIAL_FOCUS_PRIMARY, /:not\(\[disabled\]\)/);
});

test('focus is only restored to an element that is still in the document', () => {
    let focused = 0;
    restoreReturnFocus({ isConnected: true, focus: () => focused++ });
    restoreReturnFocus({ isConnected: false, focus: () => focused++ });
    restoreReturnFocus(null);
    assert.equal(focused, 1);
});
