/**
 * Sections the actor sheet reads as objects. A vehicle has none of them in its schema,
 * so the sheet needs an empty object for each. These fallbacks belong on the sheet's own
 * copy, never on the document: writing them into actor.system during render changes the
 * in-memory document that other renders and the combat HUD also read.
 */
const RENDER_OBJECT_KEYS = ['stats', 'ratings', 'wounds', 'move', 'conditions'];

/**
 * Build the object the actor sheet template reads as `system`, without touching the document.
 * Schema fields are own properties of a TypeDataModel, so a shallow copy keeps every value
 * the templates read, and the fallbacks go only on the copy.
 *
 * @param {object} system - actor.system (or any object with the same shape)
 * @returns {object} a new object; the input is not modified
 */
export function renderSystemView(system) {
    const view = { ...system };
    for (const key of RENDER_OBJECT_KEYS) {
        view[key] = system[key] || {};
    }
    return view;
}
