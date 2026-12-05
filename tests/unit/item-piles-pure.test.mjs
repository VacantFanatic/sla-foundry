import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
    buildItemPilesConfig,
    itemPriceInCredits,
    NON_PHYSICAL_ITEM_TYPES
} from '../../module/integrations/item-piles-pure.mjs';
import { ITEM_DATA_MODEL_TYPE_KEYS } from '../../module/data/model-type-keys.mjs';

describe('item-piles-pure', () => {
    it('declares credits as the primary currency and unis at 10:1', () => {
        const [credits, unis] = buildItemPilesConfig().CURRENCIES;
        assert.equal(credits.primary, true);
        assert.equal(credits.data.path, 'system.finance.credits');
        assert.equal(unis.data.path, 'system.finance.unis');
        assert.equal(unis.exchangeRate, 0.1);
    });

    it('prices unis items in credits (10 unis = 1 credit)', () => {
        assert.equal(itemPriceInCredits({ price: 50, priceCurrency: 'unis' }), 5);
        assert.equal(itemPriceInCredits({ price: 50, priceCurrency: 'credits' }), 50);
        assert.equal(itemPriceInCredits({}), 0);
        assert.equal(buildItemPilesConfig().ITEM_COST_TRANSFORMER({ system: { price: 20, priceCurrency: 'unis' } }), 2);
    });

    it('only filters real item types', () => {
        for (const t of NON_PHYSICAL_ITEM_TYPES) assert.ok(ITEM_DATA_MODEL_TYPE_KEYS.includes(t), t);
    });

    it('is recommended in system.json', () => {
        const manifest = JSON.parse(readFileSync(new URL('../../system.json', import.meta.url), 'utf8'));
        const rec = manifest.relationships?.recommends ?? [];
        assert.ok(rec.some((r) => r.id === 'item-piles' && r.type === 'module'));
    });
});
