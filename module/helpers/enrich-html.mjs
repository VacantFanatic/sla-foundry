/**
 * Enrich player-editable rich text (actor notes, item descriptions) for display, then clean it.
 *
 * Foundry's `enrichHTML` expands references and inline rolls but keeps the markup the author wrote, so a stored
 * `on*` attribute, a `<script>` element or a `javascript:` link would reach every viewer of the sheet. The sheet
 * templates print the result with triple braces, so the result is cleaned here, with Foundry's own cleaner, before
 * it reaches a template. Editing still goes through the editor, which is unchanged.
 *
 * @param {string} content The stored HTML.
 * @param {object} options Options for `TextEditor.enrichHTML` (e.g. `relativeTo`).
 * @returns {Promise<string>}
 */
export async function enrichCleanHtml(content, options = {}) {
    const enriched = await foundry.applications.ux.TextEditor.enrichHTML(content ?? '', { async: true, ...options });
    return foundry.utils.cleanHTML(enriched);
}
