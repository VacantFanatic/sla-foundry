import {
    evaluateRoll,
    getVisibilityChoices,
    postRollMessage,
    readMessageModeFromForm,
    resolveRollMode
} from '../../helpers/message-mode.mjs';
import { SlaSimpleContentDialog } from '../../apps/sla-simple-dialog.mjs';
import {
    calculateRollResult,
    createSLARoll,
    generateDiceTooltip,
    rollWithRecomputedTotal
} from '../../helpers/dice.mjs';
import { shouldShowMosWoundChoice } from '../../helpers/wound-visibility.mjs';
import { isHeadWoundRecorded } from './sheet-helpers.mjs';
import {
    getAmmoAdModifierForWeapon,
    getAmmoDamageModifierForWeapon,
    getAmmoPvModifierForWeapon,
    getLoadedAmmoNameForWeapon
} from './weapon-gates.mjs';
import {
    applySuccessThroughExperience,
    applyWeaponAimAndConditionMods,
    buildSkillDiceResults,
    buildWeaponDamageFormula,
    buildWeaponRollMods,
    computeSuccessDieOutcome,
    computeWeaponSkillDiceCount,
    readWeaponRollFormState,
    resolveWeaponMosOutcome
} from './roll-math.mjs';
import { notify } from '../../helpers/notify.mjs';
import {
    canDualWield,
    dualWieldPenalty,
    hasAmbidextrous,
    validateDualWield
} from '../../documents/derived/carry-state.mjs';
import { sanitizeChatHtml, strong, t } from '../../helpers/chat/text.mjs';

async function rerollDieKeepHighest(currentResult) {
    const newRoll = createSLARoll('1d10');
    await newRoll.evaluate();
    const newResult = newRoll.terms[0].results[0].result;
    if (newResult > currentResult) {
        return { result: newResult, rerolled: true };
    }
    return { result: currentResult, rerolled: false };
}

/**
 * @param {{ roll: Roll, flags: { rerollSD?: boolean, rerollAll?: boolean }, notes: string[] }}
 */
async function applyWeaponRofRerolls({ roll, flags, notes }) {
    let rofRerollSD = false;
    let currentRoll = roll;
    const rofRerollSkills = [];

    if (flags.rerollSD || flags.rerollAll) {
        const sdTerm = roll.terms[0];
        const oldValue = sdTerm.results[0].result;
        const outcome = await rerollDieKeepHighest(oldValue);

        rofRerollSD = true;
        if (outcome.rerolled) {
            sdTerm.results[0].result = outcome.result;
            notes.push(
                `${strong(t('SLA.Chat.Note.Rof'))} ${t('SLA.Chat.Note.RofSdImproved', { from: oldValue, to: outcome.result })}`
            );
        } else {
            notes.push(`${strong(t('SLA.Chat.Note.Rof'))} ${t('SLA.Chat.Note.RofSdKept', { value: oldValue })}`);
        }
    }

    if (flags.rerollAll && roll.terms.length > 2) {
        const skillTerm = roll.terms[2];
        let improvedCount = 0;

        for (let i = 0; i < skillTerm.results.length; i++) {
            const oldValue = skillTerm.results[i].result;
            const outcome = await rerollDieKeepHighest(oldValue);
            rofRerollSkills.push(i);

            if (outcome.rerolled) {
                skillTerm.results[i].result = outcome.result;
                improvedCount++;
            }
        }

        if (improvedCount > 0) {
            notes.push(
                `${strong(t('SLA.Chat.Note.Rof'))} ${t('SLA.Chat.Note.RofSkillImproved', { n: improvedCount })}`
            );
        } else {
            notes.push(`${strong(t('SLA.Chat.Note.Rof'))} ${t('SLA.Chat.Note.RofSkillKept')}`);
        }
    }

    if (rofRerollSD || rofRerollSkills.length > 0) {
        currentRoll = rollWithRecomputedTotal(roll);
    }

    return { roll: currentRoll, rofRerollSD, rofRerollSkills };
}

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 */
function buildWeaponRollTemplateData(
    sheet,
    {
        item,
        roll,
        baseModifier,
        notesText,
        successDieModifier,
        sdTotal,
        skillDiceData,
        showDamageButton,
        finalDamageFormula,
        adValue,
        pvMod,
        ammoName,
        attackType,
        rofRerollSD,
        isSuccess,
        skillSuccessCount,
        mosEffectText,
        mosChoiceData
    }
) {
    const targetActorType = game.user.targets.first()?.actor?.type;
    const showWoundChoice = shouldShowMosWoundChoice({
        hasChoice: Boolean(mosChoiceData?.hasChoice),
        targetActorType,
        enableNpcWoundTracking: game.settings.get('sla-industries', 'enableNPCWoundTracking')
    });

    return {
        actorUuid: sheet.actor.uuid,
        outcome: isSuccess ? 'success' : 'fail',
        itemName: item.name.toUpperCase(),
        successTotal: sdTotal,
        tooltip: generateDiceTooltip(roll, baseModifier, 0, successDieModifier),
        skillDice: skillDiceData,
        notes: notesText,
        showDamageButton: showDamageButton,
        dmgFormula: finalDamageFormula,
        dmgDisplay: sheet._resolveDamageDisplay(finalDamageFormula, Number(item.system.minDamage) || 0),
        minDamage: Number(item.system.minDamage) || 0,
        adValue: adValue,
        pvMod: pvMod,
        ammoName: ammoName,
        attackType: attackType,
        sdIsReroll: rofRerollSD,
        mos: {
            isSuccess: isSuccess,
            hits: skillSuccessCount,
            effect: mosEffectText,
            ...mosChoiceData,
            showWoundChoice
        },
        canUseLuck: sheet.actor.system.stats.luck.value > 0,
        luckValue: sheet.actor.system.stats.luck.value,
        luckSpent: false,
        isWeapon: true
    };
}

/**
 * Dual wielding dropdown data for the attack dialog (issue #485). With automatic dual wielding on, the penalties
 * shown are the character's (Ambidextrous reduces them) and "same target" is preselected when a second equipped
 * Pistol weapon makes this a dual-wield attack. With it off the plain -2 / -4 table is shown and nothing is
 * preselected.
 * @param {Actor} actor
 * @param {Item} item
 * @param {boolean} isMelee
 */
export function buildDualWieldDialogData(actor, item, isMelee) {
    const auto = game.settings.get('sla-industries', 'enableAutomaticDualWielding');
    const ambidextrous = auto && hasAmbidextrous(Array.from(actor.items));
    return {
        dualSame: dualWieldPenalty('same', ambidextrous),
        dualDifferent: dualWieldPenalty('different', ambidextrous),
        dualAmbidextrous: ambidextrous,
        dualPreselect: Boolean(auto && !isMelee && canDualWield({ attacker: item, items: Array.from(actor.items) }))
    };
}

const DUAL_WIELD_WARNINGS = {
    notPistol: 'SLA.Notify.Attack.DualNotPistol',
    suppressive: 'SLA.Notify.Attack.DualSuppressive',
    aiming: 'SLA.Notify.Attack.DualAiming'
};

/**
 * Apply the dual wielding choice from the attack dialog: -2 / -4 (0 / -2 Ambidextrous) to ALL dice, per the
 * rulebook ("applied to all dice on both rolls to hit"). Automatic mode also refuses non-Pistol weapons,
 * suppressive fire and aiming.
 * @returns {boolean} false when the attack must be cancelled.
 */
function applyDualWielding({ actor, item, form, mods, notes }) {
    const choice = String(form.dual?.value ?? 'none');
    if (choice !== 'same' && choice !== 'different') return true;

    const auto = game.settings.get('sla-industries', 'enableAutomaticDualWielding');
    if (auto) {
        const problem = validateDualWield({
            choice,
            weapon: item,
            fireMode: String(form.fireMode?.value ?? ''),
            aimSd: mods.aimSd,
            aimAuto: mods.aimAuto
        });
        if (problem) {
            notify.warn(DUAL_WIELD_WARNINGS[problem]);
            return false;
        }
    }

    const ambidextrous = auto && hasAmbidextrous(Array.from(actor.items));
    const penalty = dualWieldPenalty(choice, ambidextrous);
    mods.allDice += penalty;
    notes.push(t('SLA.Chat.Note.DualWielding', { n: penalty }));
    return true;
}

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {Item} item
 * @param {boolean} isMelee
 */
export async function renderAttackDialog(sheet, item, isMelee) {
    if (!sheet._canProceedWithWeaponAttack(item, { requireTarget: true })) return;

    let validModes = {};
    let defaultModeKey = '';

    if (!isMelee && item.system.firingModes) {
        validModes = Object.entries(item.system.firingModes)
            .filter(([, data]) => data.active)
            .reduce((obj, [key, data]) => {
                obj[key] = data;
                return obj;
            }, {});

        if (Object.keys(validModes).length === 0) {
            validModes['single'] = { label: 'Single', active: true, rounds: 1, recoil: 0 };
        }

        defaultModeKey = Object.keys(validModes)[0];
    }

    const { rangePenaltyMsg } = sheet._resolveRangedAttackContext(item, isMelee);

    const templateData = {
        item: item,
        isMelee: isMelee,
        validModes: validModes,
        selectedMode: defaultModeKey,
        rangePenaltyMsg: rangePenaltyMsg,
        modifier: sheet.actor.system.rollModifier?.total ?? 0,
        visibilityChoices: getVisibilityChoices(),
        recoil: isMelee ? item.system.recoil || 0 : validModes[defaultModeKey]?.recoil || 0,
        ...buildDualWieldDialogData(sheet.actor, item, isMelee),
        canAim: ['pistol', 'rifle'].includes((item.system.skill || '').toLowerCase()),
        aimLimit: (() => {
            const sKey = (item.system.skill || '').toLowerCase();
            const sItem = sheet.actor.items.find((i) => i.type === 'skill' && i.name.toLowerCase() === sKey);
            return sItem ? sItem.system.rank || 0 : 0;
        })()
    };

    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/dialogs/attack-dialog.hbs',
        templateData
    );

    await new SlaSimpleContentDialog({
        title: `${game.i18n.format('SLA.Dialog.Title.Attack', { name: item.name })} ${rangePenaltyMsg}`.trim(),
        contentHtml: content,
        width: 520,
        classes: ['sla-dialog-window', 'dialog'],
        actionLabel: game.i18n.localize('SLA.Dialog.Roll'),
        onConfirm: (root) => void processWeaponRoll(sheet, item, root, isMelee)
    }).render(true);
}

/**
 * @param {import('../actor-sheet.mjs').SlaActorSheet} sheet
 * @param {Item} item
 * @param {HTMLElement | HTMLFormElement} html
 * @param {boolean} isMelee
 */
export async function processWeaponRoll(sheet, item, html, isMelee, options = {}) {
    const root = html?.jquery ? html[0] : html;
    const form = root instanceof HTMLFormElement ? root : root?.querySelector?.('form');
    if (!form) return;
    const messageMode = resolveRollMode(options.messageMode ?? readMessageModeFromForm(form));

    const weapon = sheet.actor.items.get(item.id) ?? item;
    if (!sheet._canProceedWithWeaponAttack(weapon, { requireTarget: true })) return;
    item = weapon;

    const statKey = isMelee ? 'str' : 'dex';
    const statValue = sheet.actor.system.stats[statKey]?.total ?? sheet.actor.system.stats[statKey]?.value ?? 0;
    const strValue = Number(sheet.actor.system.stats.str?.total ?? sheet.actor.system.stats.str?.value ?? 0);
    const rank = sheet._resolveCombatSkillRank(item.system.skill);
    const formState = readWeaponRollFormState(form);
    const mods = buildWeaponRollMods(formState);

    const notes = [];
    const flags = { rerollSD: false, rerollAll: false };

    const aimResult = applyWeaponAimAndConditionMods({
        mods,
        rank,
        prone: Boolean(sheet.actor.system.conditions?.prone),
        stunned: Boolean(sheet.actor.system.conditions?.stunned)
    });
    if (!aimResult) {
        const totalAim = mods.aimSd + mods.aimAuto;
        notify.warn('SLA.Notify.Attack.AimExceedsRank', { aim: totalAim, rank });
        return;
    }

    if (!isMelee && !applyDualWielding({ actor: sheet.actor, item, form, mods, notes })) return;

    const rangedContext = sheet._resolveRangedAttackContext(item, isMelee);

    if (isMelee) {
        sheet._applyMeleeModifiers(form, strValue, mods);

        if (mods.combatDef > 0) {
            notes.push(t('SLA.Chat.Note.DefendedCombat', { n: mods.combatDef }));
        }
        if (mods.acroDef > 0) {
            const pen = mods.acroDef * 2;
            notes.push(t('SLA.Chat.Note.DefendedAcrobatics', { n: pen }));
        }
        if (mods.targetProne) {
            mods.successDie += 2;
            notes.push(t('SLA.Chat.Note.TargetProne'));
        }

        if (mods.reservedDice > rank) {
            notify.warn('SLA.Notify.Attack.ReserveExceedsRank', { reserved: mods.reservedDice, rank });
            mods.reservedDice = rank;
        }
        if (mods.reservedDice > 0) {
            notes.push(t('SLA.Chat.Note.ReservedDice', { n: mods.reservedDice }));
        }
    } else {
        const canFire = await sheet._applyRangedModifiers(item, form, mods, notes, flags, {
            forceLongRange: rangedContext.isLongRange
        });
        if (canFire === false) return;
    }

    const penalty = sheet.actor.system.wounds.penalty || 0;
    if (game.settings.get('sla-industries', 'enableAutomaticWoundPenalties')) {
        mods.allDice -= penalty;
    }

    if (item.system.powersuitAttack) {
        const attackPenalty = Number(item.system.attackPenalty) || 0;
        if (attackPenalty !== 0) {
            mods.allDice += attackPenalty;
            notes.push(t('SLA.Chat.Note.Powersuit', { n: attackPenalty > 0 ? `+${attackPenalty}` : attackPenalty }));
        }
    }

    const baseModifier = statValue + rank + mods.allDice;
    const skillDiceCount = computeWeaponSkillDiceCount(rank, mods);
    const rollFormula = `1d10 + ${skillDiceCount}d10`;
    let roll = createSLARoll(rollFormula);
    await evaluateRoll(roll, messageMode);

    const TN = 10;
    calculateRollResult(roll, baseModifier, TN, {
        autoSkillSuccesses: mods.aimAuto || 0,
        successDieModifier: mods.successDie
    });

    const rerolled = await applyWeaponRofRerolls({ roll, flags, notes });
    roll = rerolled.roll;
    const { rofRerollSD, rofRerollSkills } = rerolled;

    const sdRaw = roll.terms[0].results[0].result;
    const { sdTotal, isBaseSuccess } = computeSuccessDieOutcome({
        sdRaw,
        baseModifier,
        successDieModifier: mods.successDie,
        targetNumber: TN
    });

    const { skillDiceData, skillSuccessCount } = buildSkillDiceResults({
        roll,
        baseModifier,
        targetNumber: TN,
        autoSuccesses: mods.autoSkillSuccesses,
        rerollIndexes: rofRerollSkills,
        includeRerollFlag: true
    });

    const ste = applySuccessThroughExperience({ isBaseSuccess, skillSuccessCount, threshold: 4 });
    if (ste.note) notes.push(ste.note);

    const isSuccess = ste.isSuccess;
    const successThroughExperience = ste.successThroughExperience;

    const { mosDamageBonus, mosEffectText, mosChoiceData, shouldApplyHeadWound } = resolveWeaponMosOutcome({
        isSuccess,
        successThroughExperience,
        skillSuccessCount
    });
    const headWoundOutcome = shouldApplyHeadWound ? await sheet._applyHeadshotSideEffect(notes) : undefined;

    const ammoDamageMod = getAmmoDamageModifierForWeapon(item);
    const ammoAdMod = getAmmoAdModifierForWeapon(item);
    const pvMod = getAmmoPvModifierForWeapon(item);
    const ammoName = getLoadedAmmoNameForWeapon(item);
    const attackType = item.system.attackType || 'melee';

    const baseDmg = String(item.system.damage || '0');
    const totalMod = mods.damage + mosDamageBonus + ammoDamageMod;
    const finalDmgFormula = buildWeaponDamageFormula(baseDmg, totalMod);
    const showButton = isSuccess && finalDmgFormula && finalDmgFormula !== '0';

    let adValue = Number(item.system.ad) || 0;
    if (item.system.powersuitAttack) {
        const adFromStrMinus = Number(item.system.adFromStrMinus) || 0;
        if (adFromStrMinus > 0) {
            adValue = Math.max(0, strValue - adFromStrMinus);
        }
    }
    adValue = Math.max(0, adValue + ammoAdMod);

    const notesText = sanitizeChatHtml(notes.join(' '));
    const templateData = buildWeaponRollTemplateData(sheet, {
        item,
        roll,
        baseModifier,
        notesText,
        successDieModifier: mods.successDie,
        sdTotal,
        skillDiceData,
        showDamageButton: showButton,
        finalDamageFormula: finalDmgFormula,
        adValue,
        pvMod,
        ammoName,
        attackType,
        rofRerollSD,
        isSuccess,
        skillSuccessCount,
        mosEffectText,
        mosChoiceData
    });

    const chatContent = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
        templateData
    );

    await postRollMessage(
        roll,
        {
            speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
            content: chatContent,
            flags: {
                sla: sheet._buildSlaRollFlags({
                    baseModifier: baseModifier,
                    itemName: item.name.toUpperCase(),
                    notes: notesText,
                    tn: TN,
                    extra: {
                        rofRerollSD: rofRerollSD,
                        rofRerollSkills: rofRerollSkills,
                        targets: Array.from(game.user.targets).map((t) => t.document.uuid),
                        damageBase: baseDmg,
                        damageMod: mods.damage,
                        adValue: adValue,
                        pvMod: pvMod,
                        ammoName: ammoName,
                        attackType: attackType,
                        minDamage: Number(item.system.minDamage) || 0,
                        autoSkillSuccesses: mods.autoSkillSuccesses,
                        successDieModifier: mods.successDie,
                        isWeapon: true,
                        headWoundApplied: isHeadWoundRecorded(headWoundOutcome)
                    }
                })
            }
        },
        { messageMode }
    );
}
