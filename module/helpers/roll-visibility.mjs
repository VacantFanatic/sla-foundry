import { getVisibilityChoices, planStatSkillRoll } from './message-mode.mjs';

/**
 * Ask which visibility a stat or skill roll should use.
 *
 * @returns {Promise<string | null>} the chosen mode, or null when the dialog is dismissed
 */
export async function promptRollVisibility() {
    const options = getVisibilityChoices()
        .map((c) => `<option value="${c.value}"${c.selected ? ' selected' : ''}>${c.label}</option>`)
        .join('');
    const result = await foundry.applications.api.DialogV2.input({
        window: { title: game.i18n.localize('SLA.RollVisibility.PromptTitle') },
        classes: ['sla-dialog-window', 'dialog', 'sla-roll-visibility-prompt'],
        content: `<div class="form-group"><label>${game.i18n.localize('SLA.RollVisibility.Label')}</label><select name="messageMode" class="sla-dialog-select">${options}</select></div>`,
        ok: { label: game.i18n.localize('SLA.RollVisibility.PromptRoll'), icon: 'fa-solid fa-dice-d20' },
        rejectClose: false
    });
    return result?.messageMode ?? null;
}

/**
 * Decide the visibility for a stat or skill roll from the click that started it: Alt-click rolls
 * blind, Shift-click skips the prompt, the "ask" client setting turns the prompt off, and the Blind
 * toggle rolls blind. A roll with no event (hotbar) never prompts.
 *
 * @param {{ altKey?: boolean, shiftKey?: boolean } | null | undefined} event
 * @returns {Promise<{ cancelled: boolean, messageMode: string | undefined }>}
 */
export async function chooseStatSkillVisibility(event) {
    const plan = planStatSkillRoll({
        altKey: event?.altKey,
        shiftKey: event?.shiftKey,
        hasEvent: Boolean(event),
        askSetting: game.settings.get('sla-industries', 'askRollVisibility'),
        blindToggle: game.settings.get('sla-industries', 'blindRollToggle')
    });
    if (!plan.prompt) return { cancelled: false, messageMode: plan.messageMode };
    const messageMode = await promptRollVisibility();
    return messageMode ? { cancelled: false, messageMode } : { cancelled: true, messageMode: undefined };
}
