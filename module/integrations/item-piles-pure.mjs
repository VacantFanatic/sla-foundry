/**
 * Item Piles system integration config (pure: no Foundry runtime needed). Registered from `item-piles.mjs` through
 * the `item-piles-ready` hook, the same way the per-system "bridge" modules do it.
 */
import { UNIS_PER_CREDIT } from '../helpers/money-ledger-pure.mjs';

export const ITEM_PILES_INTEGRATION_VERSION = '1.0.0';

/** Item types that are not physical gear: never listed in a merchant or loot pile. */
export const NON_PHYSICAL_ITEM_TYPES = Object.freeze([
    'skill',
    'trait',
    'ebbFormula',
    'discipline',
    'species',
    'package',
    'blueprintNews'
]);

/** Price in primary currency (credits) for an item priced in credits or unis. */
export function itemPriceInCredits(system) {
    const price = Number(system?.price) || 0;
    return system?.priceCurrency === 'unis' ? price / UNIS_PER_CREDIT : price;
}

export function buildItemPilesConfig() {
    return {
        VERSION: ITEM_PILES_INTEGRATION_VERSION,
        ACTOR_CLASS_TYPE: 'npc',
        ITEM_QUANTITY_ATTRIBUTE: 'system.quantity',
        ITEM_PRICE_ATTRIBUTE: 'system.price',
        QUANTITY_FOR_PRICE_ATTRIBUTE: 'system.quantity',
        ITEM_FILTERS: [{ path: 'type', filters: NON_PHYSICAL_ITEM_TYPES.join(',') }],
        ITEM_SIMILARITIES: ['name', 'type'],
        UNSTACKABLE_ITEM_TYPES: ['weapon', 'armor'],
        PILE_DEFAULTS: {},
        CURRENCIES: [
            {
                type: 'attribute',
                name: 'SLA.Ledger.Currency.credits',
                img: 'icons/commodities/currency/coins-assorted-mix-silver.webp',
                abbreviation: '{#}c',
                data: { path: 'system.finance.credits' },
                primary: true,
                exchangeRate: 1
            },
            {
                type: 'attribute',
                name: 'SLA.Ledger.Currency.unis',
                img: 'icons/commodities/currency/coin-engraved-waves-copper.webp',
                abbreviation: '{#}u',
                data: { path: 'system.finance.unis' },
                primary: false,
                exchangeRate: 1 / UNIS_PER_CREDIT
            }
        ],
        ITEM_COST_TRANSFORMER: (item) => itemPriceInCredits(item?.system)
    };
}
