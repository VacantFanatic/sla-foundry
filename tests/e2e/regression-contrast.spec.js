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
