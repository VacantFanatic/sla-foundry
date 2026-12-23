/**
 * User notifications (the toasts Foundry shows in the corner).
 *
 * Every message goes through here so that all of them are localized: pass a language key (and optionally the
 * values for its `{placeholders}`), never literal text. `tests/unit/notify.test.mjs` fails if a module calls
 * `ui.notifications` directly.
 *
 * Choosing a level:
 *  - `info`  something happened that the user wants confirmed, or a rare piece of guidance. Not for background chatter.
 *  - `warn`  the action was not done and the user can fix it (rules block it, no permission, nothing selected).
 *  - `error` something unexpected failed. Pair it with `console.error` for the details; say what to try, never
 *            "see the console".
 *
 * Wording: sentence case, ends with a full stop, says what happened and, when there is something to do, what to do.
 * No "SLA |" prefix (the system name adds nothing to a toast).
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape every string value of a placeholder map; numbers and other values pass through unchanged. */
export function escapeValues(data) {
    const out = {};
    for (const [key, value] of Object.entries(data)) {
        out[key] = typeof value === 'string' ? value.replace(/[&<>"']/g, (c) => ESCAPES[c]) : value;
    }
    return out;
}

const send =
    (level) =>
    /**
     * @param {string} key A `SLA.Notify.*` language key.
     * @param {Record<string, unknown>} [data] Values for the message's `{placeholders}`.
     * @param {object} [options] Passed to Foundry (e.g. `{ permanent: true }`).
     */
    (key, data, options) => {
        const ui = globalThis.ui;
        const i18n = globalThis.game?.i18n;
        if (!ui?.notifications || !i18n) return undefined; // no UI yet (e.g. a headless unit test)
        // Toasts render their text as HTML, so world-derived values (actor, item and token names) are escaped.
        const text = data === undefined ? i18n.localize(key) : i18n.format(key, escapeValues(data));
        return options === undefined ? ui.notifications[level](text) : ui.notifications[level](text, options);
    };

export const notify = Object.freeze({
    info: send('info'),
    warn: send('warn'),
    error: send('error')
});
