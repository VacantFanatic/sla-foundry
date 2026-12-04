/**
 * Keyboard operability for the actor sheet's icon actions.
 *
 * The sheets use `<a class="rollable">`, `<a class="item-edit">`, condition toggles, wound slots
 * and similar controls with no `href`. Those are neither in the Tab order nor activatable with
 * Enter/Space, so a keyboard-only user could not roll, edit, equip or delete anything. The
 * sheet's click handler (`handleSheetClick`) is delegated on `click`, so the least invasive fix
 * is to make each such control focusable, expose it as a button, and turn Enter/Space into a real
 * `click` event on it — reusing the existing handler rather than duplicating it.
 *
 * Sheets re-render after most actions, which would drop focus to the document body. When a
 * control was activated by keyboard, focus is restored to its replacement after the next render.
 */

/** Selectors for sheet controls that act on click. Order matters for focus restoration. */
export const SHEET_ACTION_PARTS = Object.freeze([
    '.sla-wound-diagram__slot[data-wound]',
    '.condition-toggle:not(.condition-automatic)',
    '.item-roll-damage',
    '.item-reload',
    '.item-toggle',
    '.item-stash',
    '.item-use-drug',
    '.item-use-toxicant',
    '.item-edit',
    '.item-delete',
    '.item-create',
    '.sla-effect-toggle',
    '.chip-delete',
    '.open-compendium',
    'img[data-edit]',
    '.rollable'
]);

export const SHEET_ACTION_SELECTOR = SHEET_ACTION_PARTS.join(', ');

/** Attributes that distinguish otherwise identical controls (e.g. two condition toggles). */
const IDENTITY_ATTRS = Object.freeze([
    'data-condition',
    'data-wound',
    'data-roll-type',
    'data-key',
    'data-type',
    'data-effect-id'
]);

const NATIVE_ACTIVATABLE_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);

/** @type {WeakMap<Element, ReturnType<typeof actionFocusKey>>} */
const pendingFocus = new WeakMap();

/**
 * @param {string} key - `KeyboardEvent.key`
 * @returns {boolean} True for the keys that activate a button (Enter and Space).
 */
export function isActivationKey(key) {
    return key === 'Enter' || key === ' ' || key === 'Spacebar';
}

/**
 * Whether the browser already makes this element keyboard-activatable.
 * @param {Element} el
 */
export function isNativelyActivatable(el) {
    if (NATIVE_ACTIVATABLE_TAGS.has(el.tagName)) return true;
    return el.tagName === 'A' && el.hasAttribute('href');
}

/**
 * Describes a control well enough to find its replacement after the sheet re-renders.
 * @param {Element} el
 */
export function actionFocusKey(el) {
    const part = SHEET_ACTION_PARTS.find((selector) => el.matches(selector)) ?? null;
    const row = el.closest('[data-item-id]');
    const attrs = IDENTITY_ATTRS.filter((name) => el.hasAttribute(name)).map((name) => [name, el.getAttribute(name)]);
    return { part, itemId: row?.getAttribute('data-item-id') ?? null, attrs };
}

/**
 * @param {ParentNode} root
 * @param {ReturnType<typeof actionFocusKey>} key
 * @returns {HTMLElement|SVGElement|null}
 */
export function findActionByFocusKey(root, key) {
    if (!key?.part) return null;
    for (const candidate of root.querySelectorAll(key.part)) {
        const row = candidate.closest('[data-item-id]');
        if ((row?.getAttribute('data-item-id') ?? null) !== key.itemId) continue;
        if (key.attrs.every(([name, value]) => candidate.getAttribute(name) === value)) return candidate;
    }
    return null;
}

/**
 * Makes every sheet action focusable and button-like, and restores focus after a keyboard
 * activation caused a re-render. Safe to call on every render.
 * @param {HTMLElement} root
 * @returns {number} How many controls were made keyboard-operable.
 */
export function makeSheetActionsKeyboardOperable(root) {
    let count = 0;
    for (const el of root.querySelectorAll(SHEET_ACTION_SELECTOR)) {
        if (isNativelyActivatable(el)) continue;
        el.setAttribute('data-sla-action', '');
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
        if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
        if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) {
            const title = el.getAttribute('title');
            if (title) el.setAttribute('aria-label', title);
        }
        count++;
    }

    const key = pendingFocus.get(root);
    if (key) {
        pendingFocus.delete(root);
        const target = findActionByFocusKey(root, key);
        if (target instanceof HTMLElement || target instanceof SVGElement) target.focus({ preventScroll: true });
    }
    return count;
}

/**
 * Turns Enter/Space on a sheet action into a click, so the sheet's delegated click handler runs.
 * @param {HTMLElement} root
 * @param {AbortSignal} signal
 */
export function bindSheetActionKeyboard(root, signal) {
    root.addEventListener(
        'keydown',
        (event) => {
            if (!isActivationKey(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
            const target = event.target;
            if (!(target instanceof Element) || !target.matches('[data-sla-action]')) return;
            event.preventDefault();
            pendingFocus.set(root, actionFocusKey(target));
            target.dispatchEvent(
                new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: globalThis.window })
            );
        },
        { signal }
    );
}
