import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const header = readFileSync('templates/actor/parts/header-card.hbs', 'utf8');
const actorSchema = readFileSync('module/data/actor.mjs', 'utf8');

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
