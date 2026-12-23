/**
 * Source scan: every unescaped `{{{ ... }}}` in a template is listed here with where its text comes from.
 * Handlebars prints a triple-brace value as raw HTML, so a new one must be checked for player-typed text (names,
 * flags on a chat message, which the owning player can edit). Add the line with the reason when you have checked it;
 * remove the line when the template stops using it.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const templateDir = join(root, 'templates');

/** `relative path : expression` -> where the text comes from. */
const ALLOWED = {
    'actor/actor-npc-sheet-v2.hbs : enrichedNotes': 'Foundry enrichment of the GM-authored notes (enrichCleanHtml)',
    'actor/parts/notes-tab.hbs : enrichedNotes': 'Foundry enrichment of the GM-authored notes (enrichCleanHtml)',
    'actor/actor-vehicle-sheet-v2.hbs : enrichedNotes': 'Foundry enrichment of the GM-authored notes (enrichCleanHtml)',
    'item/item-sheet-v2.hbs : enrichedDescription': 'Foundry enrichment of the item description (enrichCleanHtml)',
    'chat/chat-damage.hbs : tooltip': 'dice tooltip built from system labels, localized keys and numbers',
    'chat/chat-damage.hbs : flavor': 'localized keys and numbers only (damage.mjs)',
    'chat/chat-weapon-rolls.hbs : tooltip': 'dice tooltip built from system labels, localized keys and numbers',
    'chat/chat-weapon-rolls.hbs : mos.effect': 'localized keys and strong() only (mos.mjs)',
    'chat/chat-weapon-rolls.hbs : notes': 'sanitizeChatHtml at creation and on difficulty change (text.mjs)',
    'dialogs/simple-content-dialog.hbs : html':
        'every caller passes Handlebars output (double braces escape it) or names run through escapeHTML (checked: ebb, explosive, situational, reload, sheet-actions)'
};

function listTemplates(dir, base = dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const abs = join(dir, entry.name);
        if (entry.isDirectory()) return listTemplates(abs, base);
        return entry.name.endsWith('.hbs') ? [abs] : [];
    });
}

function tripleBraceUses() {
    const found = new Set();
    for (const abs of listTemplates(templateDir)) {
        const rel = relative(templateDir, abs).split('\\').join('/');
        for (const match of readFileSync(abs, 'utf8').matchAll(/\{\{\{\s*([^}\s]+)\s*\}\}\}/g)) {
            found.add(`${rel} : ${match[1]}`);
        }
    }
    return found;
}

describe('triple-brace template output', () => {
    test('every {{{ }}} is listed with its source', () => {
        const found = tripleBraceUses();
        const unlisted = [...found].filter((key) => !(key in ALLOWED));
        assert.deepEqual(unlisted, [], 'new {{{ }}} output: check its source, then add it to ALLOWED with the reason');
    });

    test('no entry in ALLOWED is stale', () => {
        const found = tripleBraceUses();
        const stale = Object.keys(ALLOWED).filter((key) => !found.has(key));
        assert.deepEqual(stale, [], 'remove entries the templates no longer use');
    });
});
