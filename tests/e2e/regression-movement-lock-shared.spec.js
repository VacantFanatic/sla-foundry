/**
 * Issue: the once-per-turn movement lock was kept in one browser, so a move made by a player did not stop the GM's
 * client from moving the same combatant again. This needs two clients: the GM and a PLAYER who owns the token.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, joinAs, waitForSLASystem } = require('./fixtures');

const PLAYER_NAME = 'E2E Movement Player';

test.describe.configure({ mode: 'serial' });

test.describe('Movement lock is shared between clients (two clients)', () => {
    /** @type {import('@playwright/test').Page} */
    let gm;
    let gmContext;
    /** @type {{ context: import('@playwright/test').BrowserContext, page: import('@playwright/test').Page } | null} */
    let player;
    let setup;

    test.beforeAll(async ({ browser, baseURL }) => {
        test.setTimeout(300_000);
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        gmContext = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await gmContext.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
        const isGm = await gm.evaluate(() => game.user?.isGM === true);
        test.skip(!isGm, 'Requires GM');

        setup = await gm.evaluate(async (playerName) => {
            for (const u of game.users.filter((x) => x.name === playerName)) await u.delete();
            const user = await User.create({ name: playerName, role: CONST.USER_ROLES.PLAYER });
            const pc = await Actor.create({
                name: 'E2E Movement PC',
                type: 'character',
                ownership: { [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }
            });
            const scene = await Scene.create({
                name: 'E2E Movement Scene',
                width: 2000,
                height: 2000,
                grid: { size: 100 }
            });
            const [token] = await scene.createEmbeddedDocuments('Token', [
                (await pc.getTokenDocument({ x: 500, y: 500 })).toObject()
            ]);
            await scene.activate();
            const combat = await Combat.create({
                scene: scene.id,
                combatants: [{ tokenId: token.id, actorId: pc.id }]
            });
            await combat.startCombat();
            return { userId: user.id, pcId: pc.id, sceneId: scene.id, tokenId: token.id, combatId: combat.id };
        }, PLAYER_NAME);

        player = await joinAs(browser, PLAYER_NAME, baseURL);
        await player.page.waitForFunction((id) => canvas?.ready && canvas.scene?.id === id, setup.sceneId, {
            timeout: 90_000
        });
    });

    test.afterAll(async () => {
        await player?.context.close().catch(() => {});
        if (gm && setup) {
            await gm
                .evaluate(async (s) => {
                    await game.combats.get(s.combatId)?.delete();
                    await game.scenes.get(s.sceneId)?.delete();
                    await game.actors.get(s.pcId)?.delete();
                    await game.users.get(s.userId)?.delete();
                })
                .catch(() => {});
        }
        await gmContext?.close().catch(() => {});
    });

    test('a move by the player locks the combatant for the GM as well', async () => {
        const x0 = await player.page.evaluate((id) => canvas.scene.tokens.get(id).x, setup.tokenId);
        await player.page.evaluate(
            async ({ id, x }) => {
                await canvas.scene.tokens.get(id).update({ x });
            },
            { id: setup.tokenId, x: x0 + 100 }
        );

        // The second move is refused on the player's own client.
        const x1 = await player.page.evaluate((id) => canvas.scene.tokens.get(id).x, setup.tokenId);
        await player.page.evaluate(
            async ({ id, x }) => {
                await canvas.scene.tokens.get(id).update({ x });
            },
            { id: setup.tokenId, x: x1 + 100 }
        );
        expect(await player.page.evaluate((id) => canvas.scene.tokens.get(id).x, setup.tokenId)).toBe(x1);

        // The GM's client sees the shared flag and refuses to move the combatant again.
        await gm.waitForFunction(
            ({ combatId, tokenId }) => {
                const combatant = game.combats.get(combatId)?.combatants.find((c) => c.tokenId === tokenId);
                return combatant?.getFlag('sla-industries', 'movementUsed') === true;
            },
            { combatId: setup.combatId, tokenId: setup.tokenId },
            { timeout: 15_000 }
        );
        // A reload empties this browser's own lock state, so only the shared flag can still refuse the move.
        await gm.reload();
        await waitForSLASystem(gm);
        const gmMayMove = await gm.evaluate(
            (id) => game.sla.canTokenMoveThisTurn(canvas.scene.tokens.get(id)),
            setup.tokenId
        );
        expect(gmMayMove).toBe(false);
    });
});
