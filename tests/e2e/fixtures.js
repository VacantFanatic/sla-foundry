/**
 * Shared helpers for Foundry E2E tests.
 */

/**
 * A short description of what the page shows, for failure logs. Never throws.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string>}
 */
async function joinPageSnapshot(page) {
    return page
        .evaluate(() => {
            const text = (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
            const forms = [...document.forms].map((f) => `${f.id || '(no id)'} -> ${f.action}`);
            return `title=${document.title}\nforms=${JSON.stringify(forms)}\nbody=${text}`;
        })
        .catch((e) => `(snapshot failed: ${e.message})`);
}

/**
 * Collects script errors on a page until `stop()` is called. In Firefox the join page once rendered its header and
 * no form (#530 CI run), which points at the join app failing to start, so the join helpers log these on failure.
 * @param {import('@playwright/test').Page} page
 */
function collectPageErrors(page) {
    const errors = [];
    const onError = (e) => errors.push(`pageerror: ${e.message}`);
    const onConsole = (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    };
    page.on('pageerror', onError);
    page.on('console', onConsole);
    return {
        errors,
        stop: () => {
            page.off('pageerror', onError);
            page.off('console', onConsole);
        }
    };
}

/**
 * Picks `name` on the Join Game form. Foundry v14 builds before 370 render an autocomplete text
 * input (`input[name="username"]`); build 370 renders `<select id="join-username" name="userId">`
 * whose option text is the user name. Waits for whichever form this build serves, then fills it.
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
async function selectJoinUser(page, name, errors = []) {
    const select = page.locator('select[name="userId"]');
    const input = page.locator('input[name="username"]');
    try {
        await select.or(input).first().waitFor({ timeout: 30_000 });
    } catch (err) {
        // A Foundry server that stopped answering shows up here as a 30s wait for the user picker. Log what the
        // page actually rendered, so a failing CI shard says whether the join page was blank, an error or a form.
        console.error(
            `[e2e] no join user picker for "${name}" at ${page.url()}\n${await joinPageSnapshot(page)}\n` +
                `errors=${JSON.stringify(errors.slice(0, 10))}`
        );
        throw err;
    }
    if (await select.count()) await select.selectOption({ label: name });
    else await input.fill(name);
}

/**
 * @param {import('@playwright/test').Page} page
 */
async function joinGame(page) {
    const user = process.env.FOUNDRY_USER;
    if (!user) throw new Error('FOUNDRY_USER is required');
    const watch = collectPageErrors(page);
    try {
        await page.goto('/join');
        await selectJoinUser(page, user, watch.errors);
    } finally {
        watch.stop();
    }
    const passwordField = page.locator('input[name="password"]');
    if (await passwordField.count()) await passwordField.fill(process.env.FOUNDRY_PASSWORD ?? '');
    await page.getByRole('button', { name: /join game session/i }).click();
    await page.waitForURL(/\/game/, { timeout: 60_000 });
}

/**
 * Wait until Foundry is fully ready: system is SLA, `game.ready` is true, and `game.user` exists.
 * Rolls and other APIs call `game.user.hasPermission` during evaluation; waiting only for `system.id`
 * can run too early and yields "Cannot read properties of null (reading 'hasPermission')".
 * @param {import('@playwright/test').Page} page
 */
async function waitForSLASystem(page) {
    await page.waitForFunction(
        () =>
            globalThis.game?.ready === true &&
            globalThis.game?.user != null &&
            globalThis.game?.system?.id === 'sla-industries',
        null,
        { timeout: 90_000 }
    );
}

/**
 * Close Foundry toast notifications (`#notifications`). They use fixed positioning and can sit over
 * sidebar/settings; Playwright will refuse (or time out) real clicks when a `<p>` in the toast
 * intercepts pointer events — dismiss first, then interact with the UI.
 *
 * Also exits any in-progress core "tour" (`game.tours`). Foundry auto-starts its "welcome" tour
 * the first time a GM logs into a freshly created world — confirmed live via `game.tours`, whose
 * entries carry `status`/`exit()` (CONST.TOUR_STATUS). The tour renders as a full-screen overlay
 * (`aside.tour-center-step`) that intercepts pointer events for anything behind it until exited,
 * so any test whose first UI interaction is the first click of the run can hang on this. CI
 * provisions a fresh `sla-test-world` on every run, so the tour fires deterministically there.
 * @param {import('@playwright/test').Page} page
 */
async function dismissFoundryNotifications(page) {
    const closeIn = page
        .locator('#notifications li')
        .locator("a.close, .close, .notification-close, [data-action='close']");
    for (let i = 0; i < 12; i++) {
        const n = await page.locator('#notifications li').count();
        if (n === 0) break;
        const firstClose = closeIn.first();
        if (!(await firstClose.isVisible().catch(() => false))) break;
        await firstClose.click({ timeout: 3000 });
    }
    if ((await page.locator('#notifications li').count()) > 0) {
        await page.evaluate(() => {
            document.querySelector('#notifications')?.replaceChildren();
        });
    }

    await page
        .evaluate(() => {
            for (const tour of globalThis.game?.tours?.values?.() ?? []) {
                if (tour.status === 'in-progress') tour.exit();
            }
        })
        .catch(() => {});
}

/**
 * Create a world Item document for sheet UI tests.
 * @param {import('@playwright/test').Page} page
 * @param {string} type
 * @param {object} [system]
 * @returns {Promise<string>} item id
 */
async function createWorldItem(page, type, system = {}) {
    return page.evaluate(
        async ({ itemType, itemSystem }) => {
            const stamp = Date.now();
            const [item] = await Item.createDocuments([
                {
                    name: `E2E Item ${itemType} ${stamp}`,
                    type: itemType,
                    system: itemSystem
                }
            ]);
            return item.id;
        },
        { itemType: type, itemSystem: system }
    );
}

/**
 * Render an item sheet and return a locator scoped to its application window.
 * @param {import('@playwright/test').Page} page
 * @param {string} itemId
 */
async function openItemSheet(page, itemId) {
    await page.evaluate(async (id) => {
        const item = game.items.get(id);
        if (!item) throw new Error(`Item ${id} not found`);
        await item.sheet.render(true);
    }, itemId);

    const sheet = page.locator('form.application.sla-industries.item').last();
    await sheet.waitFor({ state: 'visible', timeout: 15_000 });
    return sheet;
}

/**
 * Switch item sheet tabs (App V2 uses data-tab anchors, not link roles).
 * @param {import('@playwright/test').Locator} sheet
 * @param {"attributes"|"description"|"effects"} tabId
 */
async function clickItemSheetTab(sheet, tabId) {
    await sheet.locator(`nav.sheet-tabs a[data-tab="${tabId}"]`).click();
}

/**
 * Create an actor for sheet UI tests.
 * @param {import('@playwright/test').Page} page
 * @param {object} [system]
 * @param {"character"|"npc"|"vehicle"} [type]
 * @returns {Promise<string>} actor id
 */
async function createTestActor(page, system = {}, type = 'character') {
    return page.evaluate(
        async ({ actorSystem, actorType }) => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor ${stamp}`,
                    type: actorType,
                    system: actorSystem
                }
            ]);
            return actor.id;
        },
        { actorSystem: system, actorType: type }
    );
}

/**
 * Render a character actor sheet and return a locator scoped to its window.
 * @param {import('@playwright/test').Page} page
 * @param {string} actorId
 */
async function openActorSheet(page, actorId) {
    await page.evaluate(async (id) => {
        const actor = game.actors.get(id);
        if (!actor) throw new Error(`Actor ${id} not found`);
        await actor.sheet.render(true);
    }, actorId);

    const sheet = page.locator('form.application.sla-industries.actor').last();
    await sheet.waitFor({ state: 'visible', timeout: 15_000 });
    return sheet;
}

/**
 * Switch actor sheet tabs (App V2 rail uses data-tab anchors).
 *
 * Uses an in-page `el.click()` rather than a mouse-simulated Playwright click: CI has shown a
 * real (if rare) race where the tab rail gets rebuilt between Playwright's multi-step
 * actionability check (visible, stable, scrolled into view, receives pointer events) and the
 * actual click, surfacing as "element was detached from the DOM, retrying" until the test
 * timeout. A locator-scoped `evaluate()` still waits for the element to be attached, then
 * resolves and clicks it in one synchronous in-page step, closing that window.
 * @param {import('@playwright/test').Locator} sheet
 * @param {string} tabId
 */
async function clickActorSheetTab(sheet, tabId) {
    const tab = sheet.locator(`nav.sheet-tabs a[data-tab="${tabId}"]`);
    await tab.waitFor({ state: 'visible', timeout: 15_000 });
    await tab.evaluate((el) => el.click());
}

/**
 * Delete E2E actors created during tests.
 * @param {import('@playwright/test').Page} page
 */
async function deleteTestActors(page) {
    await page
        .evaluate(async () => {
            for (const actor of game.actors.filter((a) => a.name?.startsWith('E2E Actor '))) {
                await actor.delete();
            }
        })
        .catch(() => {});
}

/**
 * Close open Foundry application windows between tests.
 * @param {import('@playwright/test').Page} page
 */
async function closeApplicationWindows(page) {
    // Await the closes: a sheet left mid-close-animation can still be in the DOM when the next
    // test opens its own, which shifts `.last()`-based sheet locators.
    await page
        .evaluate(async () => {
            const apps = [...(globalThis.foundry?.applications?.instances?.values?.() ?? [])];
            await Promise.all(apps.map((app) => Promise.resolve(app.close?.()).catch(() => {})));
        })
        .catch(() => {});
    // Escape is only a fallback for a window that is not registered in `instances`. With nothing
    // open, Foundry treats Escape as "open the main menu", and that `dialog#menu` then intercepts
    // every later click in a test that keeps going after this call (e.g. one that loops over item
    // types), so only press it while a window is still on screen.
    const windowStillOpen = await page
        .evaluate(() => document.querySelector('.application.window-app') !== null)
        .catch(() => false);
    if (windowStillOpen) await page.keyboard.press('Escape').catch(() => {});
}

/**
 * Join as a named user in a fresh browser context (a second, independent logged-in client).
 * Collects console errors and uncaught page errors in `errors` so tests can assert a client stayed
 * quiet. Callers own the returned context and must `await context.close()`.
 * @param {import('@playwright/test').Browser} browser
 * @param {string} name user name on /join (no password is filled; use a passwordless user)
 * @param {string} baseURL
 */
async function joinAs(browser, name, baseURL) {
    const context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(`PAGEERROR ${err.message}`));
    await page.goto('/join');
    await selectJoinUser(page, name, errors);
    await page.getByRole('button', { name: /join game session/i }).click();
    await page.waitForURL(/\/game/, { timeout: 60_000 });
    await waitForSLASystem(page);
    await dismissFoundryNotifications(page);
    return { context, page, errors };
}

/**
 * Confirms the pre-roll "Situational Modifier" dialog that skill and stat rolls open from a sheet
 * click (SlaSimpleContentDialog). Optionally fills the modifier first.
 * @param {import('@playwright/test').Page} page
 * @param {{ situationalModifier?: number }} [opts]
 */
async function confirmRollDialog(page, { situationalModifier } = {}) {
    const input = page.locator('input[name="situationalModifier"]').last();
    await input.waitFor({ state: 'visible', timeout: 15_000 });
    if (situationalModifier !== undefined) await input.fill(String(situationalModifier));
    await page.locator('[data-action="confirmDialog"]').last().click();
}

module.exports = {
    confirmRollDialog,
    joinGame,
    joinAs,
    waitForSLASystem,
    dismissFoundryNotifications,
    createWorldItem,
    openItemSheet,
    clickItemSheetTab,
    createTestActor,
    openActorSheet,
    clickActorSheetTab,
    deleteTestActors,
    closeApplicationWindows
};
