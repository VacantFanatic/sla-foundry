/** @typedef {'buffed' | 'debuffed' | 'neutral'} StatPlayTone */

/** @typedef {'healthy' | 'warning' | 'critical' | 'empty'} HpBarTone */

const WOUND_KEYS = ['head', 'torso', 'lArm', 'rArm', 'lLeg', 'rLeg'];

/**
 * @param {Record<string, boolean> | undefined} wounds
 * @returns {number}
 */
export function countWounds(wounds) {
    if (!wounds || typeof wounds !== 'object') return 0;
    let n = 0;
    for (const key of WOUND_KEYS) {
        if (wounds[key]) n += 1;
    }
    return n;
}

/**
 * CSS class for play-mode stat total coloring.
 * @param {number} total
 * @param {number} base
 * @returns {string}
 */
export function statPlayColorClass(total, base) {
    const t = Number(total) || 0;
    const b = Number(base) || 0;
    if (t < b) return 'sla-stat-debuffed';
    if (t > b) return 'sla-stat-buffed';
    return 'sla-stat-neutral';
}

/**
 * Clamp stored HP to [0, max]. When max is 0, HP is forced to 0.
 * @param {number | string} value
 * @param {number | string} max
 * @returns {number}
 */
export function clampHpValue(value, max) {
    let v = Number(value) || 0;
    const m = Number(max) || 0;
    if (v < 0) v = 0;
    if (m > 0 && v > m) v = m;
    else if (m <= 0) v = 0;
    return v;
}

/**
 * @param {number} value
 * @param {number} max
 * @returns {{ percent: number, tone: HpBarTone }}
 */
export function hpBarState(value, max) {
    const v = Number(value) || 0;
    const m = Number(max) || 0;
    if (m <= 0) return { percent: 0, tone: 'empty' };
    const percent = Math.max(0, Math.min(100, Math.round((v / m) * 100)));
    if (percent <= 50) return { percent, tone: 'critical' };
    if (percent <= 75) return { percent, tone: 'warning' };
    return { percent, tone: 'healthy' };
}

/**
 * @param {number} value
 * @param {number} max
 * @returns {boolean}
 */
export function isEncumbranceOverloaded(value, max) {
    const v = Number(value) || 0;
    const m = Number(max) || 0;
    return m > 0 && v >= m;
}

/**
 * @param {number} value
 * @param {number} max
 * @returns {boolean}
 */
export function isEncumbranceWarning(value, max) {
    const v = Number(value) || 0;
    const m = Number(max) || 0;
    return m > 0 && v >= m * 0.85 && v < m;
}

/**
 * Map legacy persisted tab ids to current operative tab ids.
 * @param {string} tab
 * @returns {string}
 */
export function normalizeOperativeTabId(tab) {
    if (tab === 'biography') return 'traits';
    return tab;
}

/**
 * Operative primary tab order (Ebb omitted when not Ebonite).
 * @param {boolean} isEbonite
 * @returns {string[]}
 */
export function operativeTabOrder(isEbonite) {
    const tabs = ['main', 'combat', 'inventory', 'effects', 'traits', 'notes'];
    if (isEbonite) tabs.push('ebb');
    return tabs;
}

/**
 * Whether the primary sheet's `ebb` tab should redirect to `combat` for the given actor. Characters
 * gate on the Ebonite species check; NPCs/Threats gate on the GM-set `system.ebb.enabled` flag
 * (see resolveEbbResourceLabel for the paired resource-label override). Any other actor type never
 * has an ebb tab. Tabs other than `ebb` are never redirected by this check.
 * @param {'character'|'npc'|'vehicle'|string} actorType
 * @param {string} tab
 * @param {{ isEbonite?: boolean, ebbEnabled?: boolean }} [flags]
 * @returns {boolean}
 */
export function shouldRedirectEbbTab(actorType, tab, { isEbonite = false, ebbEnabled = false } = {}) {
    if (tab !== 'ebb') return false;
    if (actorType === 'character') return !isEbonite;
    if (actorType === 'npc') return !ebbEnabled;
    return true;
}

/** Conditions in display order, with the label key and Font Awesome icon the Status & wounds panel uses for each. */
const CONDITION_DISPLAY = Object.freeze([
    { id: 'bleeding', labelKey: 'SLA.ActorSheet.ConditionBleeding', icon: 'fa-tint' },
    { id: 'burning', labelKey: 'SLA.ActorSheet.ConditionBurning', icon: 'fa-fire' },
    { id: 'stunned', labelKey: 'SLA.ActorSheet.ConditionStunned', icon: 'fa-dizzy' },
    { id: 'prone', labelKey: 'SLA.ActorSheet.ConditionProne', icon: 'fa-user-injured' },
    { id: 'immobile', labelKey: 'SLA.ActorSheet.ConditionImmobile', icon: 'fa-lock' },
    { id: 'critical', labelKey: 'SLA.ActorSheet.ConditionCritical', icon: 'fa-skull' }
]);

/**
 * The conditions that are currently on, for the compact vitals strip that every Operative tab shows.
 * @param {Record<string, boolean>|undefined} conditions `system.conditions`
 * @returns {{ id: string, labelKey: string, icon: string }[]} In display order, Critical last.
 */
export function activeConditions(conditions) {
    return CONDITION_DISPLAY.filter((c) => Boolean(conditions?.[c.id])).map((c) => ({ ...c }));
}
