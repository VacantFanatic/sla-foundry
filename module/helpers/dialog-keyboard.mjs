/**
 * Escape-to-close for the system's ApplicationV2-based dialogs (XPDialog, LuckDialog,
 * SlaSimpleContentDialog — which also hosts the Attack/Reload dialog content). Foundry's
 * plain `ApplicationV2` (unlike `Dialog`/`DialogV2`) does not bind Escape by default, so
 * without this, Escape does nothing on any of the system's own dialogs.
 */

/**
 * Binds a keydown listener that closes the dialog on Escape.
 * @param {HTMLElement} root
 * @param {AbortSignal} signal
 * @param {() => void} onClose
 */
export function bindEscapeToClose(root, signal, onClose) {
    root.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            onClose();
        },
        { signal }
    );
}

/** `<input type>` values where Enter means "submit", i.e. free-text style fields. */
const ENTER_SUBMIT_INPUT_TYPES = new Set(['text', 'number', 'search', 'tel', 'url', 'email', 'password', '']);

/**
 * Whether a keydown should confirm the dialog: Enter in a free-text style `<input>` (not a
 * button, select, textarea, checkbox or radio, which use Enter for their own purposes, and not
 * an IME composition commit).
 * @param {{ key: string, isComposing?: boolean, repeat?: boolean, target?: { tagName?: string, type?: string } | null }} event
 * @returns {boolean}
 */
export function shouldConfirmOnEnter(event) {
    if (event.key !== 'Enter' || event.isComposing || event.repeat) return false;
    const target = event.target;
    if (target?.tagName !== 'INPUT') return false;
    return ENTER_SUBMIT_INPUT_TYPES.has((target.type ?? '').toLowerCase());
}

/**
 * Makes Enter in a dialog's text/number field confirm the dialog instead of letting the browser
 * submit the dialog's `<form>` natively, which navigates the page to `?field=value` and reloads
 * the whole Foundry UI (issue #429). Also blocks any other native form submission as a backstop.
 * @param {HTMLElement} root
 * @param {AbortSignal} signal
 * @param {() => void} onConfirm
 */
export function bindEnterToConfirm(root, signal, onConfirm) {
    root.addEventListener(
        'keydown',
        (event) => {
            if (!shouldConfirmOnEnter(event)) return;
            event.preventDefault();
            event.stopPropagation();
            onConfirm();
        },
        { signal }
    );
    root.addEventListener('submit', (event) => event.preventDefault(), { signal });
}
