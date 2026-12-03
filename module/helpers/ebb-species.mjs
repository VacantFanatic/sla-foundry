/**
 * The Ebb is for Ebonites only. The system identifies an Ebonite by whether the actor's Species item
 * name contains "ebonite" (case-insensitive); see .docs/EBB_SYSTEM.md. Shared by the actor sheet and the
 * XP dialog so the rule lives in one place.
 */

/**
 * @param {{ items?: Iterable<{ type?: string, name?: string }> } | null | undefined} actor
 * @returns {boolean}
 */
export function isEbonite(actor) {
    const items = actor?.items;
    if (!items) return false;
    for (const item of items) {
        if (item?.type === 'species') return Boolean(item.name?.toLowerCase().includes('ebonite'));
    }
    return false;
}
