/**
 * Issue #516: tactical wound updates on a target the rolling user does not own.
 *
 * A player cannot update an actor they do not own, so the wound flags are relayed to the active GM over the same
 * system socket event the other cross-owner relays use (money ledger, head wound). The decision and the message
 * shape are pure so unit tests can import them without Foundry; only the relay helpers touch `game`.
 */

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

/** The relay payload, or null when no valid wound flag is left to relay. */
export function buildWoundRelayMessage({ actorUuid, updates }) {
    const sanitized = sanitizeWoundUpdates(updates);
    if (Object.keys(sanitized).length === 0) return null;
    return { action: WOUND_RELAY_SOCKET_ACTION, actorUuid, updates: sanitized };
}

/** Player side: emit the wound flags to the active GM. Returns false when nothing valid was sent. */
export function relayWoundUpdates(actorUuid, updates) {
    const message = buildWoundRelayMessage({ actorUuid, updates });
    if (!message) return false;
    game.socket.emit(WOUND_RELAY_SOCKET_EVENT, message);
    return true;
}

/**
 * Active-GM side. Accepts only "set these wound flags on this actor"; anything else is ignored.
 */
export async function handleWoundRelaySocketMessage(data) {
    if (data?.action !== WOUND_RELAY_SOCKET_ACTION) return;
    if (!game.user.isActiveGM) return;
    if (typeof data.actorUuid !== 'string') return;
    const updates = sanitizeWoundUpdates(data.updates);
    if (Object.keys(updates).length === 0) return;
    try {
        const doc = await fromUuid(data.actorUuid);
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
