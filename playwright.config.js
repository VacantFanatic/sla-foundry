const { existsSync } = require('node:fs');
const { chromium, defineConfig, devices } = require('@playwright/test');

/**
 * Browser fallback for sandboxes whose pre-installed Chromium doesn't match the pinned
 * `@playwright/test` revision (Claude Code on the web: /opt/pw-browsers/chromium). Only kicks in
 * when the pinned build is genuinely missing, so CI and local dev (which install the pinned build
 * via `npm run test:e2e:install`) keep using it. Override with PLAYWRIGHT_CHROMIUM_EXECUTABLE.
 */
function resolveChromiumExecutable() {
    if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
    const fallback = '/opt/pw-browsers/chromium';
    if (!existsSync(chromium.executablePath()) && existsSync(fallback)) return fallback;
    return undefined;
}
const chromiumExecutable = resolveChromiumExecutable();

/**
 * E2E tests against a running Foundry instance (not started by Playwright).
 *
 * Environment:
 *   FOUNDRY_URL          Base URL (default: http://127.0.0.1:30000)
 *   FOUNDRY_USER         Display name of the user on /join (e.g. Cursor)
 *   FOUNDRY_PASSWORD     User password (may be empty if your user allows it)
 *
 * Run: npm run test:e2e:install && npm run test:e2e
 * Authenticated SLA regression: npm run test:e2e:regression (requires FOUNDRY_USER; includes item sheet UI)
 * Operators / dice / GM API: npm run test:e2e:operators (GM tests need a GM user)
 */
module.exports = defineConfig({
    testDir: './tests/e2e',
    // Re-installs the working tree into the local Foundry data dir in cloud sessions so specs never
    // run against a stale copy of the system (see tests/e2e/global-setup.js).
    globalSetup: './tests/e2e/global-setup.js',
    // Playwright's own default is 30s, which a single test cannot meet on a loaded CI runner: every
    // test pays a full /join page load plus world boot before its first assertion (~10s unloaded
    // here, ~2-3x that on CI), and the shared-license four-Foundry CI setup runs on slow shared
    // hardware. A spec that forgets its own `test.describe.configure({ timeout })` used to inherit
    // 30s and fail intermittently (regression-ebb-heal, shard 2). Specs may still set a longer one.
    // tests/unit/e2e-timeouts.test.mjs keeps this floor and the per-spec overrides honest.
    timeout: 60_000,
    // Parallelism comes from sharding across separate Foundry instances (see the CI `e2e` matrix),
    // never from concurrent workers in one instance: tests share one world, one login and one
    // game clock. `fullyParallel` only makes `--shard` split individual tests instead of whole
    // files, so the 15-minute item-sheets file no longer bounds a shard; with `workers: 1`
    // each Foundry still runs one test at a time and test order inside a file is unchanged.
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // A stalled beforeAll (or a Foundry that stops answering) makes every later spec fail at its own join, one
    // 30s wait per attempt, until the 45-minute job cap cancels the shard (CI shard 5/6, Dec 10). Stop the run once
    // it has this many failed attempts; a healthy shard with a few flaky tests stays well below it.
    maxFailures: process.env.CI ? 15 : 0,
    workers: 1,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: process.env.FOUNDRY_URL || 'http://127.0.0.1:30000',
        // Foundry's own documented minimum supported resolution — below this it shows a
        // persistent "screen resolution too small" warning toast (see CLAUDE.md's viewport
        // lessons-learned entry). NOTE: this top-level value is shadowed by whatever the
        // `chromium` project's `use` sets below (project-level `use` wins the merge), so it
        // must also be set there explicitly, not just here.
        viewport: { width: 1366, height: 768 },
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure'
    },
    // Visual regression baselines (tests/e2e/regression-visual-actor-sheets.spec.js). Generate/refresh
    // baselines against a live Foundry instance with: npx playwright test regression-visual-actor-sheets --update-snapshots
    expect: {
        toHaveScreenshot: { maxDiffPixelRatio: 0.02 }
    },
    projects: [
        {
            name: 'chromium',
            // `devices['Desktop Chrome']` carries its own `viewport: 1280x720`, which silently
            // overrode the 1366x768 above (project-level `use` wins). Override it back to
            // Foundry's minimum explicitly.
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1366, height: 768 },
                ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {})
            }
        },
        {
            // CI was Chromium-only, and the one report of unreadable chat buttons (#530) came from Firefox on Linux.
            // Run the chat card contrast tests in Firefox too. The rest of the suite stays Chromium-only to keep the
            // shards short.
            name: 'firefox',
            testMatch: /regression-contrast\.spec\.js/,
            grep: /chat card|difficulty buttons/,
            use: {
                ...devices['Desktop Firefox'],
                viewport: { width: 1366, height: 768 },
                // The CI runner has no GPU. Headless Firefox then has no WebGL at all, and Foundry's join page throws
                // ("can't access property getExtension") before it draws the user picker. CI sets PW_FIREFOX_HEADED
                // and runs the suite under Xvfb, where headed Firefox gets software WebGL from Mesa; the prefs let
                // Firefox use that software renderer. Local runs stay headless.
                headless: !process.env.PW_FIREFOX_HEADED,
                launchOptions: {
                    firefoxUserPrefs: {
                        'webgl.force-enabled': true,
                        'webgl.disable-fail-if-major-performance-caveat': true
                    }
                }
            }
        }
    ]
});
