/**
 * Foundry expands dotted language keys into a nested object, so a key that is also the prefix of another key
 * ("SLA.Ledger.Currency" and "SLA.Ledger.Currency.credits") makes the expansion collide and translations
 * fail to load, leaving raw keys on screen.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;

for (const lang of ['en', 'fr']) {
    test(`lang/${lang}.json has no key that is the prefix of another key`, () => {
        const keys = Object.keys(JSON.parse(readFileSync(`${root}lang/${lang}.json`, 'utf8')));
        const set = new Set(keys);
        const clashes = keys.filter((k) => {
            const parts = k.split('.');
            return parts.some((_, i) => i > 0 && i < parts.length && set.has(parts.slice(0, i).join('.')));
        });
        assert.deepEqual(clashes, []);
    });
}
