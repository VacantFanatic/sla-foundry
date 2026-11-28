import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SLA } from '../../module/config.mjs';
import { buildMovedResetUpdates, hasMovedFlag } from '../../module/helpers/combat-movement.mjs';

const lang = JSON.parse(readFileSync(new URL('../../lang/en.json', import.meta.url), 'utf8'));

test('every status effect name is a language key', () => {
    for (const effect of SLA.statusEffects) {
        if (!effect.name.startsWith('SLA.')) continue; // Foundry core key (EFFECT.StatusDead)
        assert.ok(lang[effect.name], `${effect.id}: ${effect.name} missing from en.json`);
    }
});

test('status effects have distinct ids and icons', () => {
    const ids = SLA.statusEffects.map((e) => e.id);
    const icons = SLA.statusEffects.map((e) => e.img);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(icons).size, icons.length, 'two statuses share an icon');
});

test('hasMovedFlag reads only the system flag', () => {
    assert.equal(hasMovedFlag({ flags: { 'sla-industries': { movementUsed: true } } }), true);
    assert.equal(hasMovedFlag({ flags: { 'sla-industries': { movementUsed: false } } }), false);
    assert.equal(hasMovedFlag({ flags: { other: { movementUsed: true } } }), false);
    assert.equal(hasMovedFlag(null), false);
});

test('reset updates only touch combatants that are marked', () => {
    const updates = buildMovedResetUpdates([
        { id: 'a', flags: { 'sla-industries': { movementUsed: true } } },
        { id: 'b', flags: {} }
    ]);
    assert.deepEqual(updates, [{ _id: 'a', 'flags.sla-industries.movementUsed': false }]);
});

test('the marker label is a language key', () => {
    assert.ok(lang['SLA.Combat.HasMoved']);
});
