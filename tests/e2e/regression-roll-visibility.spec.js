/**
 * Issue #420: a roll posted in a non-public chat mode must not show its result card to
 * players who are not recipients (and, for blind rolls, not to the roller either).
 *
 * Needs three independent clients: the GM (FOUNDRY_USER), a roller and an observer. A
 * GM-only test cannot see this bug class, because a GM always sees every card.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, joinAs, waitForSLASystem } = require('./fixtures');

const ROLLER = 'E2E Visibility Roller';
const OBSERVER = 'E2E Visibility Observer';

test.describe.configure({ mode: 'serial' });

test.describe('Roll visibility: stat roll in each chat mode (three clients)', () => {
    let gm;
    let gmContext;
    let roller;
    let observer;
    let setup;

    /** Rendered text of a chat message on a client, or null when it is not in the log. */
    const cardText = (page, id) =>
        page.evaluate(
            (messageId) =>
                document.querySelector(`#chat .chat-message[data-message-id="${messageId}"]`)?.innerText ?? null,
            id
        );

    test.beforeAll(async ({ browser, baseURL }) => {
        test.setTimeout(180_000);
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        gmContext = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await gmContext.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
        test.skip(!(await gm.evaluate(() => game.user?.isGM === true)), 'Requires a Gamemaster account');

        setup = await gm.evaluate(
            async ({ rollerName, observerName }) => {
                for (const u of game.users.filter((x) => [rollerName, observerName].includes(x.name))) await u.delete();
                const rollerUser = await User.create({ name: rollerName, role: CONST.USER_ROLES.PLAYER });
                const observerUser = await User.create({ name: observerName, role: CONST.USER_ROLES.PLAYER });
                const actor = await Actor.create({
                    name: 'E2E Visibility Actor',
                    type: 'character',
                    ownership: { default: 0, [rollerUser.id]: 3 }
                });
                return { actorId: actor.id, rollerId: rollerUser.id, observerId: observerUser.id };
            },
            { rollerName: ROLLER, observerName: OBSERVER }
        );
        roller = await joinAs(browser, ROLLER, baseURL);
        observer = await joinAs(browser, OBSERVER, baseURL);
    });

    test.afterAll(async () => {
        await roller?.context.close().catch(() => {});
        await observer?.context.close().catch(() => {});
        if (gm && setup) {
            await gm
                .evaluate(async (s) => {
                    await game.actors.get(s.actorId)?.delete();
                    await game.users.get(s.rollerId)?.delete();
                    await game.users.get(s.observerId)?.delete();
                })
                .catch(() => {});
        }
        await gmContext?.close().catch(() => {});
    });

    const rollInMode = async (mode) => {
        return roller.page.evaluate(
            async ({ actorId, mode: m }) => {
                await game.settings.set('core', 'messageMode', m);
                const { executeStatRoll } = await import('/systems/sla-industries/module/sheets/actor/stat-rolls.mjs');
                const before = new Set(game.messages.map((x) => x.id));
                await executeStatRoll({ actor: game.actors.get(actorId) }, 'know');
                const created = game.messages.find((x) => !before.has(x.id));
                return created ? { id: created.id, blind: created.blind, whisper: created.whisper } : null;
            },
            { actorId: setup.actorId, mode }
        );
    };

    /** [mode, roller sees card, observer sees card, GM sees card] */
    const MATRIX = [
        ['public', true, true, true],
        ['gm', true, false, true],
        ['blind', false, false, true],
        ['self', true, false, false]
    ];

    for (const [mode, rollerSees, observerSees, gmSees] of MATRIX) {
        test(`${mode}: roller=${rollerSees} observer=${observerSees} GM=${gmSees}`, async () => {
            const msg = await rollInMode(mode);
            expect(msg, 'a chat message was created').not.toBeNull();
            // The stored message must carry the chosen mode, otherwise the chat selector is being ignored.
            expect(msg.blind).toBe(mode === 'blind');
            expect(msg.whisper.length > 0).toBe(mode !== 'public');

            for (const page of [gm, roller.page, observer.page]) {
                await page.waitForFunction((id) => game.messages.has(id), msg.id, { timeout: 15_000 }).catch(() => {});
            }
            await roller.page.waitForTimeout(1000);

            const results = {
                roller: (await cardText(roller.page, msg.id))?.includes('KNOW CHECK') ?? false,
                observer: (await cardText(observer.page, msg.id))?.includes('KNOW CHECK') ?? false,
                gm: (await cardText(gm, msg.id))?.includes('KNOW CHECK') ?? false
            };
            expect(results).toEqual({ roller: rollerSees, observer: observerSees, gm: gmSees });
        });
    }
});
