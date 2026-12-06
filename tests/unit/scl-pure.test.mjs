import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SCL_RUNGS,
    DEFAULT_SCL,
    parseScl,
    isValidScl,
    formatScl,
    normalizeScl,
    advanceScl,
    parseSclAward,
    isStoredSclInvalid
} from '../../module/helpers/scl-pure.mjs';

describe('SCL ladder', () => {
    test('rung sequence matches the SCL Ladder table', () => {
        const expected = ['11', '10', '10A', '9', '9A', '9B', '8', '8A', '8B', '8C', '7', '7A', '7B', '7C', '7D'];
        assert.deepEqual(SCL_RUNGS.slice(0, expected.length), expected);
        for (const n of [6, 5, 4, 3, 2]) assert.ok(SCL_RUNGS.includes(`${n}A`));
        assert.ok(SCL_RUNGS.includes('6E') && !SCL_RUNGS.includes('6F'));
        assert.ok(SCL_RUNGS.includes('5F') && SCL_RUNGS.includes('2F'));
        assert.equal(SCL_RUNGS.at(-2), '2F');
        assert.equal(SCL_RUNGS.at(-1), '1');
        // 11 | 10(+A) | 9(+A-B) | 8(+A-C) | 7(+A-D) | 6(+A-E) | 5,4,3,2 (+A-F) | 1
        assert.equal(SCL_RUNGS.length, 1 + 2 + 3 + 4 + 5 + 6 + 7 * 4 + 1);
    });

    test('new characters start at 10', () => assert.equal(DEFAULT_SCL, '10'));
});

describe('parse / format / validate', () => {
    test('accepts valid values including 1 and 11', () => {
        for (const v of ['10', '10.4', '9A.2', '1', '11', '2F.9', ' 9a ']) assert.ok(isValidScl(v), v);
    });
    test('rejects invalid values', () => {
        for (const v of ['', 'abc', '10B', '9C', '1A', '11A', '12', '0', '10.10', '10.', '10.x', null, undefined]) {
            assert.equal(isValidScl(v), false, String(v));
        }
    });
    test('round trips and normalizes', () => {
        assert.equal(formatScl(parseScl('9A.4')), '9A.4');
        assert.equal(normalizeScl('9a.0'), '9A');
        assert.equal(normalizeScl('10.0'), '10');
        assert.equal(normalizeScl('nope'), null);
    });
});

describe('advanceScl', () => {
    test('adds tenths within a rung', () => assert.equal(advanceScl('10', 2), '10.2'));
    test('carries across a letter boundary', () => assert.equal(advanceScl('10.9', 2), '10A.1'));
    test('10.9 + 1 promotes to 10A', () => assert.equal(advanceScl('10.9', 1), '10A'));
    test('carries across a number boundary', () => {
        assert.equal(advanceScl('10A.9', 1), '9');
        assert.equal(advanceScl('9B.9', 1), '8');
    });
    test('a large award can cross several rungs', () => assert.equal(advanceScl('10', 25), '9.5'));
    test('empty or invalid current starts from 10', () => {
        assert.equal(advanceScl('', 3), '10.3');
        assert.equal(advanceScl('garbage', 3), '10.3');
    });
    test('zero, negative or NaN awards change nothing', () => {
        assert.equal(advanceScl('9A.2', 0), '9A.2');
        assert.equal(advanceScl('9A.2', -3), '9A.2');
        assert.equal(advanceScl('9A.2', NaN), '9A.2');
    });
    test('BPN advancement clamps at 2F.9 and never enters rung 1', () => {
        assert.equal(advanceScl('2F.8', 5), '2F.9');
        assert.equal(advanceScl('2F.9', 1), '2F.9');
    });
    test('a GM-set rung 1 is left alone', () => assert.equal(advanceScl('1', 4), '1'));
});

describe('parseSclAward', () => {
    test('reads the leading number as tenths', () => {
        assert.equal(parseSclAward('0.2'), 2);
        assert.equal(parseSclAward('0.5 upwards'), 5);
        assert.equal(parseSclAward('1'), 10);
    });
    test('returns 0 when nothing parseable', () => {
        assert.equal(parseSclAward(''), 0);
        assert.equal(parseSclAward('[D-NOTICE]'), 0);
        assert.equal(parseSclAward(undefined), 0);
    });
});

describe('isStoredSclInvalid', () => {
    test('flags a non-empty value that is not a valid SCL', () => {
        for (const v of ['18K.5', 'garbage', '10B', '12', '10.10']) assert.equal(isStoredSclInvalid(v), true, v);
    });
    test('empty, blank and valid values are not flagged', () => {
        for (const v of ['', '  ', null, undefined, '10', '9a.0', '2F.9'])
            assert.equal(isStoredSclInvalid(v), false, String(v));
    });
});
