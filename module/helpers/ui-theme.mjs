/**
 * UI theme helpers (pure: no Foundry runtime needed).
 *
 * The per-user `uiTheme` client setting picks the look of every SLA surface. `original` is today's look and adds no
 * class, so existing styles stay untouched. Any other theme adds one class to `document.body`, and
 * `src/scss/global/_theme-<name>.scss` scopes its overrides under it.
 */

/** Themes a user can pick, in the order the settings window lists them. */
export const UI_THEMES = Object.freeze(['original', 'new']);

export const DEFAULT_UI_THEME = 'original';

/** Prefix of the class a non-default theme puts on `document.body`. */
export const UI_THEME_CLASS_PREFIX = 'sla-theme-';

/** @param {unknown} value @returns {string} A known theme name; anything else is Original. */
export function normalizeUiTheme(value) {
    return typeof value === 'string' && UI_THEMES.includes(value) ? value : DEFAULT_UI_THEME;
}

/** @param {unknown} theme @returns {string|null} The body class for a theme, or null for Original. */
export function uiThemeClass(theme) {
    const name = normalizeUiTheme(theme);
    return name === DEFAULT_UI_THEME ? null : `${UI_THEME_CLASS_PREFIX}${name}`;
}

/**
 * Put exactly one theme class on `body` (or none for Original). Other classes on the element are left alone.
 * @param {{ classList: { add(name: string): void, remove(name: string): void } } | null | undefined} body
 * @param {unknown} theme
 */
export function applyUiTheme(body, theme) {
    if (!body?.classList) return;
    const active = uiThemeClass(theme);
    for (const name of UI_THEMES) {
        const cls = uiThemeClass(name);
        if (cls && cls !== active) body.classList.remove(cls);
    }
    if (active) body.classList.add(active);
}
