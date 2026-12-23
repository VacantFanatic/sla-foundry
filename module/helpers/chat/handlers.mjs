import { getMessageMode } from '../message-mode.mjs';
import { LuckDialog } from '../../apps/luck-dialog.mjs';
import { calculateRollResult, generateDiceTooltip } from '../dice.mjs';
import { syncEbbCriticalFlux } from '../ebb-flux.mjs';
import { normalizeEbbEffect } from '../items.mjs';
import { resolveEbbOutcomeText, resolveWeaponMosOutcome } from '../../sheets/actor/roll-math.mjs';
import {
    applyEbbOutcomeToActor,
    clearNWoundsOnActor,
    executeStandardDamageRoll,
    resolveDamageDisplay,
    resolveEbbFormulaVictim,
    resolveVictimForApplyDamage,
    undoDamageApplication
} from './damage.mjs';
import { getChatMessageId, readDataNumber, readDataString, setButtonDisabled, toggleTooltip } from './dom.mjs';
import {
    buildDifficultyNotes,
    buildWeaponCardContext,
    rebuildDifficultyDamageFormula,
    resolveTacticalWoundOutcome
} from './pure.mjs';
import { decideWoundWrite, relayWoundUpdates } from './wound-relay.mjs';
import { notify } from '../notify.mjs';
import { buildRecalcOptions } from '../luck-recalc.mjs';
import { t, tone } from './text.mjs';
import { applyHeadWoundToTarget, isHeadWoundRecorded } from '../../sheets/actor/sheet-helpers.mjs';
import { ATTACK_TARGET_LEDGER_SETTING, recordedTargetsFor } from './attack-target-ledger.mjs';
import { headWoundDueAfterRecalc } from '../mos.mjs';

export async function onRollDamage(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;
    const card = btn.closest('.sla-chat-card');
    if (!card) return;

    try {
        const action = readDataString(btn, 'action') || 'standard';

        const uuid = readDataString(card, 'actor-uuid');
        const actorId = readDataString(card, 'actor-id');
        const actor = uuid ? await fromUuid(uuid) : game.actors.get(actorId);

        if (!actor) return notify.error('SLA.Notify.Common.ActorNotFound');
        if (!actor.isOwner) return notify.warn('SLA.Notify.Common.NotOwner');

        const messageId = getChatMessageId(card);
        const parentMessage = game.messages.get(messageId);
        const guardFlags = parentMessage?.flags?.sla ?? {};
        if (guardFlags.isEbb && guardFlags.ebbRollSuccess === false) {
            return notify.warn('SLA.Notify.Chat.EbbFailedNoEffects');
        }

        const isHealEbbStandardRoll = action === 'standard' && btn.getAttribute('data-is-heal') === 'true';
        if (
            guardFlags.ebbHealWoundMutualExclude &&
            isHealEbbStandardRoll &&
            guardFlags.ebbHealWoundPathUsed === 'wounds'
        ) {
            return notify.warn('SLA.EbbHealWoundHealLockedAfterWounds');
        }

        const parentTargets = Array.isArray(guardFlags.targets) ? guardFlags.targets : [];

        let rollFormula = '';
        let flavorText = '';
        let adValue = readDataNumber(btn, 'ad', 0);
        const pvMod = readDataNumber(btn, 'pv-mod', 0);
        const ammoName = readDataString(btn, 'ammo-name') || null;
        const attackType = readDataString(btn, 'attack-type') || 'melee';

        setButtonDisabled(btn, true);

        if (action === 'damage' || action === 'wound') {
            const baseFormula = String(readDataString(btn, 'base-formula') || '0');
            const bonus = readDataNumber(btn, 'damage-bonus', 0);

            if (action === 'damage') {
                flavorText = tone(t('SLA.Chat.Flavor.TacticalDamage', { bonus }), 'success');
                rollFormula = `${baseFormula} + ${bonus}`;
            } else if (action === 'wound') {
                const location = readDataString(btn, 'location');
                let woundSuccess = false;

                if (parentTargets.length > 0) {
                    const targetToken = await fromUuid(parentTargets[0]);
                    const targetActor = targetToken?.actor;

                    if (targetActor) {
                        const outcome = resolveTacticalWoundOutcome({
                            location,
                            wounds: targetActor.system.wounds,
                            targetName: targetActor.name,
                            baseFormula,
                            bonus
                        });
                        woundSuccess = outcome.woundSuccess;
                        flavorText = outcome.flavorText;
                        if (Object.keys(outcome.woundUpdates).length) {
                            const writeMode = decideWoundWrite({
                                canModify: targetActor.canUserModify(game.user, 'update'),
                                hasActiveGM: Boolean(game.users.activeGM)
                            });
                            if (writeMode === 'direct') {
                                await targetActor.update(outcome.woundUpdates);
                            } else if (writeMode === 'relay') {
                                relayWoundUpdates(getChatMessageId(card), outcome.woundUpdates);
                            } else {
                                // Nothing can be written, so the roll is not made. Re-enable the button for a retry.
                                notify.warn('SLA.Notify.Chat.WoundNoGm');
                                setButtonDisabled(btn, false);
                                return;
                            }
                        }
                    }
                }

                if (woundSuccess) {
                    rollFormula = baseFormula;
                } else {
                    flavorText = tone(t('SLA.Chat.Flavor.LimbsGone', { bonus }), 'warning');
                    rollFormula = `${baseFormula} + ${bonus}`;
                }
            }
        } else {
            rollFormula = String(readDataString(btn, 'formula') || '0');
            flavorText = t('SLA.Chat.Flavor.StandardDamage');
        }

        const isHealRoll = btn.getAttribute('data-is-heal') === 'true';
        const removeWoundsCountRoll = Math.max(
            0,
            Math.min(6, Math.floor(Number(btn.getAttribute('data-remove-wounds-count')) || 0))
        );
        const ebbTargetRoll = btn.getAttribute('data-ebb-target') || 'enemy';
        if (action === 'standard' && isHealRoll) {
            flavorText = game.i18n.localize('SLA.EbbStandardHealRoll');
        }

        // The card's flags are the source of truth. Cards made before flags stored the minimum keep the button attribute.
        const parentFlags = parentMessage?.flags?.sla ?? {};
        const minDmg =
            'minDamage' in parentFlags
                ? buildWeaponCardContext(parentFlags).minDamage
                : Math.max(0, Number(btn.getAttribute('data-min') || readDataString(btn, 'min') || '0') || 0);

        let woundBtnPrelocked = false;
        if (guardFlags.ebbHealWoundMutualExclude && action === 'standard' && isHealRoll) {
            for (const woundBtn of card.querySelectorAll('.sla-ebb-remove-wounds-btn')) {
                setButtonDisabled(woundBtn, true, game.i18n.localize('SLA.EbbHealWoundLockedOtherUsedHeal'));
            }
            woundBtnPrelocked = true;
        }

        try {
            await executeStandardDamageRoll({
                actor,
                rollData: actor.getRollData?.(),
                rollFormula,
                adValue,
                pvMod,
                ammoName,
                attackType,
                minDamage: minDmg,
                flavorText,
                parentTargets,
                autoApplyWound: action === 'wound',
                isHeal: isHealRoll,
                removeWoundsCount: removeWoundsCountRoll,
                ebbTarget: ebbTargetRoll,
                messageMode: getMessageMode(parentMessage)
            });
            if (woundBtnPrelocked && parentMessage?.id) {
                const fresh = game.messages.get(parentMessage.id);
                await fresh?.update({ 'flags.sla.ebbHealWoundPathUsed': 'heal' });
            }
        } catch (rollErr) {
            if (woundBtnPrelocked) {
                for (const woundBtn of card.querySelectorAll('.sla-ebb-remove-wounds-btn')) {
                    setButtonDisabled(woundBtn, false);
                }
            }
            throw rollErr;
        }
    } catch (err) {
        console.error('SLA | Error in onRollDamage:', err);
        notify.error('SLA.Notify.Chat.RollDamageFailed');
        setButtonDisabled(btn, false);
    }
}

export async function onApplyDamage(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;

    try {
        const rawDamage = readDataNumber(btn, 'dmg', 0);
        const ad = readDataNumber(btn, 'ad', 0);
        const pvMod = readDataNumber(btn, 'pv-mod', 0);
        const type = readDataString(btn, 'target');
        const targetUuid = readDataString(btn, 'target-uuid');

        const card = btn.closest('.sla-chat-card');
        if (!card) return;
        const messageId = getChatMessageId(card);
        const message = game.messages.get(messageId);
        const mflags = message?.flags?.sla ?? {};
        const ammoName = readDataString(btn, 'ammo-name') || mflags.ammoName || null;
        const attackType = readDataString(btn, 'attack-type') || mflags.attackType || 'melee';
        // Live, unbaked: reflects a Shield Craft roll the GM narrated after this card rendered,
        // so it must never be pre-filled from flags at render time.
        const shieldCraftSuccess = Boolean(card.querySelector('.shield-craft-success')?.checked);
        // Live, unbaked: a per-hit GM call (e.g. Rift Claws/Teeth bypassing armor), never baked
        // into the weapon or the chat message flags.
        const ignorePV = Boolean(card.querySelector('.ignore-armor-pv')?.checked);

        const rollingUuid = readDataString(card, 'actor-uuid') || mflags.ebbCasterUuid;
        const rollingActor = rollingUuid ? await fromUuid(rollingUuid) : null;

        const isHeal = Boolean(btn.getAttribute('data-is-heal') === 'true' || mflags.ebbIsHeal);
        let removeWoundsCount = 0;
        const rwAttr = btn.getAttribute('data-remove-wounds-count');
        if (rwAttr !== undefined && rwAttr !== '') {
            removeWoundsCount = Math.max(0, Math.min(6, Math.floor(Number(rwAttr) || 0)));
        } else if (mflags.ebbRemoveWoundsCount != null) {
            removeWoundsCount = Math.max(0, Math.min(6, Math.floor(Number(mflags.ebbRemoveWoundsCount) || 0)));
        } else if (mflags.ebbRemoveWounds === true) {
            removeWoundsCount = 6;
        }
        const ebbTarget = btn.getAttribute('data-ebb-target') || mflags.ebbTarget || 'enemy';

        const parentTargets = Array.isArray(mflags.targets) ? mflags.targets : [];
        const victim = await resolveEbbFormulaVictim(rollingActor, ebbTarget, {
            type,
            targetUuid,
            parentTargets
        });
        if (!victim) return;

        await applyEbbOutcomeToActor(victim, rawDamage, ad, {
            isHeal,
            removeWoundsCount,
            pvMod,
            ammoName,
            attackType,
            shieldCraftSuccess,
            ignorePV
        });
    } catch (err) {
        console.error('SLA | Error in onApplyDamage:', err);
        notify.error('SLA.Notify.Chat.ApplyDamageFailed');
    }
}

const UNDO_FAILURE_MESSAGES = {
    'no-undo-data': 'SLA.UndoFailedNoData',
    'already-undone': 'SLA.DamageAlreadyUndone',
    'actor-deleted': 'SLA.UndoFailedActorDeleted',
    'armor-item-missing': 'SLA.UndoFailedItemDeleted',
    'hp-mismatch': 'SLA.UndoFailedValueChanged',
    'armor-mismatch': 'SLA.UndoFailedValueChanged',
    'wounds-mismatch': 'SLA.UndoFailedValueChanged'
};

export async function onUndoDamage(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;

    try {
        if (!game.user.isGM) {
            notify.warn('SLA.UndoRequiresGM');
            return;
        }

        const card = btn.closest('.sla-chat-card');
        if (!card) return;
        const messageId = getChatMessageId(card);
        const message = game.messages.get(messageId);
        if (!message) return;

        setButtonDisabled(btn, true);

        const result = await undoDamageApplication(message);
        if (!result.ok) {
            const reasonMsgKey = UNDO_FAILURE_MESSAGES[result.reason] || 'SLA.UndoFailedGeneric';
            notify.warn(reasonMsgKey);
            setButtonDisabled(btn, false);
            return;
        }

        setButtonDisabled(btn, true, game.i18n.localize('SLA.DamageAlreadyUndone'));
        notify.info('SLA.UndoSucceeded');
    } catch (err) {
        console.error('SLA | Error in onUndoDamage:', err);
        notify.error('SLA.Notify.Chat.UndoDamageFailed');
        setButtonDisabled(btn, false);
    }
}

export async function onApplyEbbEffects(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;

    try {
        if (!game.user.isGM) {
            notify.warn('SLA.Notify.Chat.GmOnlyFormulaEffects');
            return;
        }

        const card = btn.closest('.sla-chat-card');
        if (!card) return;
        const messageId = getChatMessageId(card);
        const message = game.messages.get(messageId);
        if (!message) return;

        const flags = message.flags?.sla ?? {};
        if (!flags.ebbRollSuccess || !flags.ebbHasEffects || !flags.itemUuid) {
            notify.warn('SLA.Notify.Chat.NoFormulaEffects');
            return;
        }

        const item = await fromUuid(flags.itemUuid);
        if (!item || item.type !== 'ebbFormula' || !(item.effects?.size > 0)) {
            notify.warn('SLA.Notify.Chat.FormulaNotFound');
            return;
        }

        const type = readDataString(btn, 'target');
        const targetUuid = btn.getAttribute('data-target-uuid') || readDataString(btn, 'target-uuid');

        let victim = null;
        if (type === 'self') {
            const casterUuid = readDataString(card, 'actor-uuid') || flags.actorUuid;
            victim = casterUuid ? await fromUuid(casterUuid) : null;
            if (!victim) {
                notify.warn('SLA.Notify.Chat.CasterNotResolved');
                return;
            }
        } else {
            victim = await resolveVictimForApplyDamage({ targetUuid, type });
        }
        if (!victim) return;

        await item.syncEffects(victim, 'manual');
        notify.info('SLA.Notify.Chat.EffectsApplied', { item: item.name, target: victim.name });
    } catch (err) {
        console.error('SLA | Error in onApplyEbbEffects:', err);
        notify.error('SLA.Notify.Chat.FormulaEffectsFailed');
    }
}

export async function onRemoveEbbWounds(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;

    try {
        const card = btn.closest('.sla-chat-card');
        if (!card) return;
        const messageId = getChatMessageId(card);
        const message = game.messages.get(messageId);
        const flags = message?.flags?.sla ?? {};

        if (flags.isEbb && flags.ebbRollSuccess === false) {
            notify.warn('SLA.Notify.Chat.EbbFailedNoWoundRemoval');
            return;
        }

        if (flags.ebbHealWoundMutualExclude && flags.ebbHealWoundPathUsed === 'heal') {
            notify.warn('SLA.EbbHealWoundWoundsLockedAfterHeal');
            return;
        }

        const casterUuid = readDataString(card, 'actor-uuid') || flags.actorUuid;
        const rollingActor = casterUuid ? await fromUuid(casterUuid) : null;
        const ebbTarget = flags.ebbTarget || btn.getAttribute('data-ebb-target') || 'enemy';
        const parentTargets = Array.isArray(flags.targets) ? flags.targets : [];

        const resolveType = ebbTarget === 'ally' ? 'selected' : 'target';
        const victim = await resolveEbbFormulaVictim(rollingActor, ebbTarget, {
            type: resolveType,
            targetUuid: null,
            parentTargets
        });
        if (!victim) return;

        if (!victim.testUserPermission(game.user, 'OWNER') && !game.user.isGM) {
            notify.warn('SLA.EbbNoPermissionWounds');
            return;
        }

        const requested = Math.max(0, Math.min(6, Math.floor(Number(flags.ebbRemoveWoundsCount) || 0)));
        if (requested <= 0) {
            notify.warn('SLA.EbbNoWoundsToRemove');
            return;
        }

        setButtonDisabled(btn, true);
        let healBtnPrelocked = false;
        if (flags.ebbHealWoundMutualExclude && !flags.ebbHealWoundPathUsed) {
            for (const healBtn of card.querySelectorAll('.damage-roll')) {
                setButtonDisabled(healBtn, true, game.i18n.localize('SLA.EbbHealWoundLockedOtherUsedWounds'));
            }
            healBtnPrelocked = true;
        }

        try {
            const { clearedCount } = await clearNWoundsOnActor(victim, requested);
            notify.info('SLA.EbbNWoundsRemoved', { name: victim.name, count: clearedCount, requested });
        } catch (innerErr) {
            if (healBtnPrelocked) {
                for (const healBtn of card.querySelectorAll('.damage-roll')) {
                    setButtonDisabled(healBtn, false);
                }
            }
            setButtonDisabled(btn, false);
            throw innerErr;
        }
        if (healBtnPrelocked && message?.id) {
            try {
                const fresh = game.messages.get(message.id);
                await fresh?.update({ 'flags.sla.ebbHealWoundPathUsed': 'wounds' });
            } catch (flagErr) {
                console.warn('SLA | Failed to persist ebbHealWoundPathUsed', flagErr);
            }
        }
    } catch (err) {
        console.error('SLA | Error in onRemoveEbbWounds:', err);
        notify.error('SLA.Notify.Chat.RemoveWoundsFailed');
    }
}

export function onToggleRoll(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;
    const card = btn.closest('.sla-chat-card');
    const tooltip = card?.querySelector('.dice-tooltip');
    toggleTooltip(tooltip);
    if (tooltip) btn.setAttribute('aria-expanded', String(!tooltip.classList.contains('is-collapsed')));
}

export async function onLuck(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;
    const card = btn.closest('.sla-chat-card');
    if (!card) return;

    const uuid = readDataString(card, 'actor-uuid');
    const actorId = readDataString(card, 'actor-id');
    const actor = uuid ? await fromUuid(uuid) : game.actors.get(actorId);

    if (!actor) return notify.error('SLA.Notify.Common.ActorNotFound');
    if (!actor.isOwner) return notify.warn('SLA.Notify.Common.NotOwner');

    const messageId = getChatMessageId(card);
    const message = game.messages.get(messageId);
    if (!message) return;

    const flags = message.flags.sla || {};
    if (flags.luckSpent) {
        return notify.warn('SLA.Notify.Chat.LuckAlreadySpent');
    }

    const roll = message.rolls[0];
    if (!roll) return notify.warn('SLA.Notify.Chat.NoRollData');

    LuckDialog.create(actor, roll, messageId);
}

/**
 * The difficulty change applies the head wound the way the original roll does: to the first target the card recorded
 * in the GM-written ledger (not the card's editable flags), through the shared wound path, and only once per card.
 * @returns {Promise<string | null>} the wound outcome, or null when no wound is due.
 */
async function applyHeadshotForDifficultyRecalc({ messageId, flags, attackerActor }) {
    const ledger = game.settings.get('sla-industries', ATTACK_TARGET_LEDGER_SETTING) ?? {};
    const [targetUuid] = recordedTargetsFor(ledger, messageId) ?? [];
    if (!targetUuid) return null;
    const targetDoc = await fromUuid(targetUuid);
    const targetActor = targetDoc?.documentName === 'Token' ? targetDoc.actor : targetDoc;
    return applyHeadWoundToTarget(targetActor, attackerActor);
}

async function resolveDifficultyRecalcMos(flags, result, isSuccess, skillSuccessCount, { messageId, attackerActor }) {
    if (flags.isEbb) {
        const ebb = resolveEbbOutcomeText(isSuccess, skillSuccessCount, flags.ebbEffect);
        let mosDamageBonus = 0;
        if (isSuccess && normalizeEbbEffect(flags.ebbEffect) === 'damage') {
            if (skillSuccessCount === 2) mosDamageBonus = 1;
            else if (skillSuccessCount === 3) mosDamageBonus = 2;
            else if (skillSuccessCount >= 4) mosDamageBonus = 4;
        }
        return {
            mosDamageBonus,
            mosEffectText: isSuccess ? ebb.mosEffectText : ebb.failureConsequence,
            mosChoiceData: { hasChoice: false, choiceType: '', choiceDmg: 0 }
        };
    }

    if (flags.isWeapon) {
        const mos = resolveWeaponMosOutcome({
            isSuccess,
            successThroughExperience: result.successThroughExperience,
            skillSuccessCount
        });
        let headWoundOutcome = null;
        if (
            headWoundDueAfterRecalc({
                isSuccess,
                successThroughExperience: result.successThroughExperience,
                skillHits: skillSuccessCount,
                headWoundApplied: flags.headWoundApplied === true
            })
        ) {
            headWoundOutcome = await applyHeadshotForDifficultyRecalc({ messageId, flags, attackerActor });
        }
        if (result.successThroughExperience) {
            return {
                mosDamageBonus: mos.mosDamageBonus,
                mosEffectText: t('SLA.Chat.Outcome.SuccessThroughExperience'),
                mosChoiceData: mos.mosChoiceData,
                headWoundOutcome
            };
        }
        return {
            mosDamageBonus: mos.mosDamageBonus,
            mosEffectText: mos.mosEffectText,
            mosChoiceData: mos.mosChoiceData,
            headWoundOutcome
        };
    }

    return {
        mosDamageBonus: 0,
        mosEffectText: isSuccess
            ? t('SLA.Chat.Outcome.Margin', { n: skillSuccessCount })
            : t('SLA.Chat.Outcome.Failed'),
        mosChoiceData: { hasChoice: false, choiceType: '', choiceDmg: 0 }
    };
}

export async function onChangeDifficulty(ev) {
    ev.preventDefault();
    const btn = ev.currentTarget;
    if (!game.user.isGM) return notify.warn('SLA.Notify.Chat.GmOnlyDifficulty');

    try {
        const card = btn.closest('.sla-chat-card');
        if (!card) return;
        const newTN = readDataNumber(btn, 'tn', 10);

        const messageId = getChatMessageId(card);
        const message = game.messages.get(messageId);
        if (!message) return;

        const flags = message.flags.sla || {};
        const roll = message.rolls[0];
        if (!roll) return;

        const damageRollBtn = card.querySelector('.damage-roll');
        const minDamage =
            'minDamage' in flags ? buildWeaponCardContext(flags).minDamage : readDataNumber(damageRollBtn, 'min', 0);
        const result = calculateRollResult(roll, flags.baseModifier, newTN, buildRecalcOptions(flags));
        const isSuccess = result.isSuccess;
        const skillSuccessCount = result.skillHits + (flags.autoSkillSuccesses || 0);
        const actor = await fromUuid(readDataString(card, 'actor-uuid'));
        const { mosDamageBonus, mosEffectText, mosChoiceData, headWoundOutcome } = await resolveDifficultyRecalcMos(
            flags,
            result,
            isSuccess,
            skillSuccessCount,
            { messageId, attackerActor: actor }
        );
        const finalDmgFormula = rebuildDifficultyDamageFormula(flags.damageBase, flags.damageMod, mosDamageBonus);

        const showButton = isSuccess && finalDmgFormula && finalDmgFormula !== '0';
        const finalNotes = buildDifficultyNotes(flags.notes, flags.tn || 10, newTN);

        const templateData = {
            actorUuid: readDataString(card, 'actor-uuid'),
            outcome: isSuccess ? 'success' : 'fail',
            itemName: flags.itemName,
            successTotal: result.total,
            tooltip: generateDiceTooltip(roll, flags.baseModifier, 0, flags.successDieModifier || 0),
            skillDice: result.skillDiceData,
            notes: finalNotes,
            showDamageButton: showButton,
            dmgFormula: finalDmgFormula,
            dmgDisplay: resolveDamageDisplay(finalDmgFormula, actor ?? null, minDamage),
            minDamage: minDamage,
            adValue: flags.adValue || 0,
            pvMod: flags.pvMod || 0,
            ammoName: flags.ammoName || null,
            attackType: flags.attackType || 'melee',
            sdIsReroll: flags.rofRerollSD,
            mos: {
                isSuccess: isSuccess,
                hits: skillSuccessCount,
                effect: mosEffectText,
                ...mosChoiceData
            },
            canUseLuck: card.querySelector('.chat-btn-luck') !== null,
            luckValue: 0,
            luckSpent: flags.luckSpent || false
        };

        if (actor) {
            templateData.luckValue = actor.system.stats.luck.value;
            templateData.canUseLuck = actor.system.stats.luck.value > 0;
        }

        const chatContent = await foundry.applications.handlebars.renderTemplate(
            'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
            templateData
        );

        const messageUpdate = {
            content: chatContent,
            'flags.sla.tn': newTN,
            'flags.sla.notes': finalNotes
        };
        if (isHeadWoundRecorded(headWoundOutcome)) messageUpdate['flags.sla.headWoundApplied'] = true;
        await message.update(messageUpdate);

        await syncEbbCriticalFlux(message, actor, message.flags?.sla ?? flags, isSuccess, skillSuccessCount);
    } catch (err) {
        console.error('SLA | Error in onChangeDifficulty:', err);
        notify.error('SLA.Notify.Chat.ChangeDifficultyFailed');
    }
}
