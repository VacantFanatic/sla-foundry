/**
 * Margin of success (MOS) table shared by weapon rolls and the Luck recalculation.
 *
 * Pure apart from the translation and markup helpers, so unit tests can import it without Foundry. Both
 * `getMOS` (helpers/dice.mjs) and `resolveWeaponMosOutcome` (sheets/actor/roll-math.mjs) read this table, so the
 * damage bonus and effect text cannot drift between the initial roll and a Luck recalculation.
 */
import { strong, t } from './chat/text.mjs';

/**
 * @param {{ isSuccess: boolean, successThroughExperience: boolean, skillHits: number }} args
 * @returns {{ mosDamageBonus: number, mosEffectText: string, mosChoiceData: { hasChoice: boolean, choiceType: string, choiceDmg: number }, shouldApplyHeadWound: boolean }}
 */
export function resolveMosOutcome({ isSuccess, successThroughExperience, skillHits }) {
    let mosDamageBonus = 0;
    let mosEffectText = isSuccess ? t('SLA.Chat.Outcome.StandardHit') : t('SLA.Chat.Outcome.Failed');
    let mosChoiceData = { hasChoice: false, choiceType: '', choiceDmg: 0 };
    let shouldApplyHeadWound = false;

    if (isSuccess && !successThroughExperience) {
        if (skillHits === 1) {
            mosDamageBonus = 1;
            mosEffectText = t('SLA.Chat.Outcome.PlusOneDamage');
        } else if (skillHits === 2) {
            mosEffectText = t('SLA.Chat.Outcome.Mos2');
            mosChoiceData = { hasChoice: true, choiceType: 'arm', choiceDmg: 2 };
        } else if (skillHits === 3) {
            mosEffectText = t('SLA.Chat.Outcome.Mos3');
            mosChoiceData = { hasChoice: true, choiceType: 'leg', choiceDmg: 4 };
        } else if (skillHits >= 4) {
            mosDamageBonus = 6;
            mosEffectText = `${strong(t('SLA.Chat.Outcome.HeadShot'), 'danger')} ${t('SLA.Chat.Outcome.HeadShotBonus')}`;
            shouldApplyHeadWound = true;
        }
    } else if (successThroughExperience) {
        mosEffectText = t('SLA.Chat.Outcome.SuccessThroughExperience');
    }

    return { mosDamageBonus, mosEffectText, mosChoiceData, shouldApplyHeadWound };
}

/**
 * Whether a Luck recalculation brings a weapon attack to the head wound (4+ hits, not Success Through Experience)
 * and the card has not recorded the wound yet. A card records it once, so a later reroll does not apply it again.
 * @param {{ isSuccess: boolean, successThroughExperience: boolean, skillHits: number, headWoundApplied?: boolean }} args
 * @returns {boolean}
 */
export function headWoundDueAfterRecalc({ isSuccess, successThroughExperience, skillHits, headWoundApplied }) {
    if (headWoundApplied) return false;
    return resolveMosOutcome({ isSuccess, successThroughExperience, skillHits }).shouldApplyHeadWound;
}
