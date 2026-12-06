/**
 * Pure SCL (Security Clearance Level) rules. No Foundry runtime dependencies — safe for unit tests.
 *
 * An SCL value is a ladder rung plus tenths (`10`, `10.2`, `9A.4`). Rungs run lowest to highest
 * clearance; each rung holds tenths 0–9 and then promotes to the next rung.
 */

/** Letter rungs per number, from the SCL Ladder table. */
const LETTERS_BY_NUMBER = [
    [11, 0],
    [10, 1],
    [9, 2],
    [8, 3],
    [7, 4],
    [6, 5],
    [5, 6],
    [4, 6],
    [3, 6],
    [2, 6],
    [1, 0]
];

/** Every rung, lowest to highest clearance: 11, 10, 10A, 9, 9A, 9B, 8, ... 2F, 1. */
export const SCL_RUNGS = Object.freeze(
    LETTERS_BY_NUMBER.flatMap(([n, letters]) => [
        String(n),
        ...Array.from({ length: letters }, (_, i) => `${n}${String.fromCharCode(65 + i)}`)
    ])
);

/** Default SCL for a new Operative. */
export const DEFAULT_SCL = '10';

/** BPN advancement stops here; rung `1` is reachable by GM override only. */
const BPN_MAX_STEP = SCL_RUNGS.indexOf('2F') * 10 + 9;

/**
 * @param {unknown} value
 * @returns {{rungIndex: number, tenths: number}|null} null when not a valid SCL
 */
export function parseScl(value) {
    const m = String(value ?? '')
        .trim()
        .toUpperCase()
        .match(/^(\d{1,2}[A-F]?)(?:\.([0-9]))?$/);
    if (!m) return null;
    const rungIndex = SCL_RUNGS.indexOf(m[1]);
    if (rungIndex < 0) return null;
    return { rungIndex, tenths: m[2] === undefined ? 0 : Number(m[2]) };
}

/** @param {unknown} value */
export function isValidScl(value) {
    return parseScl(value) !== null;
}

/** @param {{rungIndex: number, tenths: number}} scl */
export function formatScl({ rungIndex, tenths }) {
    return tenths ? `${SCL_RUNGS[rungIndex]}.${tenths}` : SCL_RUNGS[rungIndex];
}

/**
 * True when a value is stored but is not a valid SCL (e.g. `18K.5`). Empty values are not "invalid": they mean unset.
 * @param {unknown} value
 */
export function isStoredSclInvalid(value) {
    const text = String(value ?? '').trim();
    return text !== '' && !isValidScl(text);
}

/** Canonical form of a valid SCL (`"9a.0"` → `"9A"`); null when invalid. */
export function normalizeScl(value) {
    const parsed = parseScl(value);
    return parsed ? formatScl(parsed) : null;
}

/**
 * Add BPN tenths to an SCL, carrying across rungs. Clamps at `2F.9` (rung `1` is GM-only).
 * An empty or invalid current value counts as the starting SCL (10).
 * @param {unknown} current
 * @param {number} tenths Whole tenths to add (0.2 SCL = 2).
 * @returns {string}
 */
export function advanceScl(current, tenths) {
    const base = parseScl(current) ?? parseScl(DEFAULT_SCL);
    const start = base.rungIndex * 10 + base.tenths;
    const add = Number.isFinite(tenths) && tenths > 0 ? Math.floor(tenths) : 0;
    // Never move a GM-set value (e.g. rung 1) backwards when nothing is awarded.
    if (!add || start >= BPN_MAX_STEP) return formatScl(base);
    const step = Math.min(start + add, BPN_MAX_STEP);
    return formatScl({ rungIndex: Math.floor(step / 10), tenths: step % 10 });
}

/**
 * Seed a numeric award (in tenths) from free-text like "0.2" or "0.5 upwards".
 * @param {unknown} text
 * @returns {number} Tenths; 0 when nothing parseable
 */
export function parseSclAward(text) {
    const m = String(text ?? '')
        .trim()
        .match(/^(\d+(?:\.\d+)?)/);
    return m ? Math.round(Number(m[1]) * 10) : 0;
}
