/**
 * The GM's difficulty change on a weapon card applies the head wound at 4+ hits. The target is the one the card
 * recorded in the GM-written attack target ledger. A player can edit a card's flags, so a target written only there
 * must not be wounded. The card records the wound once.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

test.describe('Difficulty change applies the head wound from the recorded target (GM)', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
        await joinGame(page);
        await waitForSLASystem(page);
    });

    test('the wound lands on the recorded target, not on a target written into the card flags, once per card', async ({
        page
    }) => {
        const ids = await page.evaluate(async () => {
            const stamp = Date.now();
            const pc = await Actor.create({ name: `E2E Diff PC ${stamp}`, type: 'character' });
            const npcA = await Actor.create({ name: `E2E Diff A ${stamp}`, type: 'npc' });
            const npcB = await Actor.create({ name: `E2E Diff B ${stamp}`, type: 'npc' });
            const scene = await Scene.create({
                name: `E2E Diff Scene ${stamp}`,
                width: 2000,
                height: 2000,
                grid: { size: 100 }
            });
            const [tokenA] = await scene.createEmbeddedDocuments('Token', [
                (await npcA.getTokenDocument({ x: 100, y: 100 })).toObject()
            ]);
            const [tokenB] = await scene.createEmbeddedDocuments('Token', [
                (await npcB.getTokenDocument({ x: 400, y: 400 })).toObject()
            ]);

            // Four skill dice hit at TN 10 and the success die is 10, so the card is at 4+ hits.
            const roll = await new Roll('1d10 + 4d10').evaluate();
            roll.terms[0].results[0].result = 10;
            for (const r of roll.terms[2].results) r.result = 10;
            const message = await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor: pc }),
                content: '<div class="sla-chat-card"></div>',
                rolls: [roll],
                flags: {
                    sla: {
                        isWeapon: true,
                        itemName: `E2E Diff Pistol ${stamp}`,
                        baseModifier: 0,
                        tn: 10,
                        successDieModifier: 0,
                        autoSkillSuccesses: 0,
                        targets: [tokenA.uuid]
                    }
                }
            });
            // Wait for the GM's create hook to record the card's targets.
            await new Promise((resolve, reject) => {
                const started = Date.now();
                const poll = () => {
                    const ledger = game.settings.get('sla-industries', 'attackTargetLedger') ?? {};
                    if (ledger[message.id]) resolve();
                    else if (Date.now() - started > 10_000) reject(new Error('ledger never recorded the card targets'));
                    else setTimeout(poll, 100);
                };
                poll();
            });
            // A player edits the card's flags to point at the other NPC.
            await message.update({ 'flags.sla.targets': [tokenB.uuid] });
            return {
                messageId: message.id,
                pcUuid: pc.uuid,
                tokenAUuid: tokenA.uuid,
                tokenBUuid: tokenB.uuid,
                sceneId: scene.id,
                pcId: pc.id,
                npcAId: npcA.id,
                npcBId: npcB.id,
                stamp
            };
        });

        const change = () =>
            page.evaluate(async ({ messageId, pcUuid }) => {
                const wrap = document.createElement('div');
                wrap.className = 'message';
                wrap.setAttribute('data-message-id', messageId);
                const card = document.createElement('div');
                card.className = 'sla-chat-card';
                card.setAttribute('data-actor-uuid', pcUuid);
                const btn = document.createElement('button');
                btn.setAttribute('data-tn', '10');
                card.appendChild(btn);
                wrap.appendChild(card);
                document.body.appendChild(wrap);
                const { onChangeDifficulty } = await import('/systems/sla-industries/module/helpers/chat/handlers.mjs');
                await onChangeDifficulty({ preventDefault() {}, currentTarget: btn });
                wrap.remove();
            }, ids);

        const wounds = () =>
            page.evaluate(
                async ({ tokenAUuid, tokenBUuid, messageId }) => ({
                    a: (await fromUuid(tokenAUuid)).actor.system.wounds.head,
                    b: (await fromUuid(tokenBUuid)).actor.system.wounds.head,
                    recorded: game.messages.get(messageId).flags.sla.headWoundApplied === true
                }),
                { tokenAUuid: ids.tokenAUuid, tokenBUuid: ids.tokenBUuid, messageId: ids.messageId }
            );

        await change();
        const first = await wounds();
        expect(first.a).toBe(true);
        expect(first.b).toBe(false);
        expect(first.recorded).toBe(true);

        // Once per card: after the GM clears the wound, another difficulty change does not apply it again.
        await page.evaluate(
            (uuid) => fromUuid(uuid).then((t) => t.actor.update({ 'system.wounds.head': false })),
            ids.tokenAUuid
        );
        await change();
        expect((await wounds()).a).toBe(false);

        await page.evaluate(async (s) => {
            await game.messages.get(s.messageId)?.delete();
            await game.scenes.get(s.sceneId)?.delete();
            for (const id of [s.pcId, s.npcAId, s.npcBId]) await game.actors.get(id)?.delete();
        }, ids);
    });
});
