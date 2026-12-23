/**
 * The weapon ROF reroll changes an evaluated die and must produce a roll whose total follows it. The helper uses
 * Foundry's public `Roll.fromTerms` and keeps the original options, and the caller must use the new roll object.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rollWithRecomputedTotal } from '../../module/helpers/dice.mjs';

describe('rollWithRecomputedTotal', () => {
    test('builds the roll through Roll.fromTerms with the original terms and options', () => {
        const terms = [{ total: 7 }, { total: 3 }];
        const options = { messageMode: 'public' };
        const original = { terms, options };
        const calls = [];
        const FakeRoll = {
            fromTerms(t) {
                calls.push(t);
                return { terms: t, options: {} };
            }
        };

        const fresh = rollWithRecomputedTotal(original, FakeRoll);

        assert.equal(calls.length, 1);
        assert.equal(calls[0], terms);
        assert.notEqual(fresh, original, 'a new roll object is returned');
        assert.deepEqual(fresh.options, options);
    });
});
