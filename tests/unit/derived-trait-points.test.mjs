/**
 * Unit tests for trait point balance and trait migration helpers (no Foundry runtime).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    computeTraitBalance,
    normalizeTraitType,
    traitPointTotal
} from '../../module/documents/derived/trait-points.mjs';
import { getTraitMigrationUpdate } from '../../module/migration/pure.mjs';

const trait = (type, points, rank) => ({ system: { type, points, rank } });

describe('normalizeTraitType', () => {
    test('maps free text to advantage/disadvantage, defaulting to advantage', () => {
        assert.equal(normalizeTraitType('Disadvantage'), 'disadvantage');
        assert.equal(normalizeTraitType(' disadvantage '), 'disadvantage');
        assert.equal(normalizeTraitType('Negative'), 'disadvantage');
        assert.equal(normalizeTraitType('Advantage'), 'advantage');
        assert.equal(normalizeTraitType(''), 'advantage');
        assert.equal(normalizeTraitType(undefined), 'advantage');
        assert.equal(normalizeTraitType('Physical'), 'advantage');
    });
});

describe('traitPointTotal', () => {
    test('is points multiplied by rank, never negative', () => {
        assert.equal(traitPointTotal(trait('advantage', 2, '3')), 6);
        assert.equal(traitPointTotal(trait('advantage', 2, 0)), 0);
        assert.equal(traitPointTotal(trait('advantage', -2, 1)), 2);
        assert.equal(traitPointTotal(trait('advantage', 'x', 'y')), 0);
    });
});

describe('computeTraitBalance', () => {
    test('no traits is balanced at 0', () => {
        assert.deepEqual(computeTraitBalance([]), { gained: 0, spent: 0, balance: 0, balanced: true });
    });

    test('disadvantages add to the pool and advantages spend it', () => {
        const r = computeTraitBalance([trait('disadvantage', 1, 3), trait('advantage', 2, 1)]);
        assert.deepEqual(r, { gained: 3, spent: 2, balance: 1, balanced: false });
    });

    test('overspending gives a negative balance', () => {
        const r = computeTraitBalance([trait('advantage', 2, 2)]);
        assert.equal(r.balance, -4);
        assert.equal(r.balanced, false);
    });

    test('equal gain and cost is balanced', () => {
        assert.equal(computeTraitBalance([trait('disadvantage', 2, 1), trait('advantage', 1, 2)]).balanced, true);
    });
});

describe('getTraitMigrationUpdate', () => {
    test('seeds points from xpCost and normalises type', () => {
        assert.deepEqual(getTraitMigrationUpdate({ system: { type: 'Disadvantage', xpCost: -3 } }), {
            'system.type': 'disadvantage',
            'system.points': 3
        });
    });

    test('keeps an existing points value and valid type', () => {
        assert.equal(getTraitMigrationUpdate({ system: { type: 'advantage', points: 2, xpCost: 5 } }), null);
    });

    test('defaults an empty type to advantage', () => {
        assert.deepEqual(getTraitMigrationUpdate({ system: { type: '', points: 1 } }), {
            'system.type': 'advantage'
        });
    });
});
