/**
 * The Edit/Play header switch's layout lives in the stylesheet (src/scss/sheets/_actor.scss). These checks read the
 * computed layout of the rendered switch for each mode, so a rule that stops applying shows up as a changed size or
 * thumb position.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

test.describe('Header Edit/Play switch layout comes from the stylesheet (GM owner)', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        await joinGame(page);
        await waitForSLASystem(page);
    });

    for (const mode of ['play', 'edit']) {
        test(`the ${mode} state lays out the track, labels and thumb from CSS`, async ({ page }) => {
            const snap = await page.evaluate(async (mode) => {
                const actor = await Actor.create({
                    name: `Header switch ${mode}`,
                    type: 'character',
                    flags: { 'sla-industries': { statSheetMode: mode } }
                });
                await actor.sheet.render({ force: true });
                const root = actor.sheet.element;
                await new Promise((resolve) => setTimeout(resolve, 1000));
                const cs = (sel) => {
                    const node = root.querySelector(sel) ?? document.querySelector(sel);
                    return node ? getComputedStyle(node) : null;
                };
                const out = {
                    host: cs('.sla-stat-sheet-header-mode .sla-header-stat-switch')?.display,
                    trackWidth: cs('.sla-header-stat-switch-track')?.width,
                    trackDisplay: cs('.sla-header-stat-switch-track')?.display,
                    thumbLeft: cs('.sla-header-stat-switch-thumb')?.left,
                    thumbWidth: cs('.sla-header-stat-switch-thumb')?.width,
                    leftLabelColor: cs('.sla-header-stat-switch-label--left')?.color,
                    rightLabelColor: cs('.sla-header-stat-switch-label--right')?.color
                };
                await actor.delete();
                return out;
            }, mode);

            expect(snap.host).toBe('inline-flex');
            expect(snap.trackDisplay).toBe('grid');
            expect(snap.trackWidth).toBe('60px');
            expect(snap.thumbWidth).toBe('26px');
            // The thumb sits on the right half in Play and on the left half in Edit.
            expect(snap.thumbLeft).toBe(mode === 'play' ? '30px' : '2px');
            const dimLabel = mode === 'play' ? snap.leftLabelColor : snap.rightLabelColor;
            const litLabel = mode === 'play' ? snap.rightLabelColor : snap.leftLabelColor;
            expect(dimLabel).not.toBe(litLabel);
        });
    }
});
