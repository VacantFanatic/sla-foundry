/**
 * UI theme: the per-user `uiTheme` setting maps to one class on `document.body`, and Original adds none.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_UI_THEME,
    UI_THEMES,
    UI_THEME_CLASS_PREFIX,
    applyUiTheme,
    normalizeUiTheme,
    uiThemeClass
} from '../../module/helpers/ui-theme.mjs';
import { WORLD_SETTINGS } from '../../module/settings-definitions.mjs';

const fakeBody = () => {
    const names = new Set();
    return {
        names,
        classList: {
            add: (n) => names.add(n),
            remove: (n) => names.delete(n),
            toggle: (n, on) => (on ? names.add(n) : names.delete(n)),
            contains: (n) => names.has(n)
        }
    };
};

test('the themes are Original and New, and Original is the default', () => {
    assert.deepEqual([...UI_THEMES], ['original', 'new']);
    assert.equal(DEFAULT_UI_THEME, 'original');
});

test('the uiTheme setting definition matches the helper', () => {
    const def = WORLD_SETTINGS.find((s) => s.key === 'uiTheme');
    assert.ok(def, 'uiTheme is defined');
    assert.equal(def.scope, 'client');
    assert.equal(def.type, 'choice');
    assert.equal(def.default, DEFAULT_UI_THEME);
    assert.deepEqual(def.choices, [...UI_THEMES]);
});

test('an unknown or missing value falls back to Original', () => {
    assert.equal(normalizeUiTheme('new'), 'new');
    assert.equal(normalizeUiTheme('original'), 'original');
    for (const bad of [undefined, null, '', 'NEW', 'dark', 3, {}]) assert.equal(normalizeUiTheme(bad), 'original');
});

test('Original adds no class; New adds sla-theme-new', () => {
    assert.equal(uiThemeClass('original'), null);
    assert.equal(uiThemeClass('new'), `${UI_THEME_CLASS_PREFIX}new`);
    assert.equal(uiThemeClass('garbage'), null);
});

test('applyUiTheme sets exactly one theme class and removes the previous one', () => {
    const body = fakeBody();
    applyUiTheme(body, 'new');
    assert.deepEqual([...body.names], ['sla-theme-new']);
    applyUiTheme(body, 'original');
    assert.deepEqual([...body.names], []);
    applyUiTheme(body, 'new');
    applyUiTheme(body, 'new');
    assert.deepEqual([...body.names], ['sla-theme-new']);
});

test('applyUiTheme leaves other body classes alone', () => {
    const body = fakeBody();
    body.classList.add('system-sla-industries');
    applyUiTheme(body, 'new');
    applyUiTheme(body, 'original');
    assert.deepEqual([...body.names], ['system-sla-industries']);
});

test('applyUiTheme tolerates a missing body', () => {
    assert.doesNotThrow(() => applyUiTheme(null, 'new'));
});
