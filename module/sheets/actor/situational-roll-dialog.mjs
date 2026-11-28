import { SlaSimpleContentDialog } from '../../apps/sla-simple-dialog.mjs';
import { getVisibilityChoices, readMessageModeFromForm } from '../../helpers/message-mode.mjs';
import { parseSituationalModifier } from './roll-math.mjs';

/**
 * Reads the "Situational Modifier (+/-)" input from a confirmed roll dialog.
 * @param {HTMLElement | HTMLFormElement | null} html
 * @returns {number}
 */
export function readSituationalModifier(html) {
    const root = html?.jquery ? html[0] : html;
    const form = root instanceof HTMLFormElement ? root : root?.querySelector?.('form');
    return parseSituationalModifier(form?.elements?.situationalModifier?.value);
}

/**
 * Reads the "Roll Visibility" select from a confirmed roll dialog; undefined when the dialog has none.
 * @param {HTMLElement | HTMLFormElement | null} html
 * @returns {string | undefined}
 */
export function readDialogMessageMode(html) {
    const root = html?.jquery ? html[0] : html;
    const form = root instanceof HTMLFormElement ? root : root?.querySelector?.('form');
    return readMessageModeFromForm(form);
}

/**
 * Pre-roll confirmation dialog with a free-form situational modifier, shared by skill and stat rolls.
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} opts.summary  One-line description of the roll (e.g. "DEX 5 + Rank 2")
 * @param {string} [opts.summaryLabel]
 * @param {string} [opts.initialMode] chat visibility to preselect (e.g. 'blind' for an Alt-click)
 * @param {(situationalModifier: number, messageMode: string | undefined) => void | Promise<void>} opts.onConfirm
 *   `messageMode` is undefined when the user's "ask for roll visibility" setting hides the select
 */
export async function renderSituationalRollDialog({ title, summary, summaryLabel, initialMode, onConfirm }) {
    const askVisibility = game.settings.get('sla-industries', 'askRollVisibility');
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/sla-industries/templates/dialogs/roll-modifier-dialog.hbs',
        {
            summary,
            summaryLabel: summaryLabel ?? game.i18n.localize('SLA.RollModifierDialog.SummaryRoll'),
            visibilityChoices: askVisibility ? getVisibilityChoices(initialMode) : null
        }
    );

    await new SlaSimpleContentDialog({
        title,
        contentHtml: content,
        width: 420,
        classes: ['sla-dialog-window', 'dialog'],
        actionLabel: game.i18n.localize('SLA.Dialog.Roll'),
        onConfirm: (root) => void onConfirm(readSituationalModifier(root), readDialogMessageMode(root))
    }).render(true);
}
