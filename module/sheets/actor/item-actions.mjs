import { describeDrugDuration } from '../../documents/derived/effect-duration.mjs';
import { applyEbbOutcomeToActor } from '../../helpers/chat/damage.mjs';
import { normalizeDrugHeal } from '../../helpers/chat/pure.mjs';
import { notify } from '../../helpers/notify.mjs';
import { renderSkillRollDialog } from './skill-rolls.mjs';

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {Item} item
 */
export async function useDrugItem(sheet, item) {
    if (!item || item.type !== 'drug' || item.actor?.id !== sheet.actor.id) return;
    const currentQty = item.system.quantity || 0;
    if (currentQty <= 0) {
        await item.delete();
        return;
    }
    const newQty = currentQty - 1;
    const templateData = {
        itemName: item.name.toUpperCase(),
        actorName: sheet.actor.name,
        duration: describeDrugDuration(item.system.duration, item.effects),
        remaining: newQty
    };
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/chat/drug-use.hbs',
        templateData
    );
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
        content: content
    });
    await item.syncEffects(sheet.actor, 'activate');

    // Instant heal (#423), applied before the last dose is deleted.
    const heal = normalizeDrugHeal(item.system);
    if ((heal.hp > 0 || heal.wounds > 0) && sheet.actor.isOwner) {
        await applyEbbOutcomeToActor(sheet.actor, heal.hp, 0, {
            isHeal: true,
            removeWoundsCount: heal.wounds
        });
    }

    if (newQty <= 0) {
        await item.delete();
        notify.info('SLA.Notify.Item.LastDose', { item: item.name });
    } else {
        await item.update({ 'system.quantity': newQty });
    }
}

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {Item} item
 * @param {{ event?: { altKey?: boolean, shiftKey?: boolean } }} [options] the click that started the roll; omitted for hotbar macros
 */
export async function triggerItemRoll(sheet, item, options = {}) {
    if (!item || item.actor?.id !== sheet.actor.id) return;

    if (item.type === 'weapon') {
        const attackType = item.system.attackType || 'melee';
        const isMelee = attackType === 'melee';
        if (!sheet._canProceedWithWeaponAttack(item, { requireTarget: true })) return;
        await sheet._renderAttackDialog(item, isMelee);
    } else if (item.type === 'explosive') {
        await sheet._renderExplosiveDialog(item);
    } else if (item.type === 'ebbFormula') {
        await sheet._executeEbbRoll(item);
    } else if (item.type === 'drug') {
        await useDrugItem(sheet, item);
    } else if (item.type === 'toxicant') {
        await item.rollInfectionTest();
    } else if (item.type === 'skill') {
        await renderSkillRollDialog(sheet, item, { altKey: options.event?.altKey });
    } else {
        item.sheet?.render(true);
    }
}
