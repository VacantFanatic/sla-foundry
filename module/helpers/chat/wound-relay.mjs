/**
 * Issue #516: tactical wound updates on a target the rolling user does not own.
 *
 * A player cannot update an actor they do not own, so the wound flags are relayed to the active GM over the same
 * system socket event the other cross-owner relays use (money ledger, head wound). The GM never trusts a target id
 * in the payload: it looks up the chat card, requires the card's author to be the sender, requires the sender to own
 * the card's attacker, and takes the target from the card's own targets. The decision functions are pure so unit
 * tests can import them without Foundry; only the relay helpers touch `game`.
 */

import { ATTACK_TARGET_LEDGER_SETTING, recordedTargetsFor } from './attack-target-ledger.mjs';

export const WOUND_RELAY_SOCKET_EVENT = 'system.sla-industries';
export const WOUND_RELAY_SOCKET_ACTION = 'applyWoundUpdates';

const WOUND_FLAG_KEYS = new Set([
    'system.wounds.head',
    'system.wounds.torso',
    'system.wounds.lArm',
    'system.wounds.rArm',
    'system.wounds.lLeg',
    'system.wounds.rLeg'
]);

/**
 * How a wound update should be written.
 * @returns {'direct'|'relay'|'blocked'}
 *   direct: the rolling user can update the target.
 *   relay: send it to the active GM.
 *   blocked: neither is possible (no GM online).
 */
export function decideWoundWrite({ canModify, hasActiveGM }) {
    if (canModify) return 'direct';
    return hasActiveGM ? 'relay' : 'blocked';
}

/** Keep only wound flags set to `true`. Anything else (other paths, other values) is dropped. */
export function sanitizeWoundUpdates(updates) {
    const out = {};
    if (!updates || typeof updates !== 'object') return out;
    for (const [key, value] of Object.entries(updates)) {
        if (WOUND_FLAG_KEYS.has(key) && value === true) out[key] = true;
    }
    return out;
}

/**
 * The relay payload, or null when no valid wound flag is left to relay. It names the chat card, not the target.
 * @param {{ messageId: string, updates: object }} args
 */
export function buildWoundRelayMessage({ messageId, updates }) {
    const sanitized = sanitizeWoundUpdates(updates);
    if (Object.keys(sanitized).length === 0) return null;
    return { action: WOUND_RELAY_SOCKET_ACTION, messageId, updates: sanitized };
}

/**
 * Active-GM check: the target UUID the card authorises, or null. Only the card's author may relay for it, the author
 * must own the attacker, and the target is the first target the GM recorded when the card was created (never a
 * payload value, and never the card's own flags, which the author can edit).
 *
 * @param {{ cardAuthorId: string, senderId: string, attackerOwnedBySender: boolean, targets: unknown }} args
 * @returns {string|null}
 */
export function resolveWoundRelayTarget({ cardAuthorId, senderId, attackerOwnedBySender, targets }) {
    if (!senderId || cardAuthorId !== senderId) return null;
    if (attackerOwnedBySender !== true) return null;
    const first = Array.isArray(targets) ? targets[0] : null;
    return typeof first === 'string' && first.length > 0 ? first : null;
}

/** Player side: emit the wound flags for a chat card to the active GM. Returns false when nothing valid was sent. */
export function relayWoundUpdates(messageId, updates) {
    const message = buildWoundRelayMessage({ messageId, updates });
    if (!message) return false;
    game.socket.emit(WOUND_RELAY_SOCKET_EVENT, message);
    return true;
}

/**
 * Active-GM side. Accepts only "set these wound flags on the target of this card", sent by the card's author.
 * Fails closed when the socket does not say who sent the message.
 */
export async function handleWoundRelaySocketMessage(data, senderId) {
    if (data?.action !== WOUND_RELAY_SOCKET_ACTION) return;
    if (!game.user.isActiveGM) return;
    if (typeof data.messageId !== 'string') return;
    const updates = sanitizeWoundUpdates(data.updates);
    if (Object.keys(updates).length === 0) return;

    const card = game.messages.get(data.messageId);
    const sender = senderId ? game.users.get(senderId) : null;
    if (!card || !sender) return;

    // The targets come from the GM's record taken when the card was created, not from the card's own flags.
    const ledger = game.settings.get('sla-industries', ATTACK_TARGET_LEDGER_SETTING);
    const attacker = ChatMessage.getSpeakerActor(card.speaker);
    const targetUuid = resolveWoundRelayTarget({
        cardAuthorId: card.author?.id ?? card.user?.id,
        senderId,
        attackerOwnedBySender: Boolean(attacker?.testUserPermission(sender, 'OWNER')),
        targets: recordedTargetsFor(ledger, data.messageId)
    });
    if (!targetUuid) return;

    try {
        const doc = await fromUuid(targetUuid);
        // A token UUID resolves to a TokenDocument; unwrap it to its actor.
        const actor = doc?.documentName === 'Token' ? doc.actor : doc;
        if (actor?.documentName !== 'Actor') return;
        await actor.update(updates);
    } catch (err) {
        console.error('SLA | Failed to apply relayed wound update', err);
    }
}

/** Registered once on `ready` (see module/sla-industries.mjs). */
export function registerWoundRelaySocket() {
    game.socket.on(WOUND_RELAY_SOCKET_EVENT, handleWoundRelaySocketMessage);
}
