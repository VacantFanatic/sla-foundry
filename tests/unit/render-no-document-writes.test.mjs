import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildVitalsContext } from '../../module/sheets/actor/combat-context.mjs';
import { renderSystemView } from '../../module/sheets/actor/render-system-view.mjs';

// Renders read these objects many times; a render must leave the document exactly as it found it.
function snapshotKeys(obj) {
    return Object.keys(obj).sort();
}

describe('renderSystemView', () => {
    it('fills missing sections on its own copy and leaves the document untouched', () => {
        // A vehicle has none of the character sections in its schema.
        const system = { hp: { value: 5, max: 10 } };
        const before = snapshotKeys(system);

        const view = renderSystemView(system);

        assert.deepEqual(snapshotKeys(system), before, 'document gained keys during render');
        assert.equal('stats' in system, false);
        assert.deepEqual(view.stats, {});
        assert.deepEqual(view.wounds, {});
        assert.deepEqual(view.conditions, {});
        assert.deepEqual(view.hp, { value: 5, max: 10 });
    });

    it('keeps the values the templates read, and returns a new object', () => {
        const stats = { str: { value: 3, total: 4 } };
        const system = { stats, wounds: { head: true } };

        const view = renderSystemView(system);

        assert.notEqual(view, system);
        assert.equal(view.stats, stats, 'existing section is the same value');
        assert.equal(view.wounds.head, true);
    });
});

describe('buildVitalsContext', () => {
    it('reads conditions from Active Effects without writing them onto the actor', () => {
        const actor = {
            system: { hp: { value: 8, max: 10 }, wounds: {}, conditions: { critical: false } },
            effects: {
                some: (fn) => [{ statuses: new Set(['stunned']) }].some(fn)
            }
        };
        const before = JSON.stringify(actor.system);

        const out = buildVitalsContext(actor);

        assert.equal(JSON.stringify(actor.system), before, 'actor.system changed during render');
        assert.equal(out.syncedConditions.stunned, true);
        assert.equal(out.syncedConditions.bleeding, false);
        assert.ok(out.activeConditions.some((c) => c.id === 'stunned'));
    });

    it('works for a vehicle with no wounds or conditions in its data, without writing them', () => {
        const actor = {
            system: { hp: { value: 4, max: 4 } },
            effects: { some: () => false }
        };

        const out = buildVitalsContext(actor);

        assert.equal('wounds' in actor.system, false);
        assert.equal('conditions' in actor.system, false);
        assert.equal(out.woundCount, 0);
        assert.deepEqual(out.activeConditions, []);
    });
});
