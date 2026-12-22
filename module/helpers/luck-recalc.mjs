/**
 * Pure helpers for the Luck dialog and the difficulty recalculation. Kept free of Foundry globals so the
 * unit tests can import them directly.
 */

/**
 * The options every recalculation of a weapon or skill card must pass to `calculateRollResult`. A card's
 * success-die modifier (cover, aiming, prone) shifts the success total, so a Luck spend or a difficulty change
 * that omits it reports a different result from the original card.
 *
 * @param {object} flags the card's `flags.sla`
 * @param {number} [luckBonus=0]
 * @returns {{ luckBonus: number, autoSkillSuccesses: number, successDieModifier: number }}
 */
export function buildRecalcOptions(flags, luckBonus = 0) {
    return {
        luckBonus: Number(luckBonus) || 0,
        autoSkillSuccesses: Number(flags?.autoSkillSuccesses) || 0,
        successDieModifier: Number(flags?.successDieModifier) || 0
    };
}

/**
 * Turn a typed Luck amount into a whole number of Luck to spend, from 1 up to the actor's current Luck.
 * Returns null when the input is not a whole number of at least 1, or when there is no Luck to spend.
 * An amount above the current Luck is clamped to it.
 *
 * @param {unknown} raw the input's value
 * @param {number} currentLuck
 * @returns {number|null}
 */
export function clampLuckModifier(raw, currentLuck) {
    const available = Math.floor(Number(currentLuck));
    if (!Number.isFinite(available) || available < 1) return null;
    const text = typeof raw === 'string' ? raw.trim() : raw;
    if (text === '' || text === null || text === undefined) return null;
    const amount = Number(text);
    if (!Number.isInteger(amount) || amount < 1) return null;
    return Math.min(amount, available);
}
