import { SLAChat } from '../../helpers/chat.mjs';
import { calculateRangePenalty } from '../../helpers/modifiers.mjs';
import { buildWeaponDamageFormula, computeMeleeStrDamageModifier } from './roll-math.mjs';
import {
    requiresWeaponEquippedForAttack,
    getAmmoDamageModifierForWeapon as _getAmmoDamageModifier,
    getAmmoAdModifierForWeapon as _getAmmoAdModifier,
    getAmmoPvModifierForWeapon as _getAmmoPvModifier,
    getLoadedAmmoNameForWeapon as _getLoadedAmmoName,
    resolveWeaponAdForDamageRoll
} from './weapon-gates-pure.mjs';
import { notify } from '../../helpers/notify.mjs';
import { esc, t } from '../../helpers/chat/text.mjs';

export { requiresWeaponEquippedForAttack, resolveWeaponAdForDamageRoll };

/** How many `SLA.Notify.Unequipped.<n>` lines exist in the language file (tests keep this in step). */
export const UNEQUIPPED_WEAPON_LINE_COUNT = 4;

export function notifyUnequippedWeaponHumor() {
    // The action was blocked, so this is a warning; the in-world voice is a deliberate part of the system.
    notify.warn(`SLA.Notify.Unequipped.${1 + Math.floor(Math.random() * UNEQUIPPED_WEAPON_LINE_COUNT)}`);
}

export function canProceedWithWeaponAttack(sheet, item, { requireTarget = false } = {}) {
    if (requiresWeaponEquippedForAttack(sheet.actor) && !item.system.equipped) {
        notifyUnequippedWeaponHumor();
        return false;
    }

    if (
        requireTarget &&
        game.settings.get('sla-industries', 'enableTargetRequiredFeatures') &&
        game.user.targets.size === 0
    ) {
        notify.warn('SLA.Notify.Attack.NeedTarget');
        return false;
    }

    return true;
}

export function getAmmoDamageModifierForWeapon(item) {
    return _getAmmoDamageModifier(item, CONFIG.SLA?.ammoModifiers);
}

export function getAmmoAdModifierForWeapon(item) {
    return _getAmmoAdModifier(item, CONFIG.SLA?.ammoModifiers);
}

export function getAmmoPvModifierForWeapon(item) {
    return _getAmmoPvModifier(item, CONFIG.SLA?.ammoModifiers);
}

export function getLoadedAmmoNameForWeapon(item) {
    return _getLoadedAmmoName(item, CONFIG.SLA?.ammoTypes);
}

export function getActorTokenForRangeCheck(sheet) {
    return (
        sheet.actor.token?.object ||
        sheet.token ||
        (sheet.actor.getActiveTokens().length > 0 ? sheet.actor.getActiveTokens()[0] : null)
    );
}

export function resolveRangedAttackContext(sheet, item, isMelee) {
    const context = { isLongRange: false, rangePenaltyMsg: '' };
    if (
        isMelee ||
        !game.settings.get('sla-industries', 'enableTargetRequiredFeatures') ||
        game.user.targets.size === 0
    ) {
        return context;
    }

    const token = getActorTokenForRangeCheck(sheet);
    if (!token) return context;

    const target = game.user.targets.first();
    const maxRange = parseInt(item.system.range || '10') || 10;
    const rangeData = calculateRangePenalty(token, target, maxRange);

    context.isLongRange = rangeData.isLongRange;
    context.rangePenaltyMsg = rangeData.penaltyMsg;
    return context;
}

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {HTMLElement} anchor
 */
export async function executeCombatLoadoutDamageRoll(sheet, anchor) {
    const row = anchor.closest('.item');
    const itemId = row?.dataset?.itemId;
    const item = itemId ? sheet.actor.items.get(itemId) : null;
    if (!item || (item.type !== 'weapon' && item.type !== 'explosive')) return;
    if (!sheet.actor.isOwner) {
        notify.warn('SLA.Notify.Common.NotOwner');
        return;
    }
    if (!canProceedWithWeaponAttack(sheet, item, { requireTarget: false })) return;

    const strValue = Number(sheet.actor.system.stats.str?.total ?? sheet.actor.system.stats.str?.value ?? 0);
    let damageMod = 0;
    let pvMod = 0;
    let ammoName = null;

    if (item.type === 'weapon') {
        const isMelee = (item.system.attackType || 'melee') === 'melee';
        if (isMelee) damageMod += computeMeleeStrDamageModifier(strValue);
        damageMod += getAmmoDamageModifierForWeapon(item);
        pvMod = getAmmoPvModifierForWeapon(item);
        ammoName = getLoadedAmmoNameForWeapon(item);
    }

    const rawBase = item.system.damage || '0';
    const rollFormula = buildWeaponDamageFormula(String(rawBase), damageMod);
    const minDamage = Number(item.system.minDamage) || 0;
    const baseAdValue =
        item.type === 'explosive' ? Number(item.system.ad) || 0 : resolveWeaponAdForDamageRoll(sheet.actor, item);
    const adAmmoMod = item.type === 'weapon' ? getAmmoAdModifierForWeapon(item) : 0;
    const adValue = Math.max(0, baseAdValue + adAmmoMod);

    const flavorText =
        item.type === 'explosive'
            ? `<strong>${esc(item.name)}</strong> — ${t('SLA.Chat.Flavor.ExplosiveDamage')}`
            : `<strong>${esc(item.name)}</strong> — ${t('SLA.Chat.Flavor.StandardDamage')}`;

    const parentTargets = Array.from(game.user.targets).map((t) => t.document.uuid);
    const rollData = typeof item.getRollData === 'function' ? item.getRollData() : sheet.actor.getRollData();

    try {
        await SLAChat.executeStandardDamageRoll({
            actor: sheet.actor,
            rollData: rollData ?? sheet.actor.getRollData(),
            rollFormula,
            adValue,
            pvMod,
            ammoName,
            minDamage,
            flavorText,
            parentTargets
        });
    } catch (err) {
        console.error('SLA | Combat loadout damage roll failed:', err);
        notify.error('SLA.Notify.Chat.RollDamageFailed');
    }
}
