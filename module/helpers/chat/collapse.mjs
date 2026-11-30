/**
 * Collapsible chat cards: every `.sla-chat-card` renders collapsed (header only) and expands when
 * its header is clicked. Expanded state is remembered per message for the session so a re-render
 * (e.g. after Luck / Undo updates the message) does not snap an open card shut.
 */

/** @type {Set<string>} ids of messages the user has expanded this session */
const expandedMessages = new Set();

/**
 * @param {Element|null} card
 * @returns {Element|null} the card's header (first element child)
 */
export function getCardHeader(card) {
    return card?.firstElementChild ?? null;
}

/**
 * @param {Element|null} card
 * @param {boolean} expanded
 */
export function setCardExpanded(card, expanded) {
    if (!card) return;
    card.classList.toggle('is-collapsed', !expanded);
    getCardHeader(card)?.setAttribute('aria-expanded', String(expanded));
}

/**
 * Make a card collapsible and apply its remembered (default: collapsed) state.
 * @param {Element|null} card
 * @param {string|null} messageId
 */
export function initCardCollapse(card, messageId) {
    const header = getCardHeader(card);
    if (!card || !header) return;
    card.classList.add('is-collapsible');
    header.classList.add('sla-chat-card__header');
    header.setAttribute('role', 'button');
    header.setAttribute('tabindex', '0');
    setCardExpanded(card, messageId ? expandedMessages.has(messageId) : false);
}

/**
 * @param {Element|null} card
 * @param {string|null} messageId
 * @returns {boolean} new expanded state
 */
export function toggleCard(card, messageId) {
    if (!card) return false;
    const expanded = card.classList.contains('is-collapsed');
    setCardExpanded(card, expanded);
    if (messageId) {
        if (expanded) expandedMessages.add(messageId);
        else expandedMessages.delete(messageId);
    }
    return expanded;
}
