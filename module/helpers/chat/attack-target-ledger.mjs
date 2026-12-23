/**
 * The attack targets a chat card was posted with, kept where its author cannot change them.
 *
 * A chat message's flags belong to its author, so a player can edit the targets on a card they posted. The GM
 * therefore does not trust a card's own `flags.sla.targets` when it applies a relayed wound. The active GM records
 * the targets when each card is created (createChatMessage runs on every client, but only the active GM writes), in
 * a world setting that players cannot write, and the relay checks against that record instead.
 *
 * The record is capped at MAX_LEDGER_ENTRIES cards, oldest first out. A card with no record fails closed.
 */

export const ATTACK_TARGET_LEDGER_SETTING = 'attackTargetLedger';
export const MAX_LEDGER_ENTRIES = 200;

/**
 * Return a new ledger with the card's targets recorded. Cards with no valid target are not recorded.
 * @param {Record<string, string[]>} ledger
 * @param {string} messageId
 * @param {unknown} targets
 */
export function recordAttackTargets(ledger, messageId, targets) {
    const valid = Array.isArray(targets) && targets.every((t) => typeof t === 'string' && t.length > 0);
    if (!messageId || !valid || targets.length === 0) return ledger ?? {};
    const next = { ...(ledger ?? {}) };
    delete next[messageId];
    next[messageId] = [...targets];
    const ids = Object.keys(next);
    for (const id of ids.slice(0, Math.max(0, ids.length - MAX_LEDGER_ENTRIES))) delete next[id];
    return next;
}

/**
 * The targets recorded for a card, or null when the card was never recorded.
 * @param {Record<string, string[]>} ledger
 * @param {string} messageId
 * @returns {string[]|null}
 */
export function recordedTargetsFor(ledger, messageId) {
    const targets = ledger?.[messageId];
    return Array.isArray(targets) && targets.length > 0 ? targets : null;
}

/** Active-GM side: record a card's targets as it is created. Other clients do nothing. */
export async function recordCardTargetsOnCreate(message) {
    if (!game.user?.isActiveGM) return;
    const targets = message?.flags?.sla?.targets;
    if (!Array.isArray(targets) || targets.length === 0) return;
    const ledger = game.settings.get('sla-industries', ATTACK_TARGET_LEDGER_SETTING) ?? {};
    const next = recordAttackTargets(ledger, message.id, targets);
    if (next !== ledger) await game.settings.set('sla-industries', ATTACK_TARGET_LEDGER_SETTING, next);
}

/** Register the ledger setting and the create hook. Called once from init. */
export function registerAttackTargetLedger() {
    game.settings.register('sla-industries', ATTACK_TARGET_LEDGER_SETTING, {
        scope: 'world',
        config: false,
        type: Object,
        default: {}
    });
    Hooks.on('createChatMessage', (message) => {
        recordCardTargetsOnCreate(message).catch((err) => console.error('SLA | Failed to record attack targets', err));
    });
}
