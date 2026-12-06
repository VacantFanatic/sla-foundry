/**
 * Trait point balance (Yin/Yang): Disadvantages gain points, Advantages cost points.
 * Pure helpers, no Foundry runtime dependencies.
 */

/** @type {readonly string[]} */
export const TRAIT_TYPES = ['advantage', 'disadvantage'];

/**
 * Normalise a free-text trait type to `advantage` | `disadvantage` (default advantage).
 * @param {unknown} value
 * @returns {'advantage'|'disadvantage'}
 */
export function normalizeTraitType(value) {
    const s = String(value ?? '')
        .trim()
        .toLowerCase();
    return s.startsWith('disadv') || s.startsWith('neg') ? 'disadvantage' : 'advantage';
}

/**
 * Total points of one trait: per-rank points x rank (never negative).
 * @param {{ system?: { points?: unknown, rank?: unknown } }} trait
 * @returns {number}
 */
export function traitPointTotal(trait) {
    const points = Math.abs(Number(trait?.system?.points)) || 0;
    const rank = Math.max(0, Number(trait?.system?.rank) || 0);
    return points * rank;
}

/**
 * @param {Array<{ system?: { type?: unknown, points?: unknown, rank?: unknown } }>} traits
 * @returns {{ gained: number, spent: number, balance: number, balanced: boolean }}
 *   `balance` = gained (Disadvantages) - spent (Advantages); the target is 0.
 */
export function computeTraitBalance(traits) {
    let gained = 0;
    let spent = 0;
    for (const trait of traits ?? []) {
        const total = traitPointTotal(trait);
        if (normalizeTraitType(trait?.system?.type) === 'disadvantage') gained += total;
        else spent += total;
    }
    const balance = gained - spent;
    return { gained, spent, balance, balanced: balance === 0 };
}
