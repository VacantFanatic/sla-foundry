/**
 * Unit tests for the decision of whether the ready hook runs the world schema migration.
 * Only the GM may migrate: players cannot update unowned actors or world settings.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunMigration } from '../../module/helpers/migration-gate.mjs';

describe('shouldRunMigration', () => {
    test('runs for the GM when the stored schema is behind the target', () => {
        assert.equal(shouldRunMigration({ isGM: true, currentSchemaVersion: 2, targetVersion: 3 }), true);
    });

    test('never runs for a player, even when the schema is behind', () => {
        assert.equal(shouldRunMigration({ isGM: false, currentSchemaVersion: 2, targetVersion: 3 }), false);
    });

    test('does not run for the GM when the schema is already current', () => {
        assert.equal(shouldRunMigration({ isGM: true, currentSchemaVersion: 3, targetVersion: 3 }), false);
    });

    test('does not run when the stored schema is ahead of the target', () => {
        assert.equal(shouldRunMigration({ isGM: true, currentSchemaVersion: 4, targetVersion: 3 }), false);
    });

    test('treats an unset (undefined or null) stored schema as version 0', () => {
        assert.equal(shouldRunMigration({ isGM: true, currentSchemaVersion: undefined, targetVersion: 1 }), true);
        assert.equal(shouldRunMigration({ isGM: true, currentSchemaVersion: null, targetVersion: 1 }), true);
    });

    test('a player with an unset schema still does not run it', () => {
        assert.equal(shouldRunMigration({ isGM: false, currentSchemaVersion: undefined, targetVersion: 1 }), false);
    });
});
