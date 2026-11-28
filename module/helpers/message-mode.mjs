/**
 * Chat message-mode helpers (issue #420). Every roll posts through `postRollMessage` so its
 * visibility (public / GM / blind / self) is decided in one place. The pure functions take
 * their inputs as arguments so they are unit-testable without Foundry globals.
 */

/**
 * Pick the message mode for a roll: the requested one if it is a known mode, else the fallback.
 *
 * @param {string | undefined | null} requested
 * @param {Record<string, unknown>} validModes `CONFIG.ChatMessage.modes`
 * @param {string} fallback usually the core `messageMode` setting
 * @returns {string}
 */
export function resolveMessageMode(requested, validModes, fallback) {
    if (requested && Object.hasOwn(validModes ?? {}, requested)) return requested;
    return fallback;
}

/**
 * Resolve a roll's message mode from Foundry's live configuration. Without a request, this is the
 * chat bar's mode (`core.messageMode`), so existing behaviour is unchanged.
 *
 * @param {string | undefined | null} [requested]
 * @returns {string}
 */
export function resolveRollMode(requested) {
    return resolveMessageMode(requested, CONFIG.ChatMessage.modes, game.settings.get('core', 'messageMode'));
}

/**
 * Derive the mode a stored message was posted in, so follow-up rolls (damage from a card) can
 * inherit it.
 *
 * @param {{ blind?: boolean, whisper?: string[], author?: { id?: string } } | null | undefined} message
 * @returns {'public' | 'gm' | 'blind' | 'self'}
 */
export function getMessageMode(message) {
    if (!message) return 'public';
    if (message.blind) return 'blind';
    const whisper = message.whisper ?? [];
    if (!whisper.length) return 'public';
    const authorId = message.author?.id;
    if (authorId && whisper.length === 1 && whisper[0] === authorId) return 'self';
    return 'gm';
}

/**
 * Evaluate a roll for a message mode. Blind rolls are not interactive (no manual-dice prompts).
 * Executors evaluate before `toMessage`, so core's own `allowInteractive` handling never runs.
 *
 * @param {{ evaluate: (options: { allowInteractive: boolean }) => Promise<unknown> }} roll
 * @param {string} messageMode
 */
export async function evaluateRoll(roll, messageMode) {
    return roll.evaluate({ allowInteractive: messageMode !== 'blind' });
}

/**
 * Post an evaluated roll as a chat message in the given mode. The single entry point for roll cards.
 *
 * @param {{ toMessage: Function }} roll
 * @param {object} messageData
 * @param {{ messageMode?: string }} [options]
 * @returns {Promise<ChatMessage | object>}
 */
export async function postRollMessage(roll, messageData, { messageMode } = {}) {
    return roll.toMessage(messageData, { messageMode });
}
