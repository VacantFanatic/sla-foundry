/**
 * Every item theme shares one header contract (padding, frame thickness and height come from
 * sheets/item/_base.scss); a theme only supplies the tint, the frame colour and an optional motif.
 * A solid `#000` header, a 2px frame or extra padding in one theme is exactly the drift that made the
 * dossier and Ebb sheets look unlike the rest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../../src/scss/sheets/item/themes/', import.meta.url).pathname;

function headerRules(src) {
    const rules = [];
    for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim();
        if (/\.sheet-header\s*$/.test(selector.split(',').pop().trim())) rules.push({ selector, body: m[2] });
    }
    return rules;
}

test('theme .sheet-header rules only set the tint, never padding, frame thickness or a flat black', () => {
    const offenders = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.scss'))) {
        for (const { selector, body } of headerRules(readFileSync(join(dir, file), 'utf8'))) {
            if (/\bpadding\s*:/.test(body)) offenders.push(`${file}: ${selector} sets padding`);
            if (/border-bottom\s*:\s*[0-9.]+px/.test(body))
                offenders.push(`${file}: ${selector} sets its own frame thickness`);
            if (/background\s*:\s*(#000|#000000|black)\b/.test(body))
                offenders.push(`${file}: ${selector} is flat black`);
        }
    }
    assert.deepEqual(offenders, []);
});

test('no selector depends on a bare item-type class the sheet form never carries', () => {
    // The form is `.application.sla-industries.item`; the type lives on `.window-content` as `<type>-theme`.
    // Write `form.application.sla-industries.item .window-content.<type>-theme` (or a `.<type>-theme` descendant) instead.
    let count = 0;
    const root = new URL('../../src/scss/', import.meta.url).pathname;
    for (const f of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.scss'))) {
        const src = readFileSync(join(root, f), 'utf8').split('\n');
        for (const line of src) {
            if (
                /\.item\.(weapon|armor|explosive|magazine|drug|toxicant|item|skill|trait|discipline|ebbFormula|species|package|blueprintNews)\b/.test(
                    line
                )
            )
                count++;
        }
    }
    assert.equal(count, 0, `${count} dead .item.<type> selectors; use the .<type>-theme class on .window-content`);
});
