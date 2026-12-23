/**
 * Vitals context (HP bar, wound count, condition toggles) shared by the actor sheets and the GM Combat HUD,
 * so both render `wounds.hbs` from identical data.
 */
import { activeConditions, countWounds, hpBarState } from './sheet-ux-pure.mjs';

/** Togglable conditions mirrored from Active Effects. Critical is derived from HP, never toggled. */
const TOGGLE_CONDITION_IDS = ['bleeding', 'burning', 'stunned', 'prone', 'immobile'];

/**
 * @param {Actor} actor
 * @returns {{ woundCount: number, woundCountLabel?: string, hpBar: { percent: number, tone: string, isCriticalHp: boolean }, activeConditions: { id: string, labelKey: string, icon: string }[], syncedConditions: object }}
 */
export function buildVitalsContext(actor) {
    const system = actor.system;
    // Copies, not the document's objects: this runs on every combat HUD and sheet render.
    const wounds = system.wounds || {};
    const conditions = { ...(system.conditions || {}) };

    const woundCount = countWounds(wounds);
    const hpState = hpBarState(system.hp?.value, system.hp?.max);
    const out = {
        woundCount,
        hpBar: {
            percent: hpState.percent,
            tone: hpState.tone,
            isCriticalHp: hpState.tone === 'critical' || Boolean(conditions.critical)
        }
    };
    if (woundCount > 0) {
        out.woundCountLabel = game.i18n.format('SLA.ActorSheet.WoundCount', { count: woundCount });
    }

    // Sync togglable conditions from Active Effects so buttons match the token. The copy is returned
    // for the sheet's view; the document's own conditions are kept in step by prepareDerivedData.
    for (const statusId of TOGGLE_CONDITION_IDS) {
        conditions[statusId] = actor.effects.some((e) => e.statuses.has(statusId));
    }

    // After the sync above, so a status effect on the token shows up in the compact vitals strip too
    out.activeConditions = activeConditions(conditions);
    out.syncedConditions = conditions;

    return out;
}
