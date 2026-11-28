/**
 * Per-type theme hooks for the item sheet.
 *
 * The sheet's single template part is mounted with `root: true`, and Foundry then keeps only the
 * template root's *children*: the wrapper `<div class="sla-item-root drug-theme">` the template starts
 * with is discarded. Every `.sla-item-root` / `.<type>-theme` selector (theme tokens, headers, frames,
 * tab layout) therefore has to be put back on the surviving `.window-content` element after each render.
 */

export const ITEM_ROOT_CLASS = 'sla-item-root';

/** @param {string} type Item type, e.g. "drug" */
export function itemThemeClasses(type) {
    return type ? [ITEM_ROOT_CLASS, `${type}-theme`] : [ITEM_ROOT_CLASS];
}

/**
 * @param {HTMLElement|null|undefined} windowContent The application's `.window-content` element
 * @param {string} type Item type
 */
export function applyItemTheme(windowContent, type) {
    if (!windowContent?.classList) return;
    windowContent.classList.add(...itemThemeClasses(type));
    if (type) windowContent.dataset.itemType = type;
}
