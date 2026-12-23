import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { runMigrationStep } from '../../module/migration/pure.mjs';

describe('runMigrationStep', () => {
    it('records a document that throws and lets the next document run', async () => {
        const failures = [];
        const ran = [];
        const logged = [];
        const log = (...args) => logged.push(args);

        await runMigrationStep(
            failures,
            'world item "Bad"',
            async () => {
                throw new Error('boom');
            },
            log
        );
        await runMigrationStep(
            failures,
            'actor "Good"',
            async () => {
                ran.push('Good');
            },
            log
        );

        assert.deepEqual(failures, ['world item "Bad"']);
        assert.deepEqual(ran, ['Good'], 'the document after the failure still migrated');
        assert.equal(logged.length, 1);
        assert.match(String(logged[0][0]), /Migration failed for world item "Bad"/);
    });

    it('leaves the list alone when the step succeeds', async () => {
        const failures = [];
        const result = await runMigrationStep(
            failures,
            'actor "Fine"',
            async () => {},
            () => {}
        );
        assert.equal(result, failures);
        assert.deepEqual(failures, []);
    });
});

describe('migration report string', () => {
    it('has a PartialFailure notice with a names placeholder in the English file', () => {
        const en = JSON.parse(readFileSync(new URL('../../lang/en.json', import.meta.url), 'utf8'));
        assert.match(en['SLA.Notify.Migration.PartialFailure'], /\{names\}/);
    });
});
