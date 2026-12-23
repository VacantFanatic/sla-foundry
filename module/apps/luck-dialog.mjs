import { calculateRollResult, getMOS, generateDiceTooltip } from '../helpers/dice.mjs';
import {
    bindEscapeToClose,
    captureReturnFocus,
    focusInitialControl,
    restoreReturnFocus
} from '../helpers/dialog-keyboard.mjs';
import { showRollAnimation } from '../helpers/dice-animation.mjs';
import { syncEbbCriticalFlux } from '../helpers/ebb-flux.mjs';
import { resolveEbbResourceLabel } from '../helpers/ebb-resource-label.mjs';
import { getEbbMosDamageBonus } from '../helpers/ebb-mos.mjs';
import { normalizeEbbEffect } from '../helpers/items.mjs';
import { buildRecalcOptions, clampLuckModifier } from '../helpers/luck-recalc.mjs';
import { ebbMos3ReuseText } from '../sheets/actor/roll-math.mjs';
import { esc, strong, t, tone } from '../helpers/chat/text.mjs';
import { buildWeaponCardContext } from '../helpers/chat/pure.mjs';
import { notify } from '../helpers/notify.mjs';
import { resolveRerollDamage } from '../helpers/luck-reroll-damage.mjs';
import {
    applyHeadWoundToTarget,
    isHeadWoundRecorded,
    resolveSheetDamageDisplay
} from '../sheets/actor/sheet-helpers.mjs';
import { ATTACK_TARGET_LEDGER_SETTING, recordedTargetsFor } from '../helpers/chat/attack-target-ledger.mjs';
import { headWoundDueAfterRecalc } from '../helpers/mos.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Dialog for spending Luck points (Application V2).
 */
export class LuckDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    /** @override */
    static PARTS = {
        body: {
            template: 'systems/sla-industries/templates/dialogs/luck-dialog.hbs'
        }
    };

    static async rerollSd() {
        await this._applyRerollSD();
        this.close();
    }

    static async addMod() {
        const input = this.element.querySelector("input[name='modAmount']");
        const amount = clampLuckModifier(input?.value, this.actor.system.stats.luck.value);
        if (amount === null) {
            notify.warn('SLA.Notify.Luck.InvalidModifier');
            return;
        }
        await this._applyModifier(amount);
        this.close();
    }

    static async rerollSkill() {
        const checked = this.element.querySelectorAll("input[name='rerollSelect']:checked");
        const indices = Array.from(checked).map((el) => Number(el.value));
        if (indices.length === 0) {
            notify.warn('SLA.Notify.Luck.SelectDie');
            return;
        }
        await this._applyRerollSkill(indices);
        this.close();
    }

    /** @override */
    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
        super.DEFAULT_OPTIONS,
        {
            tag: 'div',
            position: { width: 400 },
            window: { title: 'SLA.LuckDialog.AriaLabel', icon: 'fa-solid fa-star' },
            classes: ['sla-dialog-window', 'dialog', 'flavor-resource'],
            actions: {
                rerollSd: LuckDialog.rerollSd,
                addMod: LuckDialog.addMod,
                rerollSkill: LuckDialog.rerollSkill
            }
        },
        { inplace: false }
    );

    /** @type {AbortController | null} */
    #uiAbort = null;

    /**
     * @param {Actor} actor
     * @param {Roll} roll
     * @param {string} messageId
     * @param {object} luckContext — from {@link LuckDialog.prepareContext}
     * @param {object} [appOptions]
     */
    constructor(actor, roll, messageId, luckContext, appOptions = {}) {
        super(appOptions);
        this.actor = actor;
        this.roll = roll;
        this.messageId = messageId;
        this._luckContext = luckContext;
        /** @type {HTMLElement|null} Where focus returns when the dialog closes. */
        this._returnFocus = captureReturnFocus();
    }

    /** @override */
    async _prepareContext() {
        const context = await super._prepareContext();
        return foundry.utils.mergeObject(context, this._luckContext);
    }

    /** @override */
    async _onClose(options) {
        this.#uiAbort?.abort();
        this.#uiAbort = null;
        const result = await super._onClose(options);
        restoreReturnFocus(this._returnFocus);
        return result;
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        this.#uiAbort?.abort();
        this.#uiAbort = new AbortController();
        bindEscapeToClose(this.element, this.#uiAbort.signal, () => this.close());
        if (options?.isFirstRender) focusInitialControl(this.element);
    }

    /**
     * Build context for the luck template; used by {@link LuckDialog.create}.
     */
    static async prepareContext(actor, roll, messageId) {
        let skillDice = [];
        if (roll.terms.length > 2 && roll.terms[2].results) {
            skillDice = roll.terms[2].results.map((r, i) => ({
                result: r.result,
                total: r.result,
                n: i + 1,
                isHit: Boolean(r.success)
            }));
        }

        const message = game.messages.get(messageId);
        const flags = message.flags.sla || {};
        if (flags.luckSpent) {
            notify.warn('SLA.Notify.Chat.LuckAlreadySpent');
            return null;
        }

        const rofRerollSD = flags.rofRerollSD || false;
        const rofRerollSkills = flags.rofRerollSkills || [];

        skillDice.forEach((d, i) => {
            if (rofRerollSkills.includes(i)) {
                d.disabled = true;
                d.isHit = false;
                d.tooltip = game.i18n.localize('SLA.LuckDialog.AlreadyRerolled');
            }
        });

        return {
            luck: actor.system.stats.luck,
            skillDice: skillDice,
            rofRerollSD: rofRerollSD
        };
    }

    /**
     * Factory method to create and render the dialog.
     */
    static async create(actor, roll, messageId) {
        const luckContext = await LuckDialog.prepareContext(actor, roll, messageId);
        if (!luckContext) return;

        const dlg = new LuckDialog(actor, roll, messageId, luckContext, {});
        await dlg.render(true);
        return dlg;
    }

    _resolveDamageDisplay(formula, minDamage = 0) {
        return resolveSheetDamageDisplay(formula, this.actor, minDamage);
    }

    async _deductLuck(cost) {
        const current = this.actor.system.stats.luck.value;
        if (current < cost) {
            notify.warn('SLA.Notify.Luck.NotEnough');
            return false;
        }
        await this.actor.update({ 'system.stats.luck.value': current - cost });
        return true;
    }

    async _applyRerollSD() {
        if (!(await this._deductLuck(1))) return;

        const roll = this.roll;
        const successDie = roll.terms[0];
        const newRoll = new Roll('1d10');
        await newRoll.evaluate();

        if (newRoll.terms[0]) {
            newRoll.terms[0].options.appearance = {
                foreground: '#FFFFFF',
                background: '#000000',
                edge: '#333333'
            };
        }

        await showRollAnimation(newRoll, game.messages.get(this.messageId), game.user, game.dice3d);
        const newResult = newRoll.terms[0].results[0];

        successDie.results[0] = newResult;

        this._updateRollTotal(roll);

        await this._updateMessage(roll, t('SLA.LuckDialog.Flavor.RerolledSd'));
    }

    async _applyModifier(amount) {
        if (!(await this._deductLuck(amount))) return;

        const roll = this.roll;

        roll.terms.push(new foundry.dice.terms.OperatorTerm({ operator: '+' }));
        roll.terms.push(new foundry.dice.terms.NumericTerm({ number: amount, options: { flavor: 'Luck' } }));

        this._updateRollTotal(roll);
        await this._updateMessage(roll, t('SLA.LuckDialog.Flavor.AddedModifier', { amount }));
    }

    async _applyRerollSkill(indices) {
        if (!(await this._deductLuck(1))) return;

        const roll = this.roll;

        const skillDieTerm = roll.terms[2];
        if (!skillDieTerm) return;

        for (const index of indices) {
            if (skillDieTerm.results[index]) {
                const subRoll = new Roll('1d10');
                await subRoll.evaluate();

                await showRollAnimation(subRoll, game.messages.get(this.messageId), game.user, game.dice3d);

                skillDieTerm.results[index] = subRoll.terms[0].results[0];
            }
        }

        this._updateRollTotal(roll);
        await this._updateMessage(roll, t('SLA.LuckDialog.Flavor.RerolledSkillDice', { n: indices.length }));
    }

    /**
     * A Luck reroll that brings a weapon attack to 4+ hits applies the head wound, as the original roll does, through
     * the same path (the attacker writes it, or the active GM does). The card records the wound once
     * (`flags.sla.headWoundApplied`), so a later reroll does not apply it again.
     * @returns {Promise<{ outcome: string, recorded: boolean } | null>} null when the wound is not due.
     */
    async _applyLuckHeadWound(result, flags) {
        if (!flags.isWeapon) return null;
        const due = headWoundDueAfterRecalc({
            isSuccess: result.isSuccess,
            successThroughExperience: result.successThroughExperience,
            skillHits: result.skillHits,
            headWoundApplied: flags.headWoundApplied === true
        });
        if (!due) return null;

        // The targets the card recorded when it was posted (GM-written), never the flags a player can edit.
        const ledger = game.settings.get('sla-industries', ATTACK_TARGET_LEDGER_SETTING) ?? {};
        const [targetUuid] = recordedTargetsFor(ledger, this.messageId) ?? [];
        const targetDoc = targetUuid ? await fromUuid(targetUuid) : null;
        const targetActor = targetDoc?.documentName === 'Token' ? targetDoc.actor : targetDoc;

        const outcome = await applyHeadWoundToTarget(targetActor, this.actor);
        return { outcome, recorded: isHeadWoundRecorded(outcome) };
    }

    _updateRollTotal(roll) {
        roll._total = roll._evaluateTotal();
    }

    async _updateMessage(roll, flavorUpdate) {
        const message = game.messages.get(this.messageId);

        const flags = message.flags.sla || {};
        const baseModifier = flags.baseModifier || 0;

        let luckBonus = 0;
        if (roll.terms.length > 3) {
            for (let i = 3; i < roll.terms.length; i++) {
                if (
                    roll.terms[i] instanceof foundry.dice.terms.NumericTerm &&
                    roll.terms[i].options.flavor === 'Luck'
                ) {
                    luckBonus += roll.terms[i].number;
                }
            }
        }

        const tn = flags.tn != null ? Number(flags.tn) : 10;
        const result = calculateRollResult(roll, baseModifier, tn, buildRecalcOptions(flags, luckBonus));

        let mosEffectText;
        let mosDamageBonus = 0;
        let mosHasChoice = false;
        let mosChoiceType = '';
        let mosChoiceDmg = 0;

        if (flags.isEbb) {
            const skillHits = result.skillHits;
            const attackMos = normalizeEbbEffect(flags.ebbEffect) === 'damage';
            const resource = resolveEbbResourceLabel(this.actor.system);
            mosEffectText = result.isSuccess ? t('SLA.Chat.Outcome.StandardSuccess') : t('SLA.Chat.Outcome.Failed');
            mosDamageBonus = getEbbMosDamageBonus(result.isSuccess, skillHits, flags.ebbEffect);
            if (result.isSuccess) {
                if (skillHits === 2) {
                    mosEffectText = attackMos
                        ? t('SLA.Chat.Outcome.PlusOneDamageEffect')
                        : t('SLA.Chat.Outcome.StandardSuccess');
                } else if (skillHits === 3) {
                    mosEffectText = ebbMos3ReuseText();
                } else if (skillHits >= 4) {
                    mosEffectText = `${strong(t('SLA.Chat.Outcome.Critical'), 'success')} ${t('SLA.Chat.Outcome.CriticalRegain', { resource: esc(resource) })}`;
                }
            }
        } else if (flags.isWeapon) {
            const mos = getMOS(result);
            mosEffectText = mos.effect;
            mosDamageBonus = mos.damageBonus;
            mosHasChoice = mos.hasChoice;
            mosChoiceType = mos.choiceType;
            mosChoiceDmg = mos.choiceDmg;
        } else {
            // Plain skill check: report the margin only, never damage.
            mosEffectText = result.isSuccess
                ? t('SLA.Chat.Outcome.Margin', { n: result.skillHits })
                : t('SLA.Chat.Outcome.Failed');
        }

        const headWound = await this._applyLuckHeadWound(result, flags);
        if (headWound?.outcome === 'no-gm') {
            flavorUpdate = [flavorUpdate, tone(t('SLA.Chat.Note.HeadWoundNoGm'), 'danger')].filter(Boolean).join(' ');
        }

        if (result.successThroughExperience) {
            if (flavorUpdate) flavorUpdate += ` | ${t('SLA.Chat.Outcome.SuccessThroughExperience')}`;
            else flavorUpdate = t('SLA.Chat.Outcome.SuccessThroughExperience');
        }

        const { formula: finalDmgFormula } = resolveRerollDamage(flags, mosDamageBonus);

        const showButton = result.isSuccess && finalDmgFormula && finalDmgFormula !== '0';

        const templateData = {
            outcome: result.isSuccess ? 'success' : 'fail',
            itemName: flags.itemName || 'SKILL',
            successTotal: result.total,
            tooltip: generateDiceTooltip(roll, baseModifier, luckBonus),
            skillDice: result.skillDiceData,
            notes: flavorUpdate,
            showDamageButton: showButton,
            dmgFormula: finalDmgFormula,
            dmgDisplay: this._resolveDamageDisplay(finalDmgFormula, buildWeaponCardContext(flags).minDamage),
            ...buildWeaponCardContext(flags),
            mos: {
                isSuccess: result.isSuccess,
                hits: result.skillHits,
                effect: mosEffectText,
                hasChoice: mosHasChoice,
                choiceType: mosChoiceType,
                choiceDmg: mosChoiceDmg
            },
            luckSpent: true,
            canUseLuck: this.actor.system.stats.luck.value > 0,
            luckValue: this.actor.system.stats.luck.value,
            actorUuid: this.actor.uuid
        };

        const chatContent = await foundry.applications.handlebars.renderTemplate(
            'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
            templateData
        );

        const messageUpdate = {
            content: chatContent,
            rolls: [JSON.stringify(roll)],
            'flags.sla.luckSpent': true
        };
        if (headWound?.recorded) messageUpdate['flags.sla.headWoundApplied'] = true;
        await message.update(messageUpdate);

        if (flags.isEbb) {
            await syncEbbCriticalFlux(
                message,
                this.actor,
                message.flags?.sla ?? flags,
                result.isSuccess,
                result.skillHits
            );
        }
    }
}
