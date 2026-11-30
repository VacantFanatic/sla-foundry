/**
 * Guards against registering deprecated Foundry v13 hooks (removed in v15). The jQuery-era
 * `renderChatMessage` hook logs a compatibility warning on every chat render; use `renderChatMessageHTML`.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function* sourceFiles(dir) {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) yield* sourceFiles(path);
        else if (path.endsWith('.mjs')) yield path;
    }
}

describe('deprecated hooks', () => {
    test('no module registers the deprecated renderChatMessage hook', () => {
        const offenders = [];
        for (const file of sourceFiles('module')) {
            if (/['"`]renderChatMessage['"`]/.test(readFileSync(file, 'utf8'))) offenders.push(file);
        }
        assert.deepEqual(offenders, []);
    });
});
