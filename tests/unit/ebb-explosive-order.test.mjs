/**
 * Ebb and explosive casting order (review items 8 to 10):
 * - an Ebb cast with no discipline must refuse before any flux is spent;
 * - an explosive card must carry the attack marker its Luck reroll needs (`isEbb`, as its template does);
 * - an explosive item's quantity is consumed only after its roll card is posted, so a throwing roll costs nothing.
 *
 * These are source-order contracts because the functions need a live Foundry document to run.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('executeEbbRoll (item 8)', () => {
    test('refuses a missing discipline before the flux update', () => {
        const src = read('module/sheets/actor/ebb-rolls.mjs');
        const body = src.slice(src.indexOf('export async function executeEbbRoll'));
        const refusal = body.indexOf('SLA.Notify.Ebb.MissingDiscipline');
        const spend = body.indexOf("'system.stats.flux.value': Math.max(0, currentFlux - fluxCost)");
        assert.ok(refusal > 0, 'refusal missing');
        assert.ok(spend > 0, 'flux spend missing');
        assert.ok(refusal < spend, 'the discipline check must come before any flux is spent');
    });
});

describe('resolveExplosiveRoll (items 9 and 10)', () => {
    const src = () => read('module/sheets/actor/explosive-rolls.mjs');
    const fnBody = () => src().slice(src().indexOf('async function resolveExplosiveRoll'));

    test('the explosive card flags carry isEbb, matching the template, so a Luck reroll keeps its damage button', () => {
        const body = fnBody();
        const flagsAt = body.indexOf('flags: {');
        assert.ok(flagsAt > 0, 'flags block missing');
        assert.match(body.slice(flagsAt, flagsAt + 800), /isEbb:\s*true/);
    });

    test('the quantity is consumed after the roll card is posted, not before the roll', () => {
        const body = fnBody();
        const consume = body.indexOf("item.update({ 'system.quantity': newQty })");
        const deleteAt = body.indexOf('await item.delete()');
        const posted = body.indexOf('await postRollMessage(');
        assert.ok(consume > 0 && deleteAt > 0, 'quantity consumption missing');
        assert.ok(posted > 0, 'postRollMessage call missing');
        assert.ok(consume > posted, 'the item must not be consumed before its card is posted');
        assert.ok(deleteAt > posted, 'the item must not be deleted before its card is posted');
    });
});
