import { esc, strong, t } from './chat/text.mjs';
/**
 * Helper functions for SLA Industries dice rolling logic.
 */

/**
 * Calculates the success state of a roll.
 * @param {Roll} roll - The Foundry Roll object.
 * @param {number} baseModifier - The numeric modifier added to dice results.
 * @param {number} tn - Target Number (default 10).
 * @param {object} options - Additional options (e.g. luck bonus).
 * @returns {object} { isSuccess, total, skillHits, skillDiceData, sdRaw, successThroughExperience }
 */
export function calculateRollResult(roll, baseModifier, tn = 10, options = {}) {
    const luckBonus = options.luckBonus || 0;
    const autoSkillSuccesses = options.autoSkillSuccesses || 0;
    const successDieModifier = options.successDieModifier || 0;

    // 1. Success Die (Term 0)
    // Safety check for empty terms
    if (!roll.terms || roll.terms.length === 0) return { isSuccess: false, total: 0 };

    const firstTerm = roll.terms[0];
    // Handle case where term might not have results yet (shouldn't happen if evaluated)
    const sdRaw = firstTerm.results && firstTerm.results.length > 0 ? firstTerm.results[0].result : 0;

    // Total calculation
    const sdTotal = sdRaw + baseModifier + luckBonus + successDieModifier;
    let isSuccess = sdTotal >= tn;

    // 2. Skill Dice (Term 2 usually)
    let skillHits = 0;
    let skillDiceData = [];

    if (roll.terms.length > 2 && roll.terms[2].results) {
        roll.terms[2].results.forEach((r) => {
            let val = r.result + baseModifier;
            let isHit = val >= tn;
            if (isHit) skillHits++;

            skillDiceData.push({
                raw: r.result,
                total: val,
                isHit
            });
        });
    }

    // Add auto/guaranteed hits (e.g. Concentration)
    skillHits += autoSkillSuccesses;

    // 3. Success Through Experience
    let successThroughExperience = false;
    if (!isSuccess && skillHits >= 4) {
        isSuccess = true;
        successThroughExperience = true;
    }

    return {
        isSuccess,
        total: sdTotal,
        sdRaw,
        skillHits,
        skillDiceData,
        successThroughExperience
    };
}

/**
 * Determines the Margin of Success (MOS) effects.
 * @param {object} result - The result object from calculateRollResult.
 * @returns {object} { effect, damageBonus, hasChoice, choiceType, choiceDmg }
 */
export function getMOS(result) {
    const { isSuccess, skillHits, successThroughExperience } = result;

    let mosDamageBonus = 0;
    let mosEffectText = isSuccess ? t('SLA.Chat.Outcome.StandardHit') : t('SLA.Chat.Outcome.Failed');
    let mosChoiceData = { hasChoice: false, choiceType: '', choiceDmg: 0 };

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
        }
    } else if (successThroughExperience) {
        mosEffectText = t('SLA.Chat.Outcome.SuccessThroughExperience');
    }

    return {
        effect: mosEffectText,
        damageBonus: mosDamageBonus,
        ...mosChoiceData
    };
}

/**
 * Generates the HTML tooltip for the roll.
 * @param {Roll} roll - The roll object.
 * @param {number} baseModifier - The skill/stat modifier.
 * @param {number} luckBonus - Any extra luck added to the success die.
 * @param {number} successDieMod - Additional modifier specific to the success die.
 * @param {Array<{ label: string, value: number }>} [breakdown] - Named contributors that sum to
 *   `baseModifier` (e.g. from `buildSkillRollModifierBreakdown`), rendered next to "Base" so a
 *   collapsed modifier like "Base 3" also shows why (e.g. "(STR 5, Stunned -1, Wound -1)").
 *   Omitted/empty renders exactly as before, so existing callers are unaffected.
 * @returns {string} HTML string.
 */
export function generateDiceTooltip(roll, baseModifier, luckBonus = 0, successDieMod = 0, breakdown = []) {
    const sdRaw = roll.terms[0] && roll.terms[0].results[0] ? roll.terms[0].results[0].result : 0;
    const sdTotal = sdRaw + baseModifier + luckBonus + successDieMod;

    let html = `<div class="dice-tooltip is-collapsed">`;
    html += `<div>${strong(t('SLA.Chat.Tooltip.SuccessDie'))} ${t('SLA.Chat.Tooltip.RawBase', { raw: sdRaw, base: baseModifier })}`;
    if (breakdown.length) {
        const parts = breakdown.map((entry) => `${entry.label} ${entry.value > 0 ? '+' : ''}${entry.value}`);
        html += ` <span class="sla-chat-tooltip__breakdown">(${parts.join(', ')})</span>`;
    }
    if (luckBonus > 0) html += ` ${t('SLA.Chat.Tooltip.Luck', { n: luckBonus })}`;
    if (successDieMod !== 0) html += ` ${t('SLA.Chat.Tooltip.Mod', { n: successDieMod })}`;
    html += ` = <strong>${sdTotal}</strong></div>`;

    if ((roll.terms.length > 2 && roll.terms[2].results) || roll.autoSkillSuccesses > 0) {
        // Check for auto hits too
        html += `<div class="sla-chat-tooltip__heading">${strong(t('SLA.Chat.Tooltip.SkillDice', { base: baseModifier }))}</div>`;
        html += `<div class="sla-chat-tooltip__dice">`;

        // Render Rolled Dice
        if (roll.terms.length > 2 && roll.terms[2].results) {
            roll.terms[2].results.forEach((r) => {
                html += `<span class="sla-chat-tooltip__die">${r.result} + ${baseModifier} = <strong>${r.result + baseModifier}</strong></span>`;
            });
        }

        // Render Auto Successes (Green Plus)
        const autoHits = roll.autoSkillSuccesses || 0;
        for (let i = 0; i < autoHits; i++) {
            html += `<span class="sla-chat-tooltip__die is-auto">${t('SLA.Chat.Tooltip.Auto')}</span>`;
        }

        html += `</div>`;
    }
    html += `</div>`;
    return html;
}

/**
 * Breakdown behind a damage or heal card's total, collapsed until the total is clicked.
 * @param {Roll} roll - The evaluated damage roll.
 * @param {{ rawTotal: number, minDamage: number }} opts - `rawTotal` is the roll before the weapon minimum;
 *   `minDamage` is the minimum the card applied.
 * @returns {string} HTML string.
 */
export function buildDamageTooltip(roll, { rawTotal, minDamage = 0 }) {
    const dice = (roll.terms ?? []).flatMap((term) => (Array.isArray(term.results) ? term.results : []));
    const diceText = dice.map((r) => r.result).join(', ');

    let html = `<div class="dice-tooltip is-collapsed">`;
    html += `<div>${t('SLA.Chat.Tooltip.Formula', { formula: esc(roll.formula) })}</div>`;
    if (diceText) html += `<div>${t('SLA.Chat.Tooltip.Dice', { dice: esc(diceText) })}</div>`;
    html += `<div>${t('SLA.Chat.Tooltip.RollTotal', { total: rawTotal })}</div>`;
    if (minDamage > 0 && rawTotal < minDamage) {
        html += `<div>${t('SLA.Chat.Tooltip.RaisedToMin', { min: minDamage, final: minDamage })}</div>`;
    }
    html += `</div>`;
    return html;
}

/**
 * Creates a standard SLA Roll (1d10 + Xd10) with visual styling.
 * @param {string} formula - The roll formula (e.g. "1d10 + 2d10").
 * @returns {Roll} The constructed Roll object (evaluated if you call evaluate() on it).
 */
export function createSLARoll(formula) {
    let roll = new Roll(formula);

    // --- DICE SO NICE: FORCE BLACK SUCCESS DIE ---
    // Target the first term (1d10)
    if (
        roll.terms.length > 0 &&
        (roll.terms[0] instanceof foundry.dice.terms.Die || roll.terms[0].constructor.name === 'Die')
    ) {
        roll.terms[0].options.appearance = {
            foreground: '#FFFFFF', // White Text
            background: '#000000', // Black Body
            edge: '#333333' // Dark Grey Outline
        };
    }
    return roll;
}
