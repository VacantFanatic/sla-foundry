/**
 * XP dialog stat-row display state (pure: no Foundry runtime needed).
 */

/** Each stat can rise by at most this many ranks per downtime period. */
export const MAX_STAT_INCREASE = 1;

/**
 * What one stat row in the XP dialog should show, derived from the queued increase alone. The caller
 * must pass `undefined`/0 for a stat that has no queued increase: the pending map is sparse (a stat that was
 * reduced back to 0 is deleted), so the UI has to be driven from every row, not from the map's keys.
 * @param {number|null|undefined} pending Queued rank increase for this stat.
 * @param {number|string|null|undefined} current The stat's current value.
 * @returns {{pending: number, hasPending: boolean, newValue: number, canIncrease: boolean, canDecrease: boolean}}
 */
export function statPendingView(pending, current) {
    const queued = Math.max(0, Math.min(MAX_STAT_INCREASE, Number(pending) || 0));
    const base = Number(current) || 0;
    return {
        pending: queued,
        hasPending: queued > 0,
        newValue: base + queued,
        canIncrease: queued < MAX_STAT_INCREASE,
        canDecrease: queued > 0
    };
}
