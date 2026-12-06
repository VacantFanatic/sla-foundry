import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const header = readFileSync('templates/actor/parts/header-card.hbs', 'utf8');
const actorSchema = readFileSync('module/data/actor.mjs', 'utf8');

const sheet = readFileSync('module/sheets/actor-sheet.mjs', 'utf8');
const ledger = readFileSync('module/apps/money-ledger.mjs', 'utf8');
const en = JSON.parse(readFileSync('lang/en.json', 'utf8'));

describe('invalid stored SCL handling', () => {
    test('header card flags an invalid stored SCL', () => {
        assert.match(header, /\{\{#if sclInvalid\}\}/);
        assert.match(header, /data-scl-invalid/);
    });
    test('sheet context computes sclInvalid from the stored value', () => {
        assert.match(sheet, /context\.sclInvalid = .*isStoredSclInvalid\(/);
    });
    test('BPN payout skips the SCL change and warns when the stored SCL is invalid', () => {
        assert.match(ledger, /isStoredSclInvalid\(before\)/);
        assert.match(ledger, /notify\.warn\('SLA\.Notify\.Scl\.PayoutSkipped'/);
    });
    test('language keys exist', () => {
        assert.ok(en['SLA.Notify.Scl.PayoutSkipped']);
        assert.ok(en['SLA.ActorSheet.SCLStoredInvalid']);
    });
});

describe('SCL sheet markup and schema', () => {
    test('header card has no editable SCL input and gates the GM edit button', () => {
        assert.doesNotMatch(header, /name="system\.bio\.scl"/);
        assert.match(header, /data-scl-edit/);
        assert.match(header, /\{\{#if canEditScl\}\}/);
        assert.match(header, /\(eq actor\.type "character"\)/);
    });
    test('character SCL defaults to 10 and NPCs have no SCL', () => {
        assert.match(actorSchema, /scl: new fields\.StringField\(\{ initial: '10' \}\)/);
        assert.equal((actorSchema.match(/\bscl:/g) ?? []).length, 1);
    });
});
