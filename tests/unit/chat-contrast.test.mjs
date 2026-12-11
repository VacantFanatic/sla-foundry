/**
 * Chat card text contrast (WCAG 2.2 AA: 4.5:1 for normal text) in both UI themes, checked on the compiled stylesheet
 * that Foundry serves. Token values are read from the compiled `:root` and `body.sla-theme-new` blocks, so a theme
 * override resolves the way the browser resolves it. Heading and total text uses the lightened `--sla-*-text` token
 * for each outcome, never the frame colour (`--sla-chat-accent`), which is for borders only.
 *
 * The render-based check (real templates in the live chat log) is tests/e2e/regression-chat-contrast.spec.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as sass from 'sass';

const root = new URL('../../', import.meta.url).pathname;
const css = sass.compile(join(root, 'src/scss/sla-industries.scss'), { style: 'expanded' }).css;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function declsOf(body) {
    const out = {};
    for (const m of body.matchAll(/([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
    return out;
}

/** Declarations of every top-level block whose selector is exactly `selector`, merged in source order. */
function blockDecls(selector) {
    const out = {};
    for (const m of css.matchAll(new RegExp(`^${escapeRe(selector)} \\{([^}]*)\\}`, 'gm'))) {
        Object.assign(out, declsOf(m[1]));
    }
    return out;
}

/** Declarations of the first rule whose selector is exactly `selector`. */
function ruleDecls(selector) {
    const m = css.match(new RegExp(`^${escapeRe(selector)} \\{([^}]*)\\}`, 'm'));
    assert.ok(m, `no compiled rule for ${selector}`);
    return declsOf(m[1]);
}

/** Declarations of a multi-line selector list, found by its first line. */
function selectorListDecls(firstLine) {
    const m = css.match(new RegExp(`^${escapeRe(firstLine)}[^{]*\\{([^}]*)\\}`, 'm'));
    assert.ok(m, `no compiled rule starting with ${firstLine}`);
    return declsOf(m[1]);
}

function tokensFor(theme) {
    const base = blockDecls(':root');
    return theme === 'new' ? { ...base, ...blockDecls('body.sla-theme-new') } : base;
}

/** Resolve a token to its literal value, following var() references. */
function resolveToken(name, tokens) {
    const v = tokens[name];
    assert.ok(v, `token ${name} is not defined`);
    const ref = v.match(/^var\((--[\w-]+)\)$/);
    return ref ? resolveToken(ref[1], tokens) : v;
}

function parseColour(value) {
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const full = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
        return { rgb: [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)), a: 1 };
    }
    const rgba = value.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
    assert.ok(rgba, `unsupported colour value: ${value}`);
    return { rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])], a: Number(rgba[4]) };
}

/** Source-over composite of a translucent layer on an opaque colour. */
function composite(top, bottom) {
    return { rgb: top.rgb.map((c, i) => c * top.a + bottom.rgb[i] * (1 - top.a)), a: 1 };
}

function luminance({ rgb }) {
    const [r, g, b] = rgb.map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg, bg) {
    const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
}

/** The surface a card's text sits on in each theme, and the translucent result box inside the card. */
function surfacesFor(theme, tokens) {
    const cardValue =
        theme === 'new'
            ? resolveToken('--sla-bg-panel', tokens)
            : selectorListDecls('.chat-log .chat-message .sla-chat-card,').background;
    const card = parseColour(cardValue);
    const resultLayer = parseColour(ruleDecls('.sla-chat-card .sla-chat-result').background);
    return { card, result: composite(resultLayer, card) };
}

// Outcome state -> the text token its heading and total must use. The bare card is the accent.
const STATE_TEXT = [
    { state: 'default', selector: '.sla-chat-card', token: '--sla-accent-text' },
    { state: 'is-success', selector: '.sla-chat-card.is-success', token: '--sla-success' },
    { state: 'is-fail', selector: '.sla-chat-card.is-fail', token: '--sla-danger-text' },
    { state: 'is-warn', selector: '.sla-chat-card.is-warn', token: '--sla-warning' },
    { state: 'is-heal', selector: '.sla-chat-card.is-heal', token: '--sla-heal-text' }
];

test('heading and roll total text read the outcome text token, not the frame colour', () => {
    assert.equal(ruleDecls('.sla-chat-card h3').color, 'var(--sla-chat-accent-text)');
    assert.equal(ruleDecls('.sla-chat-card .roll-toggle').color, 'var(--sla-chat-accent-text)');
    assert.equal(ruleDecls('.sla-chat-card.reload-action .reload-depleted').color, 'var(--sla-danger-text)');
});

for (const theme of ['original', 'new']) {
    test(`chat card text clears 4.5:1 on its surface in the ${theme} theme`, () => {
        const tokens = tokensFor(theme);
        const { card, result } = surfacesFor(theme, tokens);
        for (const { state, selector, token } of STATE_TEXT) {
            const decls = selector === '.sla-chat-card' ? blockDecls(selector) : ruleDecls(selector);
            assert.equal(decls['--sla-chat-accent-text'], `var(${token})`, `${state} sets --sla-chat-accent-text`);

            const text = parseColour(resolveToken(token, tokens));
            const onCard = contrast(text, card);
            const onResult = contrast(text, result);
            assert.ok(onCard >= 4.5, `${state} heading ${token} on card: ${onCard.toFixed(2)}:1`);
            assert.ok(onResult >= 4.5, `${state} roll total ${token} on result box: ${onResult.toFixed(2)}:1`);
        }
        const depleted = contrast(parseColour(resolveToken('--sla-danger-text', tokens)), card);
        assert.ok(depleted >= 4.5, `depleted label on card: ${depleted.toFixed(2)}:1`);
    });
}
