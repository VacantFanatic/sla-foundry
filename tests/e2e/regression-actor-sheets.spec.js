const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    openActorSheet,
    clickActorSheetTab,
    deleteTestActors,
    closeApplicationWindows,
    confirmRollDialog
} = require('./fixtures');

test.describe.configure({ timeout: 60_000 });

/** Dice-icon stat roll control (play mode also has a clickable total). */
function statRollDice(sheet, key) {
    return sheet.locator(`.stat-box a.rollable[data-roll-type="stat"][data-key="${key}"]:has(.fa-dice-d20)`);
}

test.describe('SLA actor sheet UI — regression', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
        await page.evaluate(() => {
            if (globalThis.game?.paused) globalThis.game.togglePause();
        });
        await dismissFoundryNotifications(page);
    });

    test.afterEach(async ({ page }) => {
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    test('character sheet — opens at 680px wide with the whole header, including Finance, inside the window', async ({
        page
    }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        const window = await sheet.boundingBox();
        expect(Math.round(window.width)).toBe(680);

        // At this width the header used to overflow: the left column took 70% and pushed the Finance box (and its
        // Credits field) past the window's right edge, where it was clipped.
        const edges = await sheet.evaluate((el) => {
            const right = (selector) => el.querySelector(selector)?.getBoundingClientRect().right ?? null;
            return {
                window: el.getBoundingClientRect().right,
                finance: right('.finance-box'),
                credits: right('.finance-box input'),
                header: right('.header-grid')
            };
        });
        expect(edges.finance).not.toBeNull();
        expect(edges.finance).toBeLessThanOrEqual(edges.window + 1);
        expect(edges.credits).toBeLessThanOrEqual(edges.window + 1);
        expect(edges.header).toBeLessThanOrEqual(edges.window + 1);
    });

    test('character sheet — stats matrix, tab rail, and stat roll control', async ({ page }) => {
        const actorId = await createTestActor(page, {
            stats: { str: { value: 4 }, dex: { value: 3 } }
        });
        const sheet = await openActorSheet(page, actorId);

        await expect(sheet.locator('.stats-matrix')).toBeVisible();
        await expect(statRollDice(sheet, 'str')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="main"]')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="combat"]')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="inventory"]')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="effects"]')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="traits"]')).toBeVisible();
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="notes"]')).toBeVisible();
    });

    test('character sheet — tab navigation shows combat, inventory, traits, and notes panels', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        await clickActorSheetTab(sheet, 'combat');
        await expect(sheet.locator('.tab[data-tab="combat"]')).toHaveClass(/active/);
        await expect(sheet.locator('.sla-combat-loadout')).toBeVisible();

        await clickActorSheetTab(sheet, 'inventory');
        await expect(sheet.locator('.tab[data-tab="inventory"]')).toHaveClass(/active/);

        await clickActorSheetTab(sheet, 'effects');
        await expect(sheet.locator('.tab[data-tab="effects"]')).toHaveClass(/active/);
        await expect(sheet.locator('.sla-effect-search')).toBeVisible();

        await clickActorSheetTab(sheet, 'traits');
        await expect(sheet.locator('.tab[data-tab="traits"]')).toHaveClass(/active/);
        await expect(sheet.locator('.sla-traits-panel')).toBeVisible();

        await clickActorSheetTab(sheet, 'notes');
        await expect(sheet.locator('.tab[data-tab="notes"]')).toHaveClass(/active/);
        await expect(sheet.locator('.sla-notes-panel')).toBeVisible();
    });

    test('character sheet — stat roll posts to chat', async ({ page }) => {
        const actorId = await createTestActor(page, {
            stats: { str: { value: 5 } }
        });
        const sheet = await openActorSheet(page, actorId);
        // Start from an empty chat log, so an earlier card cannot satisfy the assertions below
        await page.evaluate(async () => {
            for (const message of [...game.messages]) await message.delete();
        });

        await statRollDice(sheet, 'str').click();
        await confirmRollDialog(page);

        await expect
            .poll(
                async () =>
                    page.evaluate(() =>
                        globalThis.game?.messages?.contents?.some((m) => /STR\s+CHECK/i.test(String(m.content ?? '')))
                    ),
                { timeout: 15_000 }
            )
            .toBe(true);
        // Exact: the title once read "STR CHECK CHECK" (the label already ended in CHECK and the card added another)
        await expect(page.getByRole('heading', { name: /^STR\s+CHECK$/i }).first()).toBeVisible();
    });

    test('character sheet — play-mode stat total is also a roll target', async ({ page }) => {
        const actorId = await createTestActor(page, {
            stats: { str: { value: 5 } }
        });
        const sheet = await openActorSheet(page, actorId);

        await sheet.locator('a.rollable.sla-stat-play-hit[data-key="str"]').click();
        await confirmRollDialog(page);

        await expect
            .poll(
                async () =>
                    page.evaluate(() =>
                        globalThis.game?.messages?.contents?.some((m) => /STR\s+CHECK/i.test(String(m.content ?? '')))
                    ),
                { timeout: 15_000 }
            )
            .toBe(true);
    });

    test('character sheet — Edit/Play mode tag and HP bar', async ({ page }) => {
        const actorId = await createTestActor(page, {
            hp: { value: 4, max: 10 },
            stats: { str: { value: 3 } }
        });
        const sheet = await openActorSheet(page, actorId);

        // Play is the normal state: no visible tag, but screen readers still get the mode sentence.
        await expect(sheet.locator('.sla-stat-mode-tag')).toHaveCount(0);
        await expect(sheet.locator('.sla-stat-mode-status')).not.toBeEmpty();
        await page.evaluate(async (id) => {
            await game.actors.get(id).setFlag('sla-industries', 'statSheetMode', 'edit');
        }, actorId);
        await expect(sheet.locator('.sla-stat-mode-tag')).toBeVisible();
        await page.evaluate(async (id) => {
            await game.actors.get(id).setFlag('sla-industries', 'statSheetMode', 'play');
        }, actorId);
        await expect(sheet.locator('.sla-stat-mode-tag')).toHaveCount(0);

        // The HP bar lives in combat-tab.hbs (via wounds.hbs), not the default "main" tab —
        // confirmed live: .sla-hp-bar__fill has a real, non-empty bounding box only after
        // switching tabs (it's found-but-hidden beforehand, not simply slow to render).
        await clickActorSheetTab(sheet, 'combat');
        // Scoped to the Combat tab's panel: the vitals strip above the tabs has an HP bar too
        await expect(sheet.locator('.sla-vitals-col .sla-hp-bar__fill.is-critical')).toBeVisible();
    });

    test('character sheet — LAD checkbox survives Edit/Play mode toggle (#348)', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        const ladCheckbox = sheet.locator('[id^="lad-check-"]');
        await ladCheckbox.check();
        await expect(ladCheckbox).toBeChecked();

        await sheet.locator('.sla-header-stat-switch').click();
        await expect(ladCheckbox).toBeChecked();

        await sheet.locator('.sla-header-stat-switch').click();
        await expect(ladCheckbox).toBeChecked();
    });

    test('character sheet — effects search filters rows', async ({ page }) => {
        const actorId = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3 } } }
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                { name: 'Alpha Boost', disabled: false, img: 'icons/svg/aura.svg' },
                { name: 'Beta Shield', disabled: false, img: 'icons/svg/aura.svg' }
            ]);
            return actor.id;
        });

        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'effects');

        const rows = sheet.locator('.sla-effect-row');
        await expect(rows).toHaveCount(2);

        await sheet.locator('.sla-effect-search').fill('alpha');
        await expect(sheet.locator('.sla-effect-row:not(.sla-effect-filtered)')).toHaveCount(1);
        await expect(sheet.locator('.sla-effect-row:not(.sla-effect-filtered) h4')).toHaveText('Alpha Boost');

        await sheet.locator('.sla-effect-search').fill('');
        await expect(sheet.locator('.sla-effect-row:not(.sla-effect-filtered)')).toHaveCount(2);
    });

    test('character sheet — wound diagram reflects checked wounds', async ({ page }) => {
        const actorId = await createTestActor(page, {
            wounds: { head: true, torso: false, lArm: true }
        });
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'combat');

        await expect(sheet.locator('.sla-wound-summary')).toBeVisible();
        await expect(sheet.locator('.sla-wound-diagram__slot[data-wound="head"].is-wounded')).toBeVisible();
        await expect(sheet.locator('.sla-wound-diagram__slot[data-wound="lArm"].is-wounded')).toBeVisible();
        await expect(sheet.locator('.sla-wound-diagram__slot[data-wound="torso"].is-wounded')).toHaveCount(0);
    });

    test('character sheet — tab rail exposes accessibility attributes', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);

        const tablist = sheet.locator('nav.sheet-tabs[role="tablist"]');
        await expect(tablist).toBeVisible();

        const mainTab = sheet.locator('nav.sheet-tabs a[data-tab="main"]');
        await expect(mainTab).toHaveAttribute('aria-selected', 'true');
        await expect(mainTab).toHaveAttribute('aria-controls', /^sla-tabpanel-main-\w+$/);

        await clickActorSheetTab(sheet, 'combat');
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="combat"]')).toHaveAttribute('aria-selected', 'true');
        await expect(sheet.locator('nav.sheet-tabs a[data-tab="main"]')).toHaveAttribute('aria-selected', 'false');
    });

    test('character sheet — legacy biography tab id opens traits panel', async ({ page }) => {
        const actorId = await createTestActor(page);
        await openActorSheet(page, actorId);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const sheet = actor.sheet;
            await sheet.changeTab('biography', 'primary');
        }, actorId);

        const sheet = page.locator('form.application.sla-industries.actor').last();
        await expect(sheet.locator('.tab[data-tab="traits"]')).toHaveClass(/active/);
        await expect(sheet.locator('.sla-traits-panel')).toBeVisible();
    });

    test('inventory tab — clicking Consume on a Kick Start drug heals HP and a wound (#423)', async ({ page }) => {
        const actorId = await createTestActor(page, {
            hp: { value: 2, max: 20 },
            wounds: { head: true }
        });
        const drugId = await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            const [drug] = await actor.createEmbeddedDocuments('Item', [
                { name: 'E2E Kick Start', type: 'drug', system: { quantity: 2, healHp: 3, healWounds: 1 } }
            ]);
            return drug.id;
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'inventory');

        const consume = sheet.locator(`.item[data-item-id="${drugId}"] .item-use-drug`);
        await expect(consume).toBeVisible();
        await consume.click();

        // The dose count is written after the heal and its chat card, so on a loaded CI runner it lands well
        // after HP and wounds change. The default 5s poll saw hp 5 / head false / doses 2 on every retry.
        await expect
            .poll(
                () =>
                    page.evaluate((id) => {
                        const a = game.actors.get(id);
                        return {
                            hp: a.system.hp.value,
                            head: a.system.wounds.head,
                            doses: a.items.contents.find((i) => i.type === 'drug')?.system.quantity
                        };
                    }, actorId),
                { timeout: 25_000 }
            )
            .toEqual({ hp: 5, head: false, doses: 1 });

        await page.evaluate((id) => game.actors.get(id)?.delete(), actorId);
    });
});

test.describe('SlaActor derived data — active effect ADD modes', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('v14 ADD change type (type "add") increases core stat total', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor v14 AE ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'STR Boost v14',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            type: 'add',
                            value: 2
                        }
                    ]
                }
            ]);
            const total = actor.system.stats.str.total;
            await actor.delete();
            return total;
        });
        expect(result).toBe(5);
    });

    test('legacy ADD change type (mode 2) increases core stat total', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor legacy AE ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'STR Boost legacy',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            mode: CONST.ACTIVE_EFFECT_MODES.ADD,
                            value: 2
                        }
                    ]
                }
            ]);
            const total = actor.system.stats.str.total;
            await actor.delete();
            return total;
        });
        expect(result).toBe(5);
    });

    test('mixed v14 and legacy ADD modes stack on the same stat', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor mixed AE ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'V14 boost',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            type: 'add',
                            value: 2
                        }
                    ]
                },
                {
                    name: 'Legacy boost',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            mode: CONST.ACTIVE_EFFECT_MODES.ADD,
                            value: 1
                        }
                    ]
                }
            ]);
            const total = actor.system.stats.str.total;
            await actor.delete();
            return total;
        });
        expect(result).toBe(6);
    });

    test('issue #377: Threat sheet shows the AE-boosted stat total, not just the base value', async ({ page }) => {
        const actorId = await createTestActor(page, { stats: { str: { value: 3, bonus: 0 } } }, 'npc');
        const sheet = await openActorSheet(page, actorId);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Gear STR Boost',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            type: 'add',
                            value: 2
                        }
                    ]
                }
            ]);
            await actor.sheet.render(true);
        }, actorId);

        const strBaseInput = sheet.locator('input[name="system.stats.str.value"]');
        await expect(strBaseInput).toHaveValue('3');

        const strEffectiveHint = sheet.locator('.threat-row-effective td').first().locator('.sla-stat-effective-hint');
        await expect(strEffectiveHint).toBeVisible();
        await expect(strEffectiveHint).toHaveText(/5/);
    });

    test('Threat sheet: Ebb tab is hidden by default and appears once system.ebb.enabled is set', async ({ page }) => {
        const actorId = await createTestActor(page, { stats: { flux: { value: 2, max: 5 } } }, 'npc');
        const sheet = await openActorSheet(page, actorId);

        await expect(sheet.locator('nav.sheet-tabs a[data-tab="ebb"]')).toHaveCount(0);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.update({ 'system.ebb.enabled': true, 'system.ebb.resourceLabel': 'Flow' });
            await actor.sheet.render(true);
        }, actorId);

        const ebbTab = sheet.locator('nav.sheet-tabs a[data-tab="ebb"]');
        await expect(ebbTab).toBeVisible();
        await expect(ebbTab).toHaveText(/Flow/);

        await clickActorSheetTab(sheet, 'ebb');
        await expect(sheet.locator('.tab[data-tab="ebb"] .sla-ebb-tab')).toBeVisible();

        const flowResourceBox = sheet.locator('.threat-box').filter({ hasText: 'Flow' });
        await expect(flowResourceBox.first()).toBeVisible();
    });

    test('Threat sheet: resource box appears for a freshly Ebb-enabled NPC even with 0/0 flux', async ({ page }) => {
        // Regression: a brand-new NPC has system.stats.flux.value/max both 0, and the resource box
        // was gated on (or flux.max flux.value) alone — so enabling Ebb gave no way to ever set a
        // max, since the input that sets it was itself hidden until it was already non-zero.
        const actorId = await createTestActor(page, {}, 'npc');
        const sheet = await openActorSheet(page, actorId);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.update({ 'system.ebb.enabled': true, 'system.ebb.resourceLabel': 'Flow' });
            await actor.sheet.render(true);
        }, actorId);

        const flowResourceBox = sheet.locator('.threat-box').filter({ hasText: 'Flow' });
        await expect(flowResourceBox.first()).toBeVisible();
        await expect(flowResourceBox.first().locator('input[name="system.stats.flux.max"]')).toBeVisible();
    });

    test('Move highlight: Threat sheet flags an AE-boosted Closing input, leaves Rushing unstyled', async ({
        page
    }) => {
        const actorId = await createTestActor(page, {}, 'npc');
        const sheet = await openActorSheet(page, actorId);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Move Closing Boost',
                    disabled: false,
                    changes: [{ key: 'system.move.closing', type: 'add', value: 3 }]
                }
            ]);
            await actor.sheet.render(true);
        }, actorId);

        const closingInput = sheet.locator('input[name="system.move.closing"]');
        const rushingInput = sheet.locator('input[name="system.move.rushing"]');
        await expect(closingInput).toHaveClass(/sla-move-ae-boosted/);
        await expect(rushingInput).not.toHaveClass(/sla-move-ae-boosted/);
        // Class presence alone doesn't prove the color actually renders — a prior version of
        // this fix shipped with the class applied but visually invisible because
        // `.threat-box input { color: #000 !important; }` (src/scss/sheets/_actor.scss)
        // out-ranked a plain (non-!important) color override. Assert the resolved color
        // directly so a future specificity/!important regression fails here, not just in a
        // screenshot a human happens to notice.
        await expect(closingInput).toHaveCSS('color', 'rgb(57, 255, 20)');
    });

    test('Move highlight: Operative sheet flags an AE-boosted Rushing value, leaves Closing unstyled', async ({
        page
    }) => {
        const actorId = await createTestActor(page, {}, 'character');
        const sheet = await openActorSheet(page, actorId);

        await page.evaluate(async (id) => {
            const actor = game.actors.get(id);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Move Rushing Boost',
                    disabled: false,
                    changes: [{ key: 'system.move.rushing', type: 'add', value: 3 }]
                }
            ]);
            await actor.sheet.render(true);
        }, actorId);

        // Fresh actors default to statSheetMode 'play' (module/sheets/actor-sheet.mjs), which
        // renders Move as a <span class="sla-move-play-val">, not an <input>.
        const rushingPlayVal = sheet.locator('.sla-move-play-cell').nth(1).locator('.sla-move-play-val');
        const closingPlayVal = sheet.locator('.sla-move-play-cell').nth(0).locator('.sla-move-play-val');
        await expect(rushingPlayVal).toHaveClass(/sla-move-ae-boosted/);
        await expect(closingPlayVal).not.toHaveClass(/sla-move-ae-boosted/);
        // See the Threat-sheet test above: class presence doesn't prove the color renders.
        // `.sla-move-box-mode-play .sla-move-play-val { color: #eee; }` (3 classes) beat a
        // plain 2-class override here the same way the Threat sheet's !important did.
        await expect(rushingPlayVal).toHaveCSS('color', 'rgb(57, 255, 20)');
    });

    test('Move highlight: absent on an actor with no Active Effects on Move (no false positives)', async ({ page }) => {
        const npcId = await createTestActor(page, {}, 'npc');
        const npcSheet = await openActorSheet(page, npcId);
        await expect(npcSheet.locator('input[name="system.move.closing"]')).not.toHaveClass(/sla-move-ae-boosted/);
        await expect(npcSheet.locator('input[name="system.move.rushing"]')).not.toHaveClass(/sla-move-ae-boosted/);
    });

    test('issue #359: v14 SUBTRACT change type reduces the global roll modifier', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor Subtract rollModifier ${stamp}`,
                    type: 'character',
                    system: {}
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Drugged',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.rollModifier.bonus',
                            type: 'subtract',
                            value: 2
                        }
                    ]
                }
            ]);
            const total = actor.system.rollModifier.total;
            await actor.delete();
            return total;
        });
        expect(result).toBe(-2);
    });

    test('v14 SUBTRACT change type also reduces a core stat total', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Actor Subtract stat ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);
            await actor.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'STR Penalty',
                    disabled: false,
                    changes: [
                        {
                            key: 'system.stats.str.bonus',
                            type: 'subtract',
                            value: 2
                        }
                    ]
                }
            ]);
            const total = actor.system.stats.str.total;
            await actor.delete();
            return total;
        });
        expect(result).toBe(1);
    });
});

test.describe('Trait items confer their Active Effects on grant/revoke (#363)', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('embedding a trait item on an actor applies its Active Effect; deleting the trait removes it', async ({
        page
    }) => {
        // The actor's SlaActor#_onCreateDescendantDocuments/_onDeleteDescendantDocuments hooks
        // that copy/remove a trait's effect are fire-and-forget (same convention as the existing
        // Species grant/remove handlers), so the actor.createEmbeddedDocuments('Item', ...)
        // promise below resolves before that copy necessarily finishes -- poll for the resulting
        // state instead of reading it synchronously right after (see LESSONS_LEARNED.md's note on
        // un-awaited side effects inside a resolved promise).
        const { actorId, traitUuid } = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Trait Effect ${stamp}`,
                    type: 'character',
                    system: { stats: { str: { value: 3, bonus: 0 } } }
                }
            ]);

            // Build the trait as a world item first (its Effects tab configured before it's ever
            // dropped on anyone), then embed a copy on the actor -- mirroring the real drag-drop
            // flow (Item.implementation.fromDropData -> item.toObject() ->
            // actor.createEmbeddedDocuments('Item', [itemData])), so the trait's own effect
            // already exists at the moment it's granted.
            const [worldTrait] = await Item.createDocuments([
                { name: `E2E Natural Aptitude STR ${stamp}`, type: 'trait' }
            ]);
            await worldTrait.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Natural Aptitude: STR',
                    disabled: false,
                    changes: [{ key: 'system.stats.str.bonus', type: 'add', value: 1 }]
                }
            ]);
            const [trait] = await actor.createEmbeddedDocuments('Item', [worldTrait.toObject()]);
            await worldTrait.delete();

            return { actorId: actor.id, traitUuid: trait.uuid };
        });

        const readState = () =>
            page.evaluate(
                ({ actorId, traitUuid }) => {
                    const actor = game.actors.get(actorId);
                    return {
                        strTotal: actor.system.stats.str.total,
                        effectCount: actor.effects.filter((e) => e.origin === traitUuid).length
                    };
                },
                { actorId, traitUuid }
            );

        await expect.poll(readState).toEqual({ strTotal: 4, effectCount: 1 });

        await page.evaluate(
            ({ actorId, traitUuid }) => {
                const actor = game.actors.get(actorId);
                const trait = actor.items.find((i) => i.uuid === traitUuid);
                return trait.delete();
            },
            { actorId, traitUuid }
        );

        await expect.poll(readState).toEqual({ strTotal: 3, effectCount: 0 });

        await page.evaluate((id) => game.actors.get(id)?.delete(), actorId);
    });

    test('Gang Colours-style trait grants CHA/COOL stat bonuses and a flat HP Max bonus together', async ({ page }) => {
        const { actorId, traitUuid } = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                {
                    name: `E2E Gang Colours ${stamp}`,
                    type: 'character',
                    system: {
                        stats: {
                            str: { value: 0, bonus: 0 },
                            cha: { value: 2, bonus: 0 },
                            cool: { value: 2, bonus: 0 }
                        }
                    }
                }
            ]);

            const [worldTrait] = await Item.createDocuments([{ name: `E2E Gang Colours ${stamp}`, type: 'trait' }]);
            await worldTrait.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: 'Gang Colours',
                    disabled: false,
                    changes: [
                        { key: 'system.stats.cha.bonus', type: 'add', value: 1 },
                        { key: 'system.stats.cool.bonus', type: 'add', value: 2 },
                        { key: 'system.hp.bonus', type: 'add', value: 5 }
                    ]
                }
            ]);
            const [trait] = await actor.createEmbeddedDocuments('Item', [worldTrait.toObject()]);
            await worldTrait.delete();

            return { actorId: actor.id, traitUuid: trait.uuid };
        });

        const readState = () =>
            page.evaluate((id) => {
                const actor = game.actors.get(id);
                return {
                    chaTotal: actor.system.stats.cha.total,
                    coolTotal: actor.system.stats.cool.total,
                    hpMax: actor.system.hp.max
                };
            }, actorId);

        // Base HP max for a character with no species item is hpBase (10, the actor.mjs fallback)
        // + STR total (0, unset here) + the Gang Colours hpBonus (5) = 15.
        await expect.poll(readState).toEqual({ chaTotal: 3, coolTotal: 4, hpMax: 15 });

        await page.evaluate(
            ({ actorId, traitUuid }) => {
                const actor = game.actors.get(actorId);
                return actor.items.find((i) => i.uuid === traitUuid).delete();
            },
            { actorId, traitUuid }
        );

        await expect.poll(readState).toEqual({ chaTotal: 2, coolTotal: 2, hpMax: 10 });

        await page.evaluate((id) => game.actors.get(id)?.delete(), actorId);
    });
});

test.describe('SLA actor sheet — empty and no-result states', () => {
    // The confirmation dialog test opens and closes two dialogs; on the CI runners dialog work is slow (the existing
    // XP dialog Escape test takes about 50s there), so this block gets real headroom over the file's 60s default.
    test.describe.configure({ timeout: 180_000 });

    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER');
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
        await page.evaluate(() => {
            if (globalThis.game?.paused) globalThis.game.togglePause();
        });
        await dismissFoundryNotifications(page);
    });

    test.afterEach(async ({ page }) => {
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    test('a search that matches nothing says so, and clearing it hides the message', async ({ page }) => {
        const actorId = await createTestActor(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('ActiveEffect', [{ name: 'Adrenaline' }]);
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'effects');
        const search = sheet.locator('input.sla-effect-search');
        const none = sheet.locator('.sla-effect-no-results');
        await expect(none).toBeHidden();

        await search.fill('zzz');
        await expect(none).toBeVisible();
        await expect(sheet.locator('.sla-effect-row:visible')).toHaveCount(0);

        await search.fill('adren');
        await expect(none).toBeHidden();
        await expect(sheet.locator('.sla-effect-row:visible')).toHaveCount(1);
    });

    test('deleting an effect asks first: cancel keeps it, confirm removes it', async ({ page }) => {
        const actorId = await createTestActor(page);
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('ActiveEffect', [{ name: 'Adrenaline' }]);
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'effects');
        const effectCount = () => page.evaluate((id) => game.actors.get(id).effects.size, actorId);

        await sheet.locator('.sla-effect-delete').first().click();
        const dialog = page.locator('.sla-dialog-window').last();
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText('Adrenaline');
        await dialog.locator('[data-action="closeDialog"]').click();
        await expect(dialog).toBeHidden();
        expect(await effectCount()).toBe(1);

        await sheet.locator('.sla-effect-delete').first().click();
        await page.locator('.sla-dialog-window [data-action="confirmDialog"]').last().click();
        await expect.poll(effectCount).toBe(0);
    });

    test('an Ebb discipline with no formulae says so', async ({ page }) => {
        const actorId = await createTestActor(page, { ebb: { enabled: true } }, 'npc');
        await page.evaluate(async (id) => {
            await game.actors.get(id).createEmbeddedDocuments('Item', [{ name: 'E2E Discipline', type: 'discipline' }]);
        }, actorId);
        const sheet = await openActorSheet(page, actorId);
        await clickActorSheetTab(sheet, 'ebb');
        const card = sheet.locator('.sla-ebb-discipline-card', { hasText: 'E2E Discipline' });
        await expect(card).toBeVisible();
        await expect(card.locator('.sla-ebb-empty')).toBeVisible();
    });
});
