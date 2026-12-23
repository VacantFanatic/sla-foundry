/**
 * A Luck reroll that brings a weapon attack to 4+ hits applies the head wound, once per card. The pure decision is
 * here; the wound path itself is covered live in regression-luck-head-wound.spec.js.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { headWoundDueAfterRecalc } from '../../module/helpers/mos.mjs';

const hit = { isSuccess: true, successThroughExperience: false };

describe('headWoundDueAfterRecalc', () => {
    test('4 hits on a successful attack is due', () => {
        assert.equal(headWoundDueAfterRecalc({ ...hit, skillHits: 4 }), true);
        assert.equal(headWoundDueAfterRecalc({ ...hit, skillHits: 5 }), true);
    });

    test('fewer than 4 hits is not due', () => {
        for (const skillHits of [0, 1, 2, 3]) {
            assert.equal(headWoundDueAfterRecalc({ ...hit, skillHits }), false, `hits ${skillHits}`);
        }
    });

    test('a card that already recorded the wound is not due again', () => {
        assert.equal(headWoundDueAfterRecalc({ ...hit, skillHits: 4, headWoundApplied: true }), false);
    });

    test('a failed attack or Success Through Experience is not due', () => {
        assert.equal(
            headWoundDueAfterRecalc({ isSuccess: false, successThroughExperience: false, skillHits: 4 }),
            false
        );
        assert.equal(headWoundDueAfterRecalc({ isSuccess: true, successThroughExperience: true, skillHits: 4 }), false);
    });
});
