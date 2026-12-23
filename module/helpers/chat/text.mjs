/**
 * Text for chat messages.
 *
 * Chat message content is built when the message is created and then stored, so it is written in the language of the
 * user who made the roll, and old messages keep their text. Build every phrase with {@link t} (a language key plus
 * `{placeholders}`), never as an English literal, and pass any name that came from the world (actors, items, targets)
 * through {@link esc} before putting it into HTML: chat templates print notes and effect text unescaped.
 */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Localize a key. Without a running Foundry (a plain Node unit test) it returns the key, so pure helpers keep working.
 * @param {string} key A `SLA.Chat.*` language key.
 * @param {Record<string, unknown>} [data] Values for the message's `{placeholders}`.
 * @returns {string}
 */
export function t(key, data) {
    const i18n = globalThis.game?.i18n;
    if (!i18n) return key;
    return data === undefined ? i18n.localize(key) : i18n.format(key, data);
}

/**
 * Escape text for safe use inside HTML (names of actors, items and targets are typed by users).
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

/**
 * Emphasis used in chat notes and outcomes, optionally coloured by a `sla-text-*` class.
 * @param {string} html Already-escaped text.
 * @param {'success'|'warning'|'danger'|'info'} [tone]
 */
export function strong(html, tone) {
    return tone ? `<strong class="sla-text-${tone}">${html}</strong>` : `<strong>${html}</strong>`;
}

/** Same as {@link strong} but for a coloured `<span>` (flavor lines). */
export function tone(html, name) {
    return `<span class="sla-text-${name}">${html}</span>`;
}

/**
 * Markup the chat helpers themselves write into notes: emphasis, coloured spans and line breaks. Anything else in a
 * note is text, not markup.
 */
const CHAT_NOTE_TAG =
    /<\/?(?:strong(?: class="sla-text-(?:success|warning|danger|info)")?|span(?: class="sla-text-[a-z]+")?|br\/?)>/gi;

/**
 * Keep the markup the chat helpers write and escape every other tag. The notes of a weapon card are printed unescaped
 * (`{{{notes}}}`), and their stored flags can be edited by the player who owns the card, so a note must not carry an
 * arbitrary tag, such as an image tag with an event handler.
 * @param {unknown} html
 * @returns {string}
 */
export function sanitizeChatHtml(html) {
    const text = String(html ?? '');
    let out = '';
    let last = 0;
    for (const match of text.matchAll(/<[^>]*>/g)) {
        const tag = match[0];
        out += text.slice(last, match.index);
        out += CHAT_NOTE_TAG.test(tag) ? tag : tag.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        CHAT_NOTE_TAG.lastIndex = 0;
        last = match.index + tag.length;
    }
    return out + text.slice(last);
}
