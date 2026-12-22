/**
 * Pure cap for a discipline or skill rank before it is written. Ranks are stored as strings (a StringField),
 * so the cap compares numerically and writes the capped value back as a string.
 *
 * @param {unknown} raw the rank as it arrives in the update
 * @param {number} maxRank
 * @returns {{ rank: unknown, capped: boolean }} the value to store and whether it was lowered
 */
export function capDisciplineRank(raw, maxRank) {
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric <= maxRank) return { rank: raw, capped: false };
    return { rank: String(maxRank), capped: true };
}
