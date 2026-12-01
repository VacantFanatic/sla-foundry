import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { XP_LEDGER_TYPES, xpLedgerTypeLabel } from '../../module/helpers/xp-ledger-pure.mjs';

const en = JSON.parse(readFileSync(join(new URL('../../', import.meta.url).pathname, 'lang/en.json'), 'utf8'));
const localize = (key) => en[key] ?? key;

describe('xp-ledger-pure', () => {
    it('every ledger type has an English label, so none shows as a raw word', () => {
        for (const type of XP_LEDGER_TYPES) {
            const label = xpLedgerTypeLabel(type, localize);
            assert.notEqual(label, type, `${type} has no SLA.XPDialog.Type.${type} string`);
        }
    });

    it('falls back to the raw type when there is no translation', () => {
        assert.equal(xpLedgerTypeLabel('macro-entry', localize), 'macro-entry');
        assert.equal(xpLedgerTypeLabel(undefined, localize), '');
    });
});
