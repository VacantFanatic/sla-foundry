/**
 * Unit tests for the dialog keyboard helpers (no Foundry runtime).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldConfirmOnEnter } from '../../module/helpers/dialog-keyboard.mjs';

const keyEvent = (overrides = {}) => ({
    key: 'Enter',
    isComposing: false,
    shiftKey: false,
    target: { tagName: 'INPUT', type: 'number' },
    ...overrides
});

describe('shouldConfirmOnEnter', () => {
    test('confirms on Enter in a number or text input', () => {
        assert.equal(shouldConfirmOnEnter(keyEvent()), true);
        assert.equal(shouldConfirmOnEnter(keyEvent({ target: { tagName: 'INPUT', type: 'text' } })), true);
    });

    test('ignores other keys', () => {
        assert.equal(shouldConfirmOnEnter(keyEvent({ key: 'a' })), false);
        assert.equal(shouldConfirmOnEnter(keyEvent({ key: 'Escape' })), false);
    });

    test('leaves Enter alone on buttons, selects, textareas and checkboxes/radios', () => {
        for (const target of [
            { tagName: 'BUTTON' },
            { tagName: 'SELECT' },
            { tagName: 'TEXTAREA' },
            { tagName: 'INPUT', type: 'checkbox' },
            { tagName: 'INPUT', type: 'radio' },
            { tagName: 'INPUT', type: 'button' },
            { tagName: 'INPUT', type: 'submit' },
            { tagName: 'A' }
        ]) {
            assert.equal(shouldConfirmOnEnter(keyEvent({ target })), false, JSON.stringify(target));
        }
    });

    test('ignores Enter that commits an IME composition', () => {
        assert.equal(shouldConfirmOnEnter(keyEvent({ isComposing: true })), false);
    });

    test('ignores a held-down Enter so the dialog cannot confirm twice', () => {
        assert.equal(shouldConfirmOnEnter(keyEvent({ repeat: true })), false);
    });

    test('ignores a missing target', () => {
        assert.equal(shouldConfirmOnEnter(keyEvent({ target: null })), false);
    });
});
