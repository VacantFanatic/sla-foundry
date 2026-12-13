/**
 * Text contrast on the Threat (NPC) and vehicle sheets and in the Combat HUD, measured on the rendered pages with the
 * WCAG ratio (4.5:1 for normal text, 3:1 for large text). The Threat sheets rebind --sla-accent to a maroon that is
 * fine for a fill but only 2.4 to 2.9:1 as text on the dark panels, and the Combat HUD's stat buttons turned black on
 * the dark panel when hovered or focused.
 */
const { test, expect } = require('@playwright/test');
const {
    joinGame,
    waitForSLASystem,
    dismissFoundryNotifications,
    createTestActor,
    openActorSheet,
    clickActorSheetTab,
    deleteTestActors,
    closeApplicationWindows
} = require('./fixtures');

test.describe.configure({ timeout: 180_000 });

/** Every visible piece of text in `rootSelector` whose contrast against its background is too low. */
function findLowContrast(page, rootSelector) {
    return page.evaluate((rootSelector) => {
        const parse = (value) => {
            const m = value.match(/rgba?\(([^)]+)\)/);
            if (!m) return { r: 0, g: 0, b: 0, a: 0 };
            const p = m[1]
                .split(/[\s,/]+/)
                .filter(Boolean)
                .map(Number);
            return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
        };
        const over = (top, bottom) => {
            const a = top.a + bottom.a * (1 - top.a);
            if (!a) return { r: 0, g: 0, b: 0, a: 0 };
            const mix = (t, b) => (t * top.a + b * bottom.a * (1 - top.a)) / a;
            return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
        };
        const lum = ({ r, g, b }) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const background = (el) => {
            const chain = [];
            for (let node = el; node; node = node.parentElement) chain.push(getComputedStyle(node).backgroundColor);
            let bg = { r: 11, g: 16, b: 24, a: 1 }; // the page behind the window
            for (const c of chain.reverse()) bg = over(parse(c), bg);
            return bg;
        };
        const opacityOf = (el) => {
            let o = 1;
            for (let node = el; node; node = node.parentElement) o *= Number(getComputedStyle(node).opacity);
            return o;
        };
        const failures = [];
        for (const root of document.querySelectorAll(rootSelector)) {
            for (const el of root.querySelectorAll('*')) {
                const isField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName);
                const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
                const fieldText = isField && (el.value ?? '') !== '' && el.type !== 'hidden' && el.type !== 'checkbox';
                if (!hasText && !fieldText) continue;
                const style = getComputedStyle(el);
                const box = el.getBoundingClientRect();
                if (style.display === 'none' || style.visibility === 'hidden' || !box.width || !box.height) continue;
                if (el.closest('[hidden], .element-invisible')) continue;
                // Switch labels sit on a thumb that is not an ancestor; they have their own test below
                if (el.classList.contains('sla-header-stat-switch-label')) continue;
                const fg = parse(style.color);
                fg.a *= opacityOf(el);
                const bg = background(el);
                const text = over(fg, bg);
                const [hi, lo] = [lum(text), lum(bg)].sort((a, b) => b - a);
                const ratio = (hi + 0.05) / (lo + 0.05);
                const px = parseFloat(style.fontSize);
                const large = px >= 24 || (px >= 18.66 && Number(style.fontWeight) >= 700);
                if (ratio < (large ? 3 : 4.5)) {
                    const cls = String(el.className?.baseVal ?? el.className ?? '')
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .join('.');
                    failures.push(
                        `${ratio.toFixed(2)}:1 ${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${el.name ? `[${el.name}]` : ''} "${(el.textContent || el.value || '').trim().slice(0, 24)}"`
                    );
                }
            }
        }
        return [...new Set(failures)];
    }, rootSelector);
}

test.describe('Contrast of the Threat sheets and the Combat HUD', () => {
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
        await page.evaluate(async () => {
            await game.settings.set('sla-industries', 'uiTheme', 'original');
            await game.settings.set('sla-industries', 'enableCombatHud', false);
            await game.settings.set('sla-industries', 'enableTargetRequiredFeatures', true);
            for (const message of [...game.messages]) await message.delete();
        });
        await deleteTestActors(page);
        await closeApplicationWindows(page);
    });

    for (const theme of ['original', 'new']) {
        test(`NPC sheet text is readable on every tab (${theme} theme)`, async ({ page }) => {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            const actorId = await createTestActor(page, { ebb: { enabled: true } }, 'npc');
            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                await actor.createEmbeddedDocuments('Item', [
                    { name: 'E2E Claws', type: 'weapon', system: { equipped: true } },
                    { name: 'E2E Rations', type: 'item' },
                    { name: 'E2E Discipline', type: 'discipline' }
                ]);
                await actor.createEmbeddedDocuments('ActiveEffect', [{ name: 'E2E Effect' }]);
            }, actorId);
            const sheet = await openActorSheet(page, actorId);
            for (const tab of ['combat', 'inventory', 'effects', 'skills', 'ebb', 'notes']) {
                await clickActorSheetTab(sheet, tab);
                await page.waitForTimeout(300);
                expect(await findLowContrast(page, 'form.application.sla-industries.actor'), `NPC ${tab} tab`).toEqual(
                    []
                );
            }
        });

        test(`Operative sheet text is readable on every tab (${theme} theme)`, async ({ page }) => {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            const actorId = await createTestActor(page, { ebb: { enabled: true } });
            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                await actor.createEmbeddedDocuments('Item', [
                    { name: 'E2E Pistol', type: 'weapon', system: { equipped: true } },
                    { name: 'E2E Rations', type: 'item' },
                    { name: 'E2E Discipline', type: 'discipline' }
                ]);
                await actor.createEmbeddedDocuments('ActiveEffect', [{ name: 'E2E Effect' }]);
            }, actorId);
            const sheet = await openActorSheet(page, actorId);
            const failures = [];
            for (const tab of ['stats', 'combat', 'inventory', 'effects', 'skills', 'ebb', 'notes']) {
                const link = sheet.locator(`nav.sheet-tabs a[data-tab="${tab}"]`);
                if (!(await link.count())) continue;
                await clickActorSheetTab(sheet, tab);
                await page.waitForTimeout(300);
                const found = await findLowContrast(page, 'form.application.sla-industries.actor');
                failures.push(...found.map((f) => `${tab}: ${f}`));
            }
            expect(failures).toEqual([]);
        });

        test(`vehicle sheet text is readable (${theme} theme)`, async ({ page }) => {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            const actorId = await createTestActor(
                page,
                { skill: 'Drive: Wheeled', notes: '<p>E2E notes</p>' },
                'vehicle'
            );
            await page.evaluate(async (id) => {
                await game.actors.get(id).createEmbeddedDocuments('Item', [{ name: 'E2E Cannon', type: 'weapon' }]);
            }, actorId);
            await openActorSheet(page, actorId);
            await page.waitForTimeout(300);
            expect(await findLowContrast(page, 'form.application.sla-industries.actor')).toEqual([]);
        });
    }

    for (const theme of ['original', 'new']) {
        test(`chat cards are readable (${theme} theme)`, async ({ page }) => {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            await page.evaluate(async () => {
                const post = async (name, data) =>
                    ChatMessage.create({
                        content: await foundry.applications.handlebars.renderTemplate(
                            `systems/sla-industries/templates/chat/${name}`,
                            data
                        ),
                        speaker: { alias: 'E2E' }
                    });
                await post('reload.hbs', {
                    weaponName: 'Pistol',
                    actorName: 'Kade',
                    magazineName: 'Clip',
                    ammoLoaded: 12,
                    magazinesRemaining: 2
                });
                await post('drug-use.hbs', { itemName: 'Stim', actorName: 'Kade', duration: '1 hour', remaining: 1 });
                for (const success of [false, true]) {
                    await post('toxicant-infection.hbs', {
                        itemName: 'Spore',
                        actorName: 'Kade',
                        sdRaw: 5,
                        strVal: 4,
                        total: 9,
                        infectionRating: 10,
                        success
                    });
                }
                await post('chat-damage-result.hbs', {
                    victimName: 'Target',
                    rawDamage: 8,
                    effectivePV: 2,
                    finalDamage: 6,
                    hpData: { old: 10, new: 4 },
                    undo: { victimUuid: 'Actor.xyz', undone: false }
                });
                // Heading and total text in each outcome colour (the frame colour fails 4.5:1 on the New slate card)
                await post('chat-damage-result.hbs', {
                    isHeal: true,
                    victimName: 'Target',
                    rawDamage: 5,
                    finalDamage: 5,
                    hpData: { old: 4, new: 9 },
                    undo: { victimUuid: 'Actor.xyz', undone: false }
                });
                await post('chat-damage.hbs', {
                    isHeal: false,
                    damageTotal: 7,
                    adValue: 2,
                    pvMod: 1,
                    ammoName: '9mm',
                    attackType: 'ranged',
                    removeWoundsCount: 0,
                    ebbTarget: '',
                    actorUuid: 'Actor.xyz',
                    flavor: 'E2E flavor',
                    hideApplyButtons: false,
                    showShieldCraftOption: true
                });
                await post('chat-damage.hbs', {
                    isHeal: true,
                    damageTotal: 5,
                    adValue: 0,
                    removeWoundsCount: 0,
                    ebbTarget: '',
                    actorUuid: 'Actor.xyz',
                    flavor: 'E2E heal flavor',
                    hideApplyButtons: false
                });
                await post('chat-weapon-rolls.hbs', {
                    actorUuid: 'Actor.xyz',
                    itemName: 'Skill',
                    outcome: 'fail',
                    successTotal: 4,
                    tooltip: '',
                    skillDice: [{ total: 2, isHit: false, isReroll: false }],
                    mos: { isSuccess: false, effect: 'Miss', hasChoice: false },
                    adValue: 0,
                    removeWoundsCount: 0,
                    canUseLuck: false,
                    luckSpent: true,
                    isWeapon: false,
                    isEbb: false,
                    notes: 'E2E note'
                });
                await post('chat-weapon-rolls.hbs', {
                    actorUuid: 'Actor.xyz',
                    itemName: 'Pistol',
                    outcome: 'success',
                    ammoName: '9mm',
                    successTotal: 14,
                    tooltip: '',
                    skillDice: [],
                    mos: {
                        isSuccess: true,
                        effect: 'Hit',
                        hasChoice: true,
                        showWoundChoice: true,
                        choiceType: 'arm',
                        choiceDmg: 2
                    },
                    dmgFormula: '1d10+2',
                    dmgDisplay: '1d10+2',
                    adValue: 2,
                    pvMod: 1,
                    attackType: 'ranged',
                    minDamage: 1,
                    showDamageButton: true,
                    removeWoundsCount: 0,
                    canUseLuck: true,
                    luckValue: 3,
                    isWeapon: true,
                    isEbb: false
                });
                await post('reload.hbs', {
                    weaponName: 'Pistol',
                    actorName: 'Kade',
                    magazineName: 'Clip',
                    ammoLoaded: 0,
                    magazineDepleted: true,
                    magazinesRemaining: 0
                });
            });
            // A real Ebb heal cast renders chat-weapon-rolls.hbs, the busiest card (roll, outcome and action buttons)
            const actorId = await createTestActor(page, {
                stats: { flux: { value: 5, max: 6 } },
                hp: { value: 8, max: 20 },
                wounds: { torso: true }
            });
            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                await actor.createEmbeddedDocuments('Item', [
                    { name: 'E2E Discipline', type: 'discipline', system: { rank: 0 } }
                ]);
                const [formula] = await actor.createEmbeddedDocuments('Item', [
                    {
                        name: 'E2E Heal',
                        type: 'ebbFormula',
                        system: {
                            cost: 1,
                            formulaRating: 7,
                            discipline: 'E2E Discipline',
                            ebbTarget: 'self',
                            ebbEffect: 'heal',
                            ebbHealWoundMode: 'or',
                            removeWounds: 1,
                            damage: ''
                        }
                    }
                ]);
                const h = await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
                const stub = {
                    actor,
                    _generateTooltip: (r, m, s) => h.generateSheetTooltip(r, m, s),
                    _resolveDamageDisplay: (x) => h.resolveSheetDamageDisplay(x, actor),
                    _buildSlaRollFlags: (p) => h.buildSlaRollFlags(p)
                };
                const { executeEbbRoll } = await import('/systems/sla-industries/module/sheets/actor/ebb-rolls.mjs');
                await executeEbbRoll(stub, formula, { situationalModifier: 50 });
            }, actorId);
            await page.evaluate(async () => {
                ui.sidebar?.expand?.();
                await ui.sidebar?.changeTab?.('chat', 'primary');
            });
            await expect(page.locator('#chat .sla-chat-card')).toHaveCount(12, { timeout: 15_000 });
            expect(await findLowContrast(page, '#chat .sla-chat-card')).toEqual([]);
        });

        test(`the attack and Ebb cast dialogs are readable (${theme} theme)`, async ({ page }) => {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            const actorId = await createTestActor(page, { stats: { flux: { value: 5, max: 6 } } });
            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                await actor.createEmbeddedDocuments('Item', [
                    { name: 'E2E Knife', type: 'weapon', system: { attackType: 'melee', equipped: true } },
                    { name: 'E2E Discipline', type: 'discipline', system: { rank: 0 } }
                ]);
                await actor.createEmbeddedDocuments('Item', [
                    {
                        name: 'E2E Bolt',
                        type: 'ebbFormula',
                        system: { cost: 1, formulaRating: 7, discipline: 'E2E Discipline', damage: '3' }
                    }
                ]);
            }, actorId);
            await page.evaluate(() => game.settings.set('sla-industries', 'enableTargetRequiredFeatures', false));
            const sheet = await openActorSheet(page, actorId);
            await clickActorSheetTab(sheet, 'combat');
            await sheet
                .locator('.item.sla-combat-row')
                .filter({ hasText: 'E2E Knife' })
                .locator('a.rollable.sla-combat-action[data-roll-type="item"]')
                .click();
            const attack = page.locator('.sla-dialog-window.dialog').last();
            await expect(attack.locator('input[name="charging"]')).toBeVisible();
            expect(await findLowContrast(page, '.sla-dialog-window.dialog'), 'attack dialog').toEqual([]);
            await attack.locator('[data-action="closeDialog"]').first().click();

            await page.evaluate(async (id) => {
                const actor = game.actors.get(id);
                const formula = actor.items.find((i) => i.type === 'ebbFormula');
                const h = await import('/systems/sla-industries/module/sheets/actor/sheet-helpers.mjs');
                const stub = {
                    actor,
                    _generateTooltip: (r, m, s) => h.generateSheetTooltip(r, m, s),
                    _resolveDamageDisplay: (x) => h.resolveSheetDamageDisplay(x, actor),
                    _buildSlaRollFlags: (p) => h.buildSlaRollFlags(p)
                };
                const { renderEbbCastDialog } =
                    await import('/systems/sla-industries/module/sheets/actor/ebb-rolls.mjs');
                renderEbbCastDialog(stub, formula);
            }, actorId);
            await expect(page.locator('input[name="situationalModifier"]')).toBeVisible();
            expect(await findLowContrast(page, '.sla-dialog-window.dialog'), 'Ebb cast dialog').toEqual([]);
        });

        // The difficulty buttons (TN 4 to 16) on skill and stat cards were reported rendering black on their dark chip
        // (#530). Check them in Foundry's light interface scheme as well, at rest, hovered and keyboard focused.
        test(`the difficulty buttons are readable in Foundry's light interface (${theme} theme)`, async ({ page }) => {
            const uiConfig = await page.evaluate(() => foundry.utils.deepClone(game.settings.get('core', 'uiConfig')));
            try {
                await page.evaluate(async (t) => {
                    await game.settings.set('sla-industries', 'uiTheme', t);
                    const config = foundry.utils.deepClone(game.settings.get('core', 'uiConfig'));
                    config.colorScheme = { ...config.colorScheme, applications: 'light', interface: 'light' };
                    await game.settings.set('core', 'uiConfig', config);
                    await ChatMessage.create({
                        content: await foundry.applications.handlebars.renderTemplate(
                            'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
                            {
                                actorUuid: 'Actor.xyz',
                                itemName: 'Skill',
                                outcome: 'success',
                                successTotal: 11,
                                tooltip: '',
                                skillDice: [{ total: 10, isHit: true, isReroll: false }],
                                mos: { isSuccess: true, effect: 'Success', hasChoice: false },
                                canUseLuck: true,
                                luckValue: 2,
                                isWeapon: false,
                                isEbb: false
                            }
                        ),
                        speaker: { alias: 'E2E' }
                    });
                    ui.sidebar?.expand?.();
                    await ui.sidebar?.changeTab?.('chat', 'primary');
                }, theme);
                // The light scheme must really be on, or this test proves nothing
                expect(await page.evaluate(() => !!document.querySelector('.theme-light'))).toBe(true);
                const chips = page.locator('#chat .sla-chat-card .sla-diff-btn');
                await expect(chips).toHaveCount(5, { timeout: 15_000 });
                expect(await findLowContrast(page, '#chat .sla-chat-card'), 'at rest').toEqual([]);
                await chips.nth(1).hover();
                expect(await findLowContrast(page, '#chat .sla-chat-card'), 'hovered').toEqual([]);
                await chips.nth(1).focus();
                await page.keyboard.press('Tab');
                expect(await findLowContrast(page, '#chat .sla-chat-card'), 'keyboard focused').toEqual([]);
            } finally {
                await page.evaluate((config) => game.settings.set('core', 'uiConfig', config), uiConfig);
            }
        });
    }

    // Evidence for #530: a picture of the skill card's difficulty buttons in every theme and colour scheme, with the
    // Foundry, system and browser versions written under the card. CI uploads test-results/evidence-530/ as an
    // artifact. The guards from #530 are checked on the rendered buttons too.
    for (const theme of ['original', 'new']) {
        for (const scheme of ['dark', 'light']) {
            test(`the difficulty buttons as rendered, with versions (${theme} theme, ${scheme} interface)`, async ({
                page,
                browser,
                browserName
            }, testInfo) => {
                const uiConfig = await page.evaluate(() =>
                    foundry.utils.deepClone(game.settings.get('core', 'uiConfig'))
                );
                try {
                    await page.evaluate(
                        async ({ t, s }) => {
                            await game.settings.set('sla-industries', 'uiTheme', t);
                            const config = foundry.utils.deepClone(game.settings.get('core', 'uiConfig'));
                            config.colorScheme = { ...config.colorScheme, applications: s, interface: s };
                            await game.settings.set('core', 'uiConfig', config);
                            await ChatMessage.create({
                                content: await foundry.applications.handlebars.renderTemplate(
                                    'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
                                    {
                                        actorUuid: 'Actor.xyz',
                                        itemName: 'Skill',
                                        outcome: 'success',
                                        successTotal: 11,
                                        tooltip: '',
                                        skillDice: [{ total: 10, isHit: true, isReroll: false }],
                                        mos: { isSuccess: true, effect: 'Success', hasChoice: false },
                                        canUseLuck: true,
                                        luckValue: 2,
                                        isWeapon: false,
                                        isEbb: false
                                    }
                                ),
                                speaker: { alias: 'E2E' }
                            });
                            ui.sidebar?.expand?.();
                            await ui.sidebar?.changeTab?.('chat', 'primary');
                        },
                        { t: theme, s: scheme }
                    );
                    expect(await page.evaluate((s) => !!document.querySelector(`.theme-${s}`), scheme)).toBe(true);
                    const chips = page.locator('#chat .sla-chat-card .sla-diff-btn');
                    await expect(chips).toHaveCount(5, { timeout: 15_000 });
                    expect(await findLowContrast(page, '#chat .sla-chat-card')).toEqual([]);

                    // The guards: a dark colour scheme on the card, no native skin on the buttons, text fill = colour
                    const guards = await chips.first().evaluate((el) => {
                        const style = getComputedStyle(el);
                        return {
                            cardScheme: getComputedStyle(el.closest('.sla-chat-card')).colorScheme,
                            appearance: style.appearance,
                            fill: style.webkitTextFillColor,
                            color: style.color
                        };
                    });
                    expect(guards.cardScheme).toBe('dark');
                    expect(guards.appearance).toBe('none');
                    expect(guards.fill).toBe(guards.color);

                    const versions = {
                        foundry: await page.evaluate(() => game.version),
                        system: await page.evaluate(() => game.system.version),
                        browser: `${browserName} ${browser.version()}`,
                        theme,
                        scheme
                    };
                    // `has` matches inside each message, so it takes a relative locator: one that starts with `#chat`
                    // never matches below a message, and the screenshot then waits out the test timeout.
                    const message = page
                        .locator('#chat .chat-message')
                        .filter({ has: page.locator('.sla-diff-btn') })
                        .last();
                    await message.evaluate((el, v) => {
                        const label = document.createElement('div');
                        label.className = 'sla-e2e-evidence';
                        label.style.cssText =
                            'margin-top:4px;padding:4px;font:12px monospace;color:#fff;background:#222;border:1px solid #888';
                        label.textContent = `Foundry ${v.foundry} | SLA ${v.system} | ${v.browser} | ${v.theme} theme, ${v.scheme} interface`;
                        el.append(label);
                    }, versions);
                    const name = `${testInfo.project.name}-${theme}-${scheme}`;
                    const shot = await message.screenshot({ path: `test-results/evidence-530/${name}.png` });
                    await testInfo.attach(name, { body: shot, contentType: 'image/png' });
                    await testInfo.attach(`${name}.json`, {
                        body: JSON.stringify(versions, null, 2),
                        contentType: 'application/json'
                    });
                    await message.evaluate((el) => el.querySelector('.sla-e2e-evidence')?.remove());
                } finally {
                    await page.evaluate((config) => game.settings.set('core', 'uiConfig', config), uiConfig);
                }
            });
        }
    }

    test('the Edit/Play switch labels are readable in both themes and both states', async ({ page }) => {
        const actorId = await createTestActor(page);
        const sheet = await openActorSheet(page, actorId);
        const toggle = sheet.locator('.sla-header-stat-switch');
        await expect(toggle).toBeVisible();
        const ratios = () =>
            page.evaluate(() => {
                const parse = (v) => v.match(/[\d.]+/g).map(Number);
                const lum = ([r, g, b]) => {
                    const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
                    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
                };
                const blend = (fg, bg) => {
                    const a = fg[3] ?? 1;
                    return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
                };
                const ratio = (fg, bg) => {
                    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
                    return (hi + 0.05) / (lo + 0.05);
                };
                const css = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
                const track = parse(css('.sla-header-stat-switch-track', 'backgroundColor'));
                const thumb = parse(css('.sla-header-stat-switch-thumb', 'backgroundColor'));
                const play = document.querySelector('.sla-header-stat-switch').classList.contains('is-play');
                const [active, dim] = play ? ['right', 'left'] : ['left', 'right'];
                const ink = (side) => parse(css(`.sla-header-stat-switch-label--${side}`, 'color'));
                return {
                    active: ratio(blend(ink(active), thumb), thumb),
                    dim: ratio(blend(ink(dim), track), track)
                };
            });
        for (const theme of ['original', 'new']) {
            await page.evaluate((t) => game.settings.set('sla-industries', 'uiTheme', t), theme);
            for (let flips = 0; flips < 2; flips++) {
                const r = await ratios();
                expect(r.active, `${theme} active label`).toBeGreaterThanOrEqual(4.5);
                expect(r.dim, `${theme} inactive label`).toBeGreaterThanOrEqual(4.5);
                await toggle.click();
            }
        }
    });

    test('Combat HUD stat buttons stay readable when hovered or focused', async ({ page }) => {
        await page.evaluate(() => game.settings.set('sla-industries', 'enableCombatHud', true));
        const actorId = await createTestActor(page, { stats: { str: { value: 4 } } }, 'npc');
        await page.evaluate((id) => game.sla.openCombatHud(game.actors.get(id)), actorId);
        const hud = page.locator('#sla-combat-hud');
        const stat = hud.locator('a.rollable[data-roll-type="stat"][data-key="str"]');
        await expect(stat).toBeVisible();

        await stat.hover();
        expect(await findLowContrast(page, '#sla-combat-hud'), 'hovered').toEqual([]);
        await stat.focus();
        await page.mouse.move(0, 0);
        expect(await findLowContrast(page, '#sla-combat-hud'), 'focused').toEqual([]);
    });
});
