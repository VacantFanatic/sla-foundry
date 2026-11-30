import { executeStandardDamageRoll, resolveDamageDisplay } from './chat/damage.mjs';
import { getChatMessageId, handlerEvent, setButtonDisabled } from './chat/dom.mjs';
import { initCardCollapse, toggleCard } from './chat/collapse.mjs';
import { getVisibilityBadge, shouldShowBlindPlaceholder } from './message-mode.mjs';
import {
    onApplyDamage,
    onApplyEbbEffects,
    onChangeDifficulty,
    onLuck,
    onRemoveEbbWounds,
    onRollDamage,
    onToggleRoll,
    onUndoDamage
} from './chat/handlers.mjs';

const CHAT_CLICK_SELECTOR =
    '.chat-btn-wound, .chat-btn-damage, .damage-roll, .apply-damage-btn, .roll-toggle, .chat-btn-luck, .diff-btn, .sla-ebb-apply-effect-btn, .sla-ebb-remove-wounds-btn, .undo-damage-btn';

/** @type {((ev: Event) => void)|null} */
let _chatClickHandler = null;

/** @type {((ev: KeyboardEvent) => void)|null} */
let _chatKeyHandler = null;

export class SLAChat {
    /**
     * @param {ChatMessage} message
     * @param {HTMLElement|JQuery} html
     */
    static applyEbbHealWoundOrLockFromMessage(message, html) {
        const sla = message.flags?.sla;
        if (!sla?.ebbHealWoundMutualExclude) return;
        const used = sla.ebbHealWoundPathUsed;
        if (!used) return;
        const root = html instanceof HTMLElement ? html : html[0];
        const card = root?.querySelector?.('.sla-chat-card');
        if (!card) return;
        SLAChat._applyEbbHealWoundOrLockToCard(card, used);
    }

    /**
     * @param {HTMLElement} card
     * @param {"heal"|"wounds"} pathUsed
     */
    static _applyEbbHealWoundOrLockToCard(card, pathUsed) {
        const healLocksWounds = game.i18n.localize('SLA.EbbHealWoundLockedOtherUsedHeal');
        const woundsLocksHeal = game.i18n.localize('SLA.EbbHealWoundLockedOtherUsedWounds');
        const healAlreadyUsed = game.i18n.localize('SLA.EbbHealWoundHealAlreadyUsed');
        const woundsAlreadyUsed = game.i18n.localize('SLA.EbbHealWoundWoundsAlreadyUsed');
        const healBtns = card.querySelectorAll('.damage-roll');
        const woundBtns = card.querySelectorAll('.sla-ebb-remove-wounds-btn');
        if (pathUsed === 'heal') {
            for (const el of healBtns) setButtonDisabled(el, true, healAlreadyUsed);
            for (const el of woundBtns) setButtonDisabled(el, true, healLocksWounds);
        } else if (pathUsed === 'wounds') {
            for (const el of healBtns) setButtonDisabled(el, true, woundsLocksHeal);
            for (const el of woundBtns) setButtonDisabled(el, true, woundsAlreadyUsed);
        }
    }

    /**
     * @param {ChatMessage} message
     * @param {HTMLElement|JQuery} html
     */
    static applyUndoLockFromMessage(message, html) {
        const undo = message.flags?.sla?.undo;
        if (!undo?.undone) return;
        const root = html instanceof HTMLElement ? html : html[0];
        const btn = root?.querySelector?.('.undo-damage-btn');
        if (!btn) return;
        setButtonDisabled(btn, true, game.i18n.localize('SLA.DamageAlreadyUndone'));
    }

    static _chatCardLockHook(message, html) {
        SLAChat.applyEbbHealWoundOrLockFromMessage(message, html);
        SLAChat.applyUndoLockFromMessage(message, html);
    }

    static _resolveDamageDisplay(formula, actor = null) {
        return resolveDamageDisplay(formula, actor);
    }

    static init() {
        if (_chatClickHandler) {
            document.body.removeEventListener('click', _chatClickHandler);
        }

        _chatClickHandler = (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;

            const header = target.closest('.sla-chat-card.is-collapsible > .sla-chat-card__header');
            if (header && !target.closest('button, a, input, select')) {
                const card = header.parentElement;
                toggleCard(card, getChatMessageId(card));
                return;
            }
            const el = target.closest(CHAT_CLICK_SELECTOR);
            if (!el) return;

            const handlerEv = handlerEvent(ev, el);

            if (el.matches('.chat-btn-wound, .chat-btn-damage, .damage-roll')) {
                void onRollDamage(handlerEv);
            } else if (el.matches('.apply-damage-btn')) {
                void onApplyDamage(handlerEv);
            } else if (el.matches('.sla-ebb-apply-effect-btn')) {
                void onApplyEbbEffects(handlerEv);
            } else if (el.matches('.sla-ebb-remove-wounds-btn')) {
                void onRemoveEbbWounds(handlerEv);
            } else if (el.matches('.roll-toggle')) {
                onToggleRoll(handlerEv);
            } else if (el.matches('.chat-btn-luck')) {
                void onLuck(handlerEv);
            } else if (el.matches('.diff-btn')) {
                void onChangeDifficulty(handlerEv);
            } else if (el.matches('.undo-damage-btn')) {
                void onUndoDamage(handlerEv);
            }
        };

        document.body.addEventListener('click', _chatClickHandler);

        if (_chatKeyHandler) document.body.removeEventListener('keydown', _chatKeyHandler);
        _chatKeyHandler = (ev) => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            const target = ev.target instanceof Element ? ev.target : null;
            const header = target?.closest('.sla-chat-card.is-collapsible > .sla-chat-card__header');
            if (!header || target !== header) return;
            ev.preventDefault();
            toggleCard(header.parentElement, getChatMessageId(header.parentElement));
        };
        document.body.addEventListener('keydown', _chatKeyHandler);

        Hooks.off('renderChatMessage', SLAChat._chatCardLockHook);
        Hooks.on('renderChatMessage', SLAChat._chatCardLockHook);
    }

    static async executeStandardDamageRoll(options) {
        return executeStandardDamageRoll(options);
    }

    /**
     * GM badge on non-public roll cards, and the "result hidden" placeholder for the roller of a blind roll.
     * @param {ChatMessage} message
     * @param {HTMLElement} htmlElement
     */
    static applyRollVisibilityMarkers(message, htmlElement) {
        const badge = getVisibilityBadge(message, game.user);
        if (badge && !htmlElement.querySelector('.sla-visibility-badge')) {
            const el = document.createElement('span');
            el.className = `sla-visibility-badge sla-visibility-badge--${badge}`;
            el.textContent = game.i18n.localize(`SLA.RollVisibility.Badge.${badge}`);
            (htmlElement.querySelector('.message-header') ?? htmlElement).appendChild(el);
        }
        if (shouldShowBlindPlaceholder(message, game.user)) {
            const content = htmlElement.querySelector('.message-content');
            if (content) {
                const p = document.createElement('p');
                p.className = 'sla-blind-placeholder';
                p.textContent = game.i18n.localize('SLA.RollVisibility.BlindPlaceholder');
                content.replaceChildren(p);
            }
        }
    }

    static async onRenderChatMessage(message, html, data) {
        const htmlElement = html instanceof HTMLElement ? html : html[0];
        if (!htmlElement) return;

        SLAChat.applyRollVisibilityMarkers(message, htmlElement);

        for (const card of htmlElement.querySelectorAll('.sla-chat-card')) {
            initCardCollapse(card, message.id);
        }

        const ebbBlock = htmlElement.querySelector('.sla-ebb-effect-actions');
        if (ebbBlock) {
            if (!game.user.isGM) {
                ebbBlock.remove();
            } else {
                const targets = message.flags?.sla?.targets || [];
                if (targets.length > 0) {
                    try {
                        const targetUuid = targets[0];
                        const tokenDocument = await fromUuid(targetUuid);
                        if (tokenDocument) {
                            const ebbTargetBtn = htmlElement.querySelector(
                                '.sla-ebb-apply-effect-btn[data-target="target"]'
                            );
                            if (ebbTargetBtn) {
                                ebbTargetBtn.innerHTML = `<i class="fas fa-crosshairs"></i> Apply effects to ${tokenDocument.name}`;
                                ebbTargetBtn.setAttribute('data-target-uuid', targetUuid);
                            }
                        }
                    } catch (err) {
                        console.error('SLA | Error in onRenderChatMessage (Ebb effect target button):', err);
                    }
                }
            }
        }

        const undoButtons = htmlElement.querySelectorAll('.undo-damage-btn');
        if (undoButtons.length && !game.user.isGM) {
            for (const btn of undoButtons) btn.remove();
        }

        const dmgButtons = htmlElement.querySelectorAll('.apply-damage-btn');
        if (!dmgButtons.length) return;

        if (!game.user.isGM) {
            for (const btn of dmgButtons) btn.remove();
            return;
        }

        const targets = message.flags?.sla?.targets || [];
        if (targets.length > 0) {
            try {
                const targetUuid = targets[0];
                const tokenDocument = await fromUuid(targetUuid);

                if (tokenDocument) {
                    const targetBtn = htmlElement.querySelector('.apply-damage-btn[data-target="target"]');
                    if (targetBtn) {
                        targetBtn.innerHTML = `<i class="fas fa-crosshairs"></i> Apply to ${tokenDocument.name}`;
                        targetBtn.setAttribute('data-target-uuid', targetUuid);
                    }
                }
            } catch (err) {
                console.error('SLA | Error in onRenderChatMessage (target button):', err);
            }
        }
    }
}
