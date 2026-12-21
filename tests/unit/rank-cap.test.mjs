/**
 * Discipline and skill rank cap: ranks are stored as strings, so the cap must compare numerically and write
 * a string back.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { capDisciplineRank } from '../../module/helpers/rank-cap.mjs';

describe('capDisciplineRank', () => {
    test('lowers a string rank above the maximum and returns it as a string', () => {
        assert.deepEqual(capDisciplineRank('5', 4), { rank: '4', capped: true });
    });

    test('lowers a numeric rank above the maximum and returns it as a string', () => {
        assert.deepEqual(capDisciplineRank(7, 4), { rank: '4', capped: true });
    });

    test('leaves a rank at or below the maximum unchanged, keeping its type', () => {
        assert.deepEqual(capDisciplineRank('3', 4), { rank: '3', capped: false });
        assert.deepEqual(capDisciplineRank('4', 4), { rank: '4', capped: false });
        assert.deepEqual(capDisciplineRank(2, 4), { rank: 2, capped: false });
    });

    test('leaves a non-numeric rank for the schema to reject', () => {
        assert.deepEqual(capDisciplineRank('abc', 4), { rank: 'abc', capped: false });
    });
});
