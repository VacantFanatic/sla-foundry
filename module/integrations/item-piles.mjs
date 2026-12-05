/** Register SLA Industries with Item Piles (https://foundryvtt.com/packages/item-piles) when it is installed. */
import { buildItemPilesConfig } from './item-piles-pure.mjs';

export function registerItemPilesIntegration() {
    Hooks.once('item-piles-ready', () => {
        game.itempiles.API.addSystemIntegration(buildItemPilesConfig());
    });
}
