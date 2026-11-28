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

/** Controls a user would type into, in DOM order. */
export const INITIAL_FOCUS_CONTROLS =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
/** The dialog's primary action, used when it has no text-entry control. */
export const INITIAL_FOCUS_PRIMARY = '.sla-dialog-btn--primary:not([disabled])';

/**
 * Chooses where focus should start when a dialog opens: its first field, else its primary button.
 * @param {ParentNode} root
 * @returns {HTMLElement|null}
 */
export function pickInitialFocusTarget(root) {
    return root.querySelector(INITIAL_FOCUS_CONTROLS) ?? root.querySelector(INITIAL_FOCUS_PRIMARY);
}

/** Moves focus into a newly opened dialog (call on first render only). @param {ParentNode} root */
export function focusInitialControl(root) {
    pickInitialFocusTarget(root)?.focus({ preventScroll: true });
}

/**
 * The element that had focus before a dialog opened, so it can be restored on close.
 * @returns {HTMLElement|null}
 */
export function captureReturnFocus() {
    const el = globalThis.document?.activeElement;
    return el instanceof HTMLElement && el !== globalThis.document.body ? el : null;
}

/** Returns focus to where the user was, if that element still exists. @param {HTMLElement|null} el */
export function restoreReturnFocus(el) {
    if (el?.isConnected) el.focus({ preventScroll: true });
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
