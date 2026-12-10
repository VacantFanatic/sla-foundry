/**
 * Every e2e test pays a full /join page load plus world boot before its first assertion, so Playwright's
 * 30s default test timeout is not enough on a loaded CI runner. regression-ebb-heal.spec.js shipped
 * without its own timeout and failed on CI shard 2 ("Test timeout of 30000ms exceeded") even though it
 * passed in ~13s unloaded. These checks keep the config floor and every per-spec override above that.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const MIN_TIMEOUT_MS = 60_000;

/** Parses `60_000` / `90000` numeric literals. */
const toMs = (literal) => Number(literal.replaceAll('_', ''));

test('playwright.config.js sets a default test timeout of at least 60s', () => {
    const config = readFileSync(join(root, 'playwright.config.js'), 'utf8');
    const match = config.match(/^\s{4}timeout:\s*([\d_]+)\s*,/m);
    assert.ok(match, 'playwright.config.js must set a top-level `timeout` (the 30s default is too short for CI)');
    assert.ok(toMs(match[1]) >= MIN_TIMEOUT_MS, `default timeout ${match[1]} is below ${MIN_TIMEOUT_MS}ms`);
});

const specs = readdirSync(join(root, 'tests/e2e')).filter((f) => f.endsWith('.spec.js'));

for (const spec of specs) {
    test(`${spec}: any per-spec timeout override is at least 60s`, () => {
        const src = readFileSync(join(root, 'tests/e2e', spec), 'utf8');
        const overrides = [...src.matchAll(/(?:describe\.configure\(\{\s*timeout:|setTimeout\()\s*([\d_]+)/g)];
        for (const [, literal] of overrides) {
            assert.ok(
                toMs(literal) >= MIN_TIMEOUT_MS,
                `${spec} sets a ${literal}ms timeout, below ${MIN_TIMEOUT_MS}ms`
            );
        }
    });
}

test('regression-ebb-heal.spec.js and regression-dialogs.spec.js set explicit, generous timeouts', () => {
    const heal = readFileSync(join(root, 'tests/e2e/regression-ebb-heal.spec.js'), 'utf8');
    const dialogs = readFileSync(join(root, 'tests/e2e/regression-dialogs.spec.js'), 'utf8');
    assert.match(heal, /describe\.configure\(\{\s*timeout:\s*90_000\s*\}\)/);
    assert.match(dialogs, /describe\.configure\(\{\s*timeout:\s*120_000\s*\}\)/);
});

test('specs that join a second client in beforeAll give that hook a 300s budget', () => {
    // Two extra logins on a loaded CI runner ran to ~180s; regression-read-only-wounds timed out at that budget.
    for (const spec of specs) {
        // Drop line comments first so a comment between the hook and its timeout does not hide the call.
        const src = readFileSync(join(root, 'tests/e2e', spec), 'utf8').replace(/\/\/[^\n]*/g, '');
        if (!/beforeAll\([\s\S]*?joinAs\(browser/.test(src)) continue;
        assert.match(
            src,
            /beforeAll\(async[^=]*=>\s*\{\s*test\.setTimeout\(300_000\);/,
            `${spec} joins a second client in beforeAll and must set test.setTimeout(300_000)`
        );
    }
});
