/**
 * A Luck reroll that brings a weapon attack to 4+ hits applies the head wound, through the same path the original roll
 * uses. A card records the wound once, so a later reroll does not apply it again.
 *
 * - GM: the attacker can write the target directly.
 * - PLAYER: the attacker cannot write a target the player does not own, so the wound is relayed to the active GM.
 *
 * The reroll itself is simulated by setting the skill dice to hits, then running the dialog's real message update.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, joinAs, waitForSLASystem } = require('./fixtures');

const PLAYER_NAME = 'E2E Luck Wound Player';

test.describe.configure({ mode: 'serial' });

test.describe('Luck reroll to 4+ hits applies the head wound (two clients)', () => {
    let gmContext;
    let gm;
    let player;
    let setup;

    test.beforeAll(async ({ browser, baseURL }) => {
        test.setTimeout(300_000);
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        gmContext = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
        gm = await gmContext.newPage();
        await joinGame(gm);
        await waitForSLASystem(gm);
        test.skip(!(await gm.evaluate(() => game.user?.isGM === true)), 'Requires GM');

        setup = await gm.evaluate(async (playerName) => {
            for (const u of game.users.filter((x) => x.name === playerName)) await u.delete();
            const user = await User.create({ name: playerName, role: CONST.USER_ROLES.PLAYER });
            const pc = await Actor.create({
                name: 'E2E Luck Wound PC',
                type: 'character',
                ownership: { [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
                system: { stats: { luck: { value: 5, max: 5 } } }
            });
            const npc = await Actor.create({ name: 'E2E Luck Wound NPC', type: 'npc' });
            const scene = await Scene.create({
                name: 'E2E Luck Wound Scene',
                width: 2000,
                height: 2000,
                grid: { size: 100 }
            });
            const [token] = await scene.createEmbeddedDocuments('Token', [
                (await npc.getTokenDocument({ x: 500, y: 500 })).toObject()
            ]);
            await scene.activate();
            return { userId: user.id, pcId: pc.id, npcId: npc.id, sceneId: scene.id, tokenUuid: token.uuid };
        }, PLAYER_NAME);

        player = await joinAs(browser, PLAYER_NAME, baseURL);
        await player.page.waitForFunction(() => canvas?.ready === true, null, { timeout: 90_000 });
    });

    test.afterAll(async () => {
        await player?.context.close().catch(() => {});
        if (gm && setup) {
            await gm
                .evaluate(async (s) => {
                    for (const m of game.messages.filter((x) => x.flags?.sla?.itemName === 'E2E Luck Pistol')) {
                        await m.delete().catch(() => {});
                    }
                    await game.scenes.get(s.sceneId)?.delete();
                    await game.actors.get(s.pcId)?.delete();
                    await game.actors.get(s.npcId)?.delete();
                    await game.users.get(s.userId)?.delete();
                }, setup)
                .catch(() => {});
        }
        await gmContext?.close().catch(() => {});
    });

    /** Runs a Luck reroll to 4 hits on the given client, through the dialog's real message update. */
    const luckRerollToFourHits = (page, { actorId, tokenUuid }) =>
        page.evaluate(
            async ({ actorId, tokenUuid }) => {
                const roll = await new Roll('1d10 + 4d10').evaluate();
                roll.terms[0].results[0].result = 10;
                for (const r of roll.terms[2].results) r.result = 1;
                const actor = game.actors.get(actorId);
                const message = await ChatMessage.create({
                    speaker: ChatMessage.getSpeaker({ actor }),
                    content: '<div class="sla-chat-card"></div>',
                    rolls: [roll],
                    flags: {
                        sla: {
                            isWeapon: true,
                            itemName: 'E2E Luck Pistol',
                            baseModifier: 0,
                            tn: 10,
                            successDieModifier: 0,
                            autoSkillSuccesses: 0,
                            targets: [tokenUuid]
                        }
                    }
                });
                // The GM's create hook records the card's targets in the ledger asynchronously; wait for it, as a real
                // Luck reroll happens long after the card is posted.
                await new Promise((resolve, reject) => {
                    const started = Date.now();
                    const poll = () => {
                        const ledger = game.settings.get('sla-industries', 'attackTargetLedger') ?? {};
                        if (ledger[message.id]) resolve();
                        else if (Date.now() - started > 10_000)
                            reject(new Error('ledger never recorded the card targets'));
                        else setTimeout(poll, 100);
                    };
                    poll();
                });

                // The Luck reroll makes four skill dice hit.
                const rerolled = message.rolls[0];
                for (let i = 0; i < 4; i++) rerolled.terms[2].results[i].result = 10;

                const { LuckDialog } = await import('/systems/sla-industries/module/apps/luck-dialog.mjs');
                const context = await LuckDialog.prepareContext(actor, rerolled, message.id);
                const dialog = new LuckDialog(actor, rerolled, message.id, context, {});
                await dialog._updateMessage(rerolled, 'E2E Luck reroll');
                return { messageId: message.id };
            },
            { actorId, tokenUuid }
        );

    test('the GM attacker applies the wound directly, once per card', async () => {
        // The attacker is the PC; the GM can write the NPC target directly.
        const { messageId } = await luckRerollToFourHits(gm, { actorId: setup.pcId, tokenUuid: setup.tokenUuid });
        const state = await gm.evaluate(
            async ({ messageId, tokenUuid }) => {
                const token = await fromUuid(tokenUuid);
                return {
                    head: token.actor.system.wounds.head,
                    recorded: game.messages.get(messageId).flags.sla.headWoundApplied === true
                };
            },
            { messageId, tokenUuid: setup.tokenUuid }
        );
        expect(state.head).toBe(true);
        expect(state.recorded).toBe(true);

        // A card that recorded the wound does not apply it again after the GM clears it.
        await gm.evaluate(async (tokenUuid) => {
            const token = await fromUuid(tokenUuid);
            await token.actor.update({ 'system.wounds.head': false });
        }, setup.tokenUuid);
        // Reroll the same card again, with the wound already recorded on it.
        await gm.evaluate(
            async ({ messageId, actorId }) => {
                const message = game.messages.get(messageId);
                const roll = message.rolls[0];
                const actor = game.actors.get(actorId);
                const { LuckDialog } = await import('/systems/sla-industries/module/apps/luck-dialog.mjs');
                const context = await LuckDialog.prepareContext(actor, roll, messageId);
                const dialog = new LuckDialog(actor, roll, messageId, context, {});
                await dialog._updateMessage(roll, 'E2E second reroll');
            },
            { messageId, actorId: setup.pcId }
        );
        const after = await gm.evaluate(
            async (tokenUuid) => (await fromUuid(tokenUuid)).actor.system.wounds.head,
            setup.tokenUuid
        );
        expect(after).toBe(false);
    });

    test('a player attacker relays the wound to the GM for a target the player does not own', async () => {
        // Precondition: the player cannot write the target, so the wound must go through the GM relay.
        const writable = await player.page.evaluate(
            async (tokenUuid) => (await fromUuid(tokenUuid)).actor.canUserModify(game.user, 'update'),
            setup.tokenUuid
        );
        expect(writable).toBe(false);

        await luckRerollToFourHits(player.page, { actorId: setup.pcId, tokenUuid: setup.tokenUuid });

        await gm.waitForFunction(
            async (tokenUuid) => (await fromUuid(tokenUuid)).actor.system.wounds.head === true,
            setup.tokenUuid,
            { timeout: 20_000 }
        );
        expect(
            await gm.evaluate(
                async (tokenUuid) => (await fromUuid(tokenUuid)).actor.system.wounds.head,
                setup.tokenUuid
            )
        ).toBe(true);
    });
});
