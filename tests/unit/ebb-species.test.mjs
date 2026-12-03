/**
 * The Ebonite rule (species item name contains "ebonite", case-insensitive) is shared by the actor
 * sheet's Ebb tab and the XP dialog's discipline panel.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { isEbonite } from '../../module/helpers/ebb-species.mjs';

const actorWith = (...items) => ({ items });

describe('isEbonite', () => {
    test('true for a species named Ebonite, in any case', () => {
        assert.equal(isEbonite(actorWith({ type: 'species', name: 'Ebonite' })), true);
        assert.equal(isEbonite(actorWith({ type: 'species', name: 'EBONITE (Shi)' })), true);
    });

    test('false for another species', () => {
        assert.equal(isEbonite(actorWith({ type: 'species', name: 'Human' })), false);
    });

    test('false with no species item, no items, or no actor', () => {
        assert.equal(isEbonite(actorWith({ type: 'skill', name: 'Ebonite Lore' })), false);
        assert.equal(isEbonite(actorWith()), false);
        assert.equal(isEbonite({}), false);
        assert.equal(isEbonite(null), false);
    });

    test('ignores non-species items that mention ebonite', () => {
        assert.equal(
            isEbonite(actorWith({ type: 'gear', name: 'Ebonite charm' }, { type: 'species', name: 'Human' })),
            false
        );
    });
});

describe('XP dialog discipline panel', () => {
    const tpl = readFileSync(new URL('../../templates/dialogs/xp-dialog.hbs', import.meta.url), 'utf8');

    test('is wrapped in {{#if isEbonite}}', () => {
        const start = tpl.indexOf('{{#if isEbonite}}');
        const legend = tpl.indexOf('SLA.XPDialog.DisciplineImprovements');
        const end = tpl.indexOf('{{/if}}', legend);
        assert.ok(start !== -1 && start < legend && end > legend);
        assert.ok(!tpl.slice(start, legend).includes('{{/if}}'));
    });
});
