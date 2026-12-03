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
 * A user's "Blind GM Roll" header toggle makes every roll that did not ask for a specific mode blind.
 *
 * @param {string | undefined | null} requested
 * @param {boolean} blindToggle
 * @returns {string | undefined | null}
 */
export function applyBlindToggle(requested, blindToggle) {
    if (requested) return requested;
    return blindToggle ? 'blind' : requested;
}

/**
 * Resolve a roll's message mode from Foundry's live configuration. Order: an explicit request, then
 * the user's Blind GM Roll toggle, then the chat bar's mode (`core.messageMode`).
 *
 * @param {string | undefined | null} [requested]
 * @returns {string}
 */
export function resolveRollMode(requested) {
    const withToggle = applyBlindToggle(requested, Boolean(game.settings.get('sla-industries', 'blindRollToggle')));
    return resolveMessageMode(withToggle, CONFIG.ChatMessage.modes, game.settings.get('core', 'messageMode'));
}

/**
 * Choices for a "Roll Visibility" select. "Public as Character" (`ic`) is left out because chat
 * cards in this system always show the character name.
 *
 * @param {Record<string, { label?: string }>} modes `CONFIG.ChatMessage.modes`
 * @param {(key: string) => string} localize
 * @param {string} selected mode to preselect
 * @param {Record<string, string>} [labelKeys] language keys that replace a mode's core label
 * @returns {{ value: string, label: string, selected: boolean }[]}
 */
export function buildVisibilityChoices(modes, localize, selected, labelKeys = {}) {
    return Object.entries(modes ?? {})
        .filter(([value]) => value !== 'ic')
        .map(([value, mode]) => ({
            value,
            label: labelKeys[value] ? localize(labelKeys[value]) : mode?.label ? localize(mode.label) : value,
            selected: value === selected
        }));
}

/**
 * Plain-language labels that say who sees the roll. Core's "Private GM Roll" and "Blind GM Roll"
 * read almost the same, so the system names each choice by its audience instead.
 */
export const VISIBILITY_LABEL_KEYS = {
    public: 'SLA.RollVisibility.Mode.public',
    gm: 'SLA.RollVisibility.Mode.gm',
    blind: 'SLA.RollVisibility.Mode.blind',
    self: 'SLA.RollVisibility.Mode.self'
};

/**
 * Visibility choices from Foundry's live configuration.
 *
 * @param {string} [selected] mode to preselect; defaults to the mode a roll would use now
 * @returns {{ value: string, label: string, selected: boolean }[]}
 */
export function getVisibilityChoices(selected) {
    return buildVisibilityChoices(
        CONFIG.ChatMessage.modes,
        (key) => game.i18n.localize(key),
        resolveRollMode(selected),
        VISIBILITY_LABEL_KEYS
    );
}

/**
 * Which badge a GM sees on a non-public roll card. Players never see one.
 *
 * @param {{ blind?: boolean, whisper?: string[], author?: { id?: string } } | null} message
 * @param {{ isGM?: boolean }} user
 * @returns {'blind' | 'gm' | 'self' | null}
 */
export function getVisibilityBadge(message, user) {
    if (!user?.isGM) return null;
    const mode = getMessageMode(message);
    return mode === 'public' ? null : mode;
}

/**
 * Whether to replace a card with the "Blind roll — result hidden" placeholder: the non-GM roller of
 * a blind message, who is not allowed to see the result.
 *
 * @param {{ blind?: boolean, author?: { id?: string } } | null} message
 * @param {{ id?: string, isGM?: boolean }} user
 * @returns {boolean}
 */
export function shouldShowBlindPlaceholder(message, user) {
    return Boolean(message?.blind && !user?.isGM && message.author?.id && message.author.id === user?.id);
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

/**
 * Read the "Roll Visibility" select from a roll dialog form; undefined when the form has none.
 *
 * @param {{ elements?: { messageMode?: { value?: string } } } | null | undefined} form
 * @returns {string | undefined}
 */
export function readMessageModeFromForm(form) {
    return form?.elements?.messageMode?.value || undefined;
}
