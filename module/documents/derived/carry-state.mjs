/**
 * Pure carry-state, hand-limit and dual-wielding rules (no `game`/`canvas`, unit-testable).
 *
 * Every carryable item has one of three states (issue #485):
 *  - `owned`    belongs to the character but is not on their person (no encumbrance, never in the loadout)
 *  - `carried`  on their person but not in use (encumbrance, not in the loadout)
 *  - `equipped` in active use: a drawn weapon, worn armor (encumbrance, shown in the loadout)
 *
 * `system.carryState` is the source of truth; `system.equipped` is kept in step with it (`equipped` is true only
 * in the `equipped` state) so effect triggers, damage maths and the public API keep working unchanged.
 */

export const CARRY_STATES = Object.freeze(['owned', 'carried', 'equipped']);
export const DEFAULT_CARRY_STATE = 'carried';

/** Hands every character has unless the actor says otherwise. */
export const DEFAULT_HANDS = 2;

/** Names of the built-in natural weapons; they never use a hand even without the `natural` flag. */
export const NATURAL_WEAPON_NAMES = Object.freeze(['Punch/Kick', 'Teeth/Claws (Stormer)', 'Beak (Neophron)']);

/** Ambidextrous trait name (matched case-insensitively). */
export const AMBIDEXTROUS_TRAIT_NAME = 'ambidextrous';

/** @param {unknown} state @returns {'owned'|'carried'|'equipped'} */
export function normalizeCarryState(state) {
    return CARRY_STATES.includes(/** @type {string} */ (state)) ? /** @type {any} */ (state) : DEFAULT_CARRY_STATE;
}

/** @param {unknown} equipped Legacy boolean. @returns {'carried'|'equipped'} */
export function carryStateFromEquipped(equipped) {
    return equipped === true ? 'equipped' : 'carried';
}

/** @param {unknown} state */
export const isEquippedState = (state) => state === 'equipped';

/** Owned items weigh nothing: they are not on the character. @param {unknown} state */
export const carriesWeight = (state) => state !== 'owned';

/**
 * State after a click on an inventory row's main control: Owned -> Carried -> Equipped -> Carried. Leaving an item
 * behind (Owned, no encumbrance) is a separate, deliberate control so that holstering a weapon never drops it.
 * @param {unknown} state
 * @returns {'carried'|'equipped'}
 */
export function nextCarryState(state) {
    return normalizeCarryState(state) === 'carried' ? 'equipped' : 'carried';
}

/**
 * The carry state of an item's `system` data. Documents saved before issue #485 have no `carryState`, so it
 * comes from the legacy `equipped` boolean: true -> equipped, anything else -> carried (existing encumbrance
 * totals do not change). The stored value is written the first time the item is created or updated.
 * @param {{ carryState?: unknown, equipped?: unknown } | null | undefined} system
 * @returns {'owned'|'carried'|'equipped'}
 */
export function resolveCarryState(system) {
    if (CARRY_STATES.includes(/** @type {string} */ (system?.carryState)))
        return /** @type {any} */ (system.carryState);
    return carryStateFromEquipped(system?.equipped);
}

const read = (changes, key) => {
    if (!changes || typeof changes !== 'object') return undefined;
    const flat = changes[`system.${key}`];
    if (flat !== undefined) return flat;
    return changes.system?.[key];
};

/**
 * Keep `carryState` and `equipped` consistent for an item update. Whichever the update names wins; naming
 * `carryState` beats naming `equipped`. Returns the extra changes to merge in (empty when nothing to reconcile).
 * @param {Record<string, any>} changes The update data.
 * @param {{ carryState?: string, equipped?: boolean }} current The item's current system data.
 * @returns {Record<string, unknown>}
 */
export function reconcileCarryChanges(changes, current) {
    const state = read(changes, 'carryState');
    if (state !== undefined) {
        const next = normalizeCarryState(state);
        return { 'system.carryState': next, 'system.equipped': next === 'equipped' };
    }
    const equipped = read(changes, 'equipped');
    if (typeof equipped === 'boolean') {
        const was = normalizeCarryState(current?.carryState);
        const next = equipped ? 'equipped' : was === 'equipped' ? 'carried' : was;
        return { 'system.carryState': next };
    }
    return {};
}

/**
 * The state an update would leave an item in, or `null` when it does not touch carry state.
 * @param {Record<string, any>} changes
 * @returns {'owned'|'carried'|'equipped'|null}
 */
export function carryStateAfter(changes) {
    const state = read(changes, 'carryState');
    if (state !== undefined) return normalizeCarryState(state);
    const equipped = read(changes, 'equipped');
    if (equipped === true) return 'equipped';
    return null;
}

/* -------------------------------------------- */
/* Hands                                        */
/* -------------------------------------------- */

/** @param {{ type?: string, name?: string, system?: { natural?: boolean } }} item */
export function isNaturalWeapon(item) {
    if (item?.type !== 'weapon') return false;
    return item.system?.natural === true || NATURAL_WEAPON_NAMES.includes(item.name ?? '');
}

/** Hands a weapon needs: 1 (one-handed) or 2 (two-handed). @param {{ system?: { hands?: number } }} item */
export function weaponHands(item) {
    return Number(item?.system?.hands) >= 2 ? 2 : 1;
}

/** Only non-natural weapons occupy hands. @param {{ type?: string, name?: string, system?: object }} item */
export const usesHands = (item) => item?.type === 'weapon' && !isNaturalWeapon(item);

/** @param {unknown} hands The actor's `system.hands`. */
export function actorHandLimit(hands) {
    const n = Number(hands);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_HANDS;
}

/**
 * Hands taken by equipped weapons.
 * @param {Array<{ id?: string, type?: string, name?: string, system?: { carryState?: string, equipped?: boolean, hands?: number, natural?: boolean } }>} items
 * @param {string} [excludeId] Item to leave out (the one being equipped).
 */
export function handsInUse(items, excludeId) {
    let used = 0;
    for (const item of items) {
        if (excludeId && item.id === excludeId) continue;
        if (!usesHands(item)) continue;
        if (item.system?.carryState !== undefined ? item.system.carryState !== 'equipped' : !item.system?.equipped)
            continue;
        used += weaponHands(item);
    }
    return used;
}

/**
 * Would equipping `candidate` take more hands than the actor has?
 * @param {{ items: Parameters<typeof handsInUse>[0], candidate: Parameters<typeof usesHands>[0] & { id?: string }, handLimit: number }} args
 * @returns {{ allowed: boolean, used: number, needed: number, limit: number }}
 */
export function checkEquipHands({ items, candidate, handLimit }) {
    const limit = actorHandLimit(handLimit);
    if (!usesHands(candidate)) return { allowed: true, used: 0, needed: 0, limit };
    const used = handsInUse(items, candidate.id);
    const needed = weaponHands(candidate);
    return { allowed: used + needed <= limit, used, needed, limit };
}

/* -------------------------------------------- */
/* Dual wielding                                */
/* -------------------------------------------- */

/** Rulebook: -2 to all dice on both rolls at the same target, -4 at different targets. */
export const DUAL_WIELD_PENALTY = Object.freeze({ same: -2, different: -4 });
/** Ambidextrous reduces them to 0 and -2. */
export const DUAL_WIELD_PENALTY_AMBIDEXTROUS = Object.freeze({ same: 0, different: -2 });

/** @param {Array<{ type?: string, name?: string }>} items The actor's items. */
export function hasAmbidextrous(items) {
    return items.some(
        (i) =>
            i?.type === 'trait' &&
            String(i.name ?? '')
                .trim()
                .toLowerCase() === AMBIDEXTROUS_TRAIT_NAME
    );
}

/** @param {{ system?: { skill?: string } }} weapon */
export const isPistolSkill = (weapon) => String(weapon?.system?.skill ?? '').toLowerCase() === 'pistol';

/**
 * Penalty applied to all dice on a dual-wielded attack.
 * @param {'none'|'same'|'different'|string} choice The attack dialog selection.
 * @param {boolean} ambidextrous
 * @returns {number} 0 or a negative number.
 */
export function dualWieldPenalty(choice, ambidextrous) {
    if (choice !== 'same' && choice !== 'different') return 0;
    const table = ambidextrous ? DUAL_WIELD_PENALTY_AMBIDEXTROUS : DUAL_WIELD_PENALTY;
    return table[choice];
}

/**
 * Is dual wielding available to this attack? Needs the attacking weapon and a second equipped hand-using
 * weapon, both Pistol skill.
 * @param {{ attacker: { id?: string, system?: { skill?: string } }, items: Parameters<typeof handsInUse>[0] }} args
 */
export function canDualWield({ attacker, items }) {
    if (!isPistolSkill(attacker)) return false;
    return items.some(
        (i) =>
            i.id !== attacker.id &&
            usesHands(i) &&
            isPistolSkill(i) &&
            (i.system?.carryState !== undefined ? i.system.carryState === 'equipped' : Boolean(i.system?.equipped))
    );
}

/**
 * Validate an attack made with dual wielding selected (rulebook: Pistol skill only, no suppressive fire,
 * no aiming).
 * @param {{ choice: string, weapon: { system?: { skill?: string } }, fireMode?: string, aimSd?: number, aimAuto?: number }} args
 * @returns {null | 'notPistol' | 'suppressive' | 'aiming'} The reason the attack is invalid, or null.
 */
export function validateDualWield({ choice, weapon, fireMode, aimSd = 0, aimAuto = 0 }) {
    if (choice !== 'same' && choice !== 'different') return null;
    if (!isPistolSkill(weapon)) return 'notPistol';
    if (fireMode === 'suppressive' || fireMode === 'suppress') return 'suppressive';
    if ((Number(aimSd) || 0) + (Number(aimAuto) || 0) > 0) return 'aiming';
    return null;
}

/* -------------------------------------------- */
/* Combat loadout                               */
/* -------------------------------------------- */

/**
 * Does a character's Combat loadout list this item? Weapons and armor only when Equipped; thrown explosives
 * whenever they are on the character (Carried or Equipped), since they use no hands and are never "drawn".
 * Changing state is an Inventory-tab action, so nothing here is offered for owned/carried gear.
 * @param {{ type?: string, system?: { carryState?: string, equipped?: boolean } }} item
 */
export function isInCombatLoadout(item) {
    const state =
        item?.system?.carryState !== undefined
            ? item.system.carryState
            : carryStateFromEquipped(item?.system?.equipped);
    if (item?.type === 'explosive') return state !== 'owned';
    return state === 'equipped';
}
