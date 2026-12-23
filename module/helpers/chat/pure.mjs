import { buildWeaponDamageFormula } from '../../sheets/actor/roll-math.mjs';
import { esc, sanitizeChatHtml, t, tone } from './text.mjs';

/**
 * Pure chat helpers extracted from SLAChat (unit tested).
 */

const WOUND_CLEAR_ORDER = ['head', 'torso', 'lArm', 'rArm', 'lLeg', 'rLeg'];

/**
 * @param {Record<string, boolean>} wounds
 * @param {number} count
 */
export function buildWoundClearUpdates(wounds, count) {
    const n = Math.max(0, Math.min(6, Math.floor(Number(count) || 0)));
    if (n === 0 || !wounds) return { updates: {}, clearedCount: 0 };

    let left = n;
    const updates = {};
    for (const key of WOUND_CLEAR_ORDER) {
        if (left <= 0) break;
        if (wounds[key]) {
            updates[`system.wounds.${key}`] = false;
            left--;
        }
    }

    return { updates, clearedCount: Object.keys(updates).length };
}

/**
 * Computes the actor/item update payloads needed to reverse a previously-applied damage or heal
 * result, validating that nothing else has changed the tracked values in the meantime. Aborts
 * with no updates at all on the first mismatch found, so an undo never partially reverts state.
 *
 * @param {{
 *   hp?: {old: number, new: number}|null,
 *   armor?: Array<{itemUuid: string, resistance: {old: number, new: number}}>|null,
 *   wounds?: {cleared: string[]}|null
 * }} undoFlags
 * @param {{
 *   hpValue?: number,
 *   itemResistances?: Record<string, number>,
 *   wounds?: Record<string, boolean>
 * }} currentState
 * @returns {{ ok: boolean, reason?: string, actorUpdates: object, itemUpdates: Record<string, object> }}
 */
export function buildUndoDamageUpdates(undoFlags, currentState) {
    const actorUpdates = {};
    const itemUpdates = {};

    if (undoFlags?.hp) {
        if (currentState?.hpValue !== undoFlags.hp.new) {
            return { ok: false, reason: 'hp-mismatch', actorUpdates: {}, itemUpdates: {} };
        }
        actorUpdates['system.hp.value'] = undoFlags.hp.old;
    }

    for (const entry of undoFlags?.armor ?? []) {
        const current = currentState?.itemResistances?.[entry.itemUuid];
        if (current === undefined) {
            return { ok: false, reason: 'armor-item-missing', actorUpdates: {}, itemUpdates: {} };
        }
        if (current !== entry.resistance.new) {
            return { ok: false, reason: 'armor-mismatch', actorUpdates: {}, itemUpdates: {} };
        }
        itemUpdates[entry.itemUuid] = { 'system.resistance.value': entry.resistance.old };
    }

    for (const key of undoFlags?.wounds?.cleared ?? []) {
        if (currentState?.wounds?.[key] !== false) {
            return { ok: false, reason: 'wounds-mismatch', actorUpdates: {}, itemUpdates: {} };
        }
        actorUpdates[`system.wounds.${key}`] = true;
    }

    return { ok: true, actorUpdates, itemUpdates };
}

/**
 * @param {number} rawDamage
 * @param {number} effectivePV
 */
export function computeMitigatedDamage(rawDamage, effectivePV) {
    return Math.max(0, rawDamage - effectivePV);
}

/**
 * Applies an ammo PV modifier (e.g. Armour Piercing's -2) to a target's armor PV,
 * floored at zero. Positive/zero modifiers (or no modifier) leave the PV unchanged.
 *
 * @param {number} basePv
 * @param {number} [pvMod=0]
 */
export function applyPvModifierToArmor(basePv, pvMod = 0) {
    return Math.max(0, (Number(basePv) || 0) + (Number(pvMod) || 0));
}

/**
 * @param {number} currentHP
 * @param {number} maxHP
 * @param {number} rawHeal
 */
export function computeHealHpBounds(currentHP, maxHP, rawHeal) {
    const gain = Math.max(0, rawHeal);
    const newHP = Math.min(maxHP, currentHP + gain);
    return { newHP, finalHeal: newHP - currentHP };
}

/**
 * Instant heal amounts configured on a drug item (#423).
 * @param {{ healHp?: unknown, healWounds?: unknown } | undefined} system
 * @returns {{ hp: number, wounds: number }}
 */
export function normalizeDrugHeal(system) {
    const clean = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    return { hp: clean(system?.healHp, Infinity), wounds: clean(system?.healWounds, 6) };
}

/**
 * @param {string} baseNotes
 * @param {number} originalTN
 * @param {number} newTN
 */
export function buildDifficultyNotes(baseNotes, originalTN, newTN) {
    let notes = sanitizeChatHtml(baseNotes);
    notes = notes.replace(/\s*\(TN\s+\d+(?:\s*→\s*\d+)?\)/g, '').trim();
    const tnNote = newTN !== originalTN ? ` (TN ${originalTN} → ${newTN})` : ` (TN ${newTN})`;
    return notes + tnNote;
}

/**
 * @param {string} baseDmg
 * @param {number} damageMod
 * @param {number} mosDamageBonus
 */
export function rebuildDifficultyDamageFormula(baseDmg, damageMod, mosDamageBonus) {
    const totalMod = (damageMod || 0) + (mosDamageBonus || 0);
    return buildWeaponDamageFormula(String(baseDmg ?? '0'), totalMod);
}

/**
 * @param {{ location: string, wounds: Record<string, boolean>, targetName: string, baseFormula: string, bonus: number }}
 */
export function resolveTacticalWoundOutcome({ location, wounds, targetName, baseFormula, bonus }) {
    const woundUpdates = {};
    let woundSuccess = false;
    let flavorText = '';
    let rollFormula = baseFormula;

    if (location === 'arm') {
        if (!wounds.lArm) {
            woundUpdates['system.wounds.lArm'] = true;
            woundSuccess = true;
            flavorText = tone(t('SLA.Chat.Flavor.SnappedLeftArm', { name: esc(targetName) }), 'danger');
        } else if (!wounds.rArm) {
            woundUpdates['system.wounds.rArm'] = true;
            woundSuccess = true;
            flavorText = tone(t('SLA.Chat.Flavor.SnappedRightArm', { name: esc(targetName) }), 'danger');
        }
    } else if (location === 'leg') {
        if (!wounds.lLeg) {
            woundUpdates['system.wounds.lLeg'] = true;
            woundSuccess = true;
            flavorText = tone(t('SLA.Chat.Flavor.BrokenLeftLeg', { name: esc(targetName) }), 'danger');
        } else if (!wounds.rLeg) {
            woundUpdates['system.wounds.rLeg'] = true;
            woundSuccess = true;
            flavorText = tone(t('SLA.Chat.Flavor.BrokenRightLeg', { name: esc(targetName) }), 'danger');
        }
    }

    if (!woundSuccess) {
        flavorText = tone(t('SLA.Chat.Flavor.LimbsGone', { bonus }), 'warning');
        rollFormula = `${baseFormula} + ${bonus}`;
    }

    return { woundSuccess, flavorText, rollFormula, woundUpdates };
}

/**
 * Rebuilds the weapon card's render inputs from its stored `flags.sla`, so every re-render
 * (attack, Luck spend, difficulty change) passes the same values. Cards made before a field
 * was stored fall back to the same defaults the attack path uses.
 *
 * @param {Record<string, any>} flags
 * @returns {{ minDamage: number, adValue: number, pvMod: number, ammoName: string|null, attackType: string }}
 */
export function buildWeaponCardContext(flags = {}) {
    const minDamage = Math.max(0, Number(flags.minDamage) || 0);
    return {
        minDamage,
        adValue: flags.adValue || 0,
        pvMod: flags.pvMod || 0,
        ammoName: flags.ammoName || null,
        attackType: flags.attackType || 'melee'
    };
}
