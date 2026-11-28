/**
 * Combat tracker "has moved" marker.
 *
 * The movement lock itself lives in per-client memory (see sla-industries.mjs). To let every
 * client see who has already used their move this turn, the state is mirrored onto the
 * combatant as a flag and drawn by a `renderCombatTracker` hook.
 */

export const SYSTEM_ID = 'sla-industries';
export const MOVED_FLAG = 'movementUsed';
export const MOVED_ICON = 'fa-person-walking-arrow-right';
export const MOVED_CLASS = 'sla-moved-marker';

/** @param {{ flags?: object }|null|undefined} combatant */
export function hasMovedFlag(combatant) {
    return combatant?.flags?.[SYSTEM_ID]?.[MOVED_FLAG] === true;
}

/**
 * Combatant updates that clear the marker for a new turn or round.
 * @param {Array<{ id: string, flags?: object }>} combatants
 * @returns {Array<object>}
 */
export function buildMovedResetUpdates(combatants) {
    return (combatants ?? [])
        .filter(hasMovedFlag)
        .map((c) => ({ _id: c.id, [`flags.${SYSTEM_ID}.${MOVED_FLAG}`]: false }));
}

/**
 * Add the marker to each moved combatant's row. Icon only; the name is the tooltip and aria-label.
 * @param {HTMLElement} root Tracker element
 * @param {{ combatants: Iterable<object> }|null} combat
 * @param {string} label Localized "has moved this turn" text
 */
export function decorateTracker(root, combat, label) {
    if (!root || !combat) return;
    for (const stale of root.querySelectorAll(`.${MOVED_CLASS}`)) stale.remove();
    for (const combatant of combat.combatants) {
        if (!hasMovedFlag(combatant)) continue;
        const row = root.querySelector(`.combatant[data-combatant-id="${combatant.id}"] .combatant-controls`);
        if (!row) continue;
        const marker = document.createElement('i');
        marker.className = `${MOVED_CLASS} fa-solid ${MOVED_ICON}`;
        marker.setAttribute('role', 'img');
        marker.setAttribute('aria-label', label);
        marker.dataset.tooltip = label;
        row.prepend(marker);
    }
}
