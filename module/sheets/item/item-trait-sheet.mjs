import { SlaItemSheet } from '../item-sheet.mjs';
import { TRAIT_TYPES } from '../../documents/derived/trait-points.mjs';

/** @returns {Record<string, string>} Localized Advantage/Disadvantage labels keyed by type value. */
export function traitTypeLabels() {
    const key = {
        advantage: 'SLA.ItemSheet.Trait.TypeAdvantage',
        disadvantage: 'SLA.ItemSheet.Trait.TypeDisadvantage'
    };
    return Object.fromEntries(TRAIT_TYPES.map((t) => [t, game.i18n.localize(key[t])]));
}

/**
 * Trait item sheet (Application V2).
 * @extends {SlaItemSheet}
 */
export class SlaTraitItemSheet extends SlaItemSheet {
    static useTwoTabs = false;
    static useCataloguePart = false;

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.typeChoices = traitTypeLabels();
        return context;
    }
}
