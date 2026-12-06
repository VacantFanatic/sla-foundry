import { isValidScl, normalizeScl } from '../helpers/scl-pure.mjs';
import { notify } from '../helpers/notify.mjs';

/** Update option set by system code (BPN payout, GM override) that has already been validated. */
export const SCL_OPTION = 'slaSclWrite';

export const isSclManual = () => game.settings.get('sla-industries', 'sclManual') === true;

/** Who may edit a character's SCL by hand on the sheet. */
export function canEditScl(actor) {
    if (actor?.type !== 'character') return false;
    return game.user.isGM || (isSclManual() && actor.isOwner);
}

/** Write an SCL value (validated, canonical form). Returns false when rejected. */
export async function setScl(actor, value) {
    const scl = normalizeScl(value);
    if (!scl || !canEditScl(actor)) return false;
    await actor.update({ 'system.bio.scl': scl }, { [SCL_OPTION]: true });
    return true;
}

/** Click-to-edit prompt on the sheet's SCL value. */
export async function promptSclOverride(actor) {
    if (!canEditScl(actor)) return;
    const value = await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize('SLA.ActorSheet.SCLOverrideTitle') },
        content: `<div class="form-group"><label>${game.i18n.localize('SLA.ActorSheet.SCL')}</label><input type="text" name="scl" value="${foundry.utils.escapeHTML(actor.system.bio?.scl ?? '')}" autofocus /></div><p class="hint">${game.i18n.localize('SLA.ActorSheet.SCLOverrideHint')}</p>`,
        ok: { callback: (event, button) => button.form.elements.scl.value },
        rejectClose: false
    });
    if (value === undefined || value === null) return;
    if (!(await setScl(actor, value))) notify.warn('SLA.ActorSheet.SCLInvalid');
}

/** Reject SCL edits from anyone not allowed, and any invalid value, regardless of the sheet UI. */
export function registerSclGuard() {
    Hooks.on('preUpdateActor', (actor, changes, options, userId) => {
        if (!foundry.utils.hasProperty(changes, 'system.bio.scl')) return;
        if (actor.type !== 'character') return;
        const next = foundry.utils.getProperty(changes, 'system.bio.scl');
        if (next === actor.system.bio?.scl) return;
        const user = game.users.get(userId);
        if (!user) return;
        const allowed = user.isGM || (isSclManual() && actor.testUserPermission(user, 'OWNER'));
        if (!allowed || !isValidScl(next)) {
            if (userId === game.user.id) notify.warn('SLA.ActorSheet.SCLRejected');
            return false;
        }
        foundry.utils.setProperty(changes, 'system.bio.scl', normalizeScl(next));
    });
}
