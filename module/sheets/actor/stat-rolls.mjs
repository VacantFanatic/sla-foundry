import { createSLARoll } from '../../helpers/dice.mjs';
import { buildSkillRollModifierBreakdown, computeSkillRollModifier, isStatCheckSuccess } from './roll-math.mjs';
import { buildSlaRollFlags, generateSheetTooltip } from './sheet-helpers.mjs';
import { t } from '../../helpers/chat/text.mjs';

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {string} statKey
 */
export async function executeStatRoll(sheet, statKey) {
    const actor = sheet.actor;
    const normalizedKey = statKey.toLowerCase();
    const statLabel = normalizedKey.toUpperCase();
    const statValue = actor.system.stats[normalizedKey]?.total ?? actor.system.stats[normalizedKey]?.value ?? 0;
    const rollModifierTotal = actor.system.rollModifier?.total ?? 0;

    const modifierParams = {
        statValue,
        rank: 0,
        prone: Boolean(actor.system.conditions?.prone),
        stunned: Boolean(actor.system.conditions?.stunned),
        woundPenalty: actor.system.wounds.penalty || 0,
        applyWoundPenalties: game.settings.get('sla-industries', 'enableAutomaticWoundPenalties'),
        rollModifier: rollModifierTotal
    };
    const finalMod = computeSkillRollModifier(modifierParams);
    const modifierBreakdown = buildSkillRollModifierBreakdown({ statLabel, ...modifierParams });

    const roll = createSLARoll('1d10');
    await roll.evaluate();

    const finalTotal = roll.terms[0].results[0].result + finalMod;
    const isSuccess = isStatCheckSuccess(finalTotal);
    const rollModifierNote =
        rollModifierTotal !== 0
            ? t('SLA.Chat.Note.RollModifier', { n: `${rollModifierTotal > 0 ? '+' : ''}${rollModifierTotal}` })
            : '';

    const templateData = {
        outcome: isSuccess ? 'success' : 'fail',
        actorUuid: actor.uuid,
        itemName: `${statLabel} CHECK`,
        successTotal: finalTotal,
        tooltip: generateSheetTooltip(roll, finalMod, 0, modifierBreakdown),
        skillDice: [],
        notes: rollModifierNote,
        showDamageButton: false,
        canUseLuck: actor.system.stats.luck.value > 0,
        luckValue: actor.system.stats.luck.value,
        luckSpent: false,
        mos: {
            isSuccess: isSuccess,
            hits: 0,
            effect: isSuccess ? t('SLA.Chat.Outcome.StatSuccess') : t('SLA.Chat.Outcome.StatFailure')
        }
    };

    const chatContent = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
        templateData
    );

    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: chatContent,
        flags: {
            sla: buildSlaRollFlags({
                baseModifier: finalMod,
                itemName: `${statLabel} CHECK`,
                notes: rollModifierNote,
                tn: 10
            })
        }
    });
}
