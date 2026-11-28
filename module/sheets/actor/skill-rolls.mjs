import { evaluateRoll, postRollMessage, resolveRollMode } from '../../helpers/message-mode.mjs';
import { calculateRollResult, generateDiceTooltip, createSLARoll } from '../../helpers/dice.mjs';
import {
    buildRollModifierNote,
    buildSkillRollFormula,
    buildSkillRollModifierBreakdown,
    computeSkillRollModifier
} from './roll-math.mjs';
import { renderSituationalRollDialog } from './situational-roll-dialog.mjs';
import { t } from '../../helpers/chat/text.mjs';

/**
 * Execute a skill roll from an embedded skill item (shared by sheet and hotbar flows).
 * @param {import("../actor-sheet.mjs").SlaActorSheet} sheet
 * @param {Item} item
 * @param {{ situationalModifier?: number, messageMode?: string }} [overrides] One-off modifier and chat
 *   visibility from the pre-roll dialog; the visibility defaults to the chat bar's mode
 */
export async function executeSkillRollFromItem(sheet, item, overrides = {}) {
    const { situationalModifier = 0 } = overrides;
    if (!item || item.type !== 'skill') return;
    const messageMode = resolveRollMode(overrides.messageMode);

    const actor = sheet.actor;
    const statKey = item.system.stat || 'dex';
    const statValue = actor.system.stats[statKey]?.total ?? actor.system.stats[statKey]?.value ?? 0;
    const rank = Number(item.system.rank) || 0;
    const rollModifierTotal = actor.system.rollModifier?.total ?? 0;

    const modifierParams = {
        statValue,
        rank,
        prone: Boolean(actor.system.conditions?.prone),
        stunned: Boolean(actor.system.conditions?.stunned),
        woundPenalty: actor.system.wounds.penalty || 0,
        applyWoundPenalties: game.settings.get('sla-industries', 'enableAutomaticWoundPenalties'),
        rollModifier: rollModifierTotal,
        situationalModifier
    };
    const baseModifier = computeSkillRollModifier(modifierParams);
    const modifierBreakdown = buildSkillRollModifierBreakdown({
        statLabel: statKey.toUpperCase(),
        ...modifierParams
    });

    const rollFormula = buildSkillRollFormula(rank);
    const roll = createSLARoll(rollFormula);
    await evaluateRoll(roll, messageMode);

    const result = calculateRollResult(roll, baseModifier);
    const rollModifierNote = buildRollModifierNote({ rollModifier: rollModifierTotal, situationalModifier });

    const templateData = {
        outcome: result.isSuccess ? 'success' : 'fail',
        actorUuid: actor.uuid,
        itemName: item.name.toUpperCase(),
        successTotal: result.total,
        tooltip: generateDiceTooltip(roll, baseModifier, 0, 0, modifierBreakdown),
        skillDice: result.skillDiceData,
        notes: rollModifierNote,
        showDamageButton: false,
        canUseLuck: actor.system.stats.luck.value > 0,
        luckValue: actor.system.stats.luck.value,
        luckSpent: false,
        mos: {
            isSuccess: result.isSuccess,
            hits: result.skillHits,
            effect: result.isSuccess
                ? t('SLA.Chat.Outcome.Margin', { n: result.skillHits })
                : t('SLA.Chat.Outcome.Failed')
        }
    };

    const chatContent = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
        templateData
    );

    await postRollMessage(
        roll,
        {
            speaker: ChatMessage.getSpeaker({ actor }),
            content: chatContent,
            flags: {
                sla: sheet._buildSlaRollFlags({
                    baseModifier,
                    itemName: item.name.toUpperCase(),
                    notes: rollModifierNote,
                    tn: 10,
                    extra: {
                        rofRerollSD: false,
                        rofRerollSkills: []
                    }
                })
            }
        },
        { messageMode }
    );
}

/**
 * Pre-roll confirmation dialog for a skill roll, with a one-off situational modifier.
 * @param {import("../actor-sheet.mjs").SlaActorSheet} sheet
 * @param {Item} item
 * @param {{ altKey?: boolean }} [options] Alt-click preselects Blind in the dialog
 */
export async function renderSkillRollDialog(sheet, item, options = {}) {
    if (!item || item.type !== 'skill') return;
    const statKey = item.system.stat || 'dex';
    const rank = Number(item.system.rank) || 0;
    await renderSituationalRollDialog({
        title: game.i18n.format('SLA.RollModifierDialog.TitleSkill', { name: item.name }),
        summaryLabel: game.i18n.localize('SLA.RollModifierDialog.SummarySkill'),
        summary: game.i18n.format('SLA.RollModifierDialog.SkillSummary', { stat: statKey.toUpperCase(), rank }),
        initialMode: options.altKey ? 'blind' : undefined,
        onConfirm: (situationalModifier, messageMode) =>
            executeSkillRollFromItem(sheet, item, { situationalModifier, messageMode })
    });
}
