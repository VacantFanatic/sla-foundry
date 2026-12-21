/**
 * E2E coverage for issue #547: a weapon's minDamage must apply on every damage button of its
 * attack card, including Extra Damage and the damage button rebuilt after a Luck spend.
 *
 * The cards are rendered with the real chat-weapon-rolls.hbs template, and the damage buttons
 * are clicked through the chat log, so the real click delegation and handlers run.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe.configure({ timeout: 90_000 });

test.describe('GM: weapon minimum damage on attack card buttons (#547)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('Extra Damage button raises a low roll to the weapon minimum', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                { name: `E2E MinDmg Extra ${stamp}`, type: 'character', system: { stats: { luck: { value: 0 } } } }
            ]);
            const roll = await new Roll('1d10 + 2d10').evaluate();
            const flags = {
                isWeapon: true,
                itemName: 'E2E WEAPON',
                tn: 1,
                baseModifier: 0,
                damageBase: '1',
                damageMod: 0,
                minDamage: 8,
                adValue: 0,
                pvMod: 0,
                ammoName: null,
                attackType: 'melee',
                targets: []
            };
            const { renderTemplate } = foundry.applications.handlebars;
            const { buildWeaponCardContext } = await import('/systems/sla-industries/module/helpers/chat/pure.mjs');
            const content = await renderTemplate('systems/sla-industries/templates/chat/chat-weapon-rolls.hbs', {
                ...buildWeaponCardContext(flags),
                actorUuid: actor.uuid,
                outcome: 'success',
                itemName: flags.itemName,
                successTotal: 10,
                tooltip: '',
                skillDice: [],
                notes: '',
                showDamageButton: false,
                dmgFormula: '1',
                dmgDisplay: '1',
                mos: {
                    isSuccess: true,
                    hits: 2,
                    effect: 'MOS 2',
                    hasChoice: true,
                    choiceType: 'arm',
                    choiceDmg: 0,
                    showWoundChoice: false
                },
                canUseLuck: false,
                luckSpent: false
            });
            const card = await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content,
                rolls: [roll],
                flags: { sla: flags }
            });
            const before = game.messages.size;
            // The chat log renders new messages asynchronously, so wait for the card to appear.
            let extraBtn = null;
            for (let i = 0; i < 50 && !extraBtn; i++) {
                extraBtn = document.querySelector(`[data-message-id="${card.id}"] .chat-btn-damage`);
                if (!extraBtn) await new Promise((resolve) => setTimeout(resolve, 200));
            }
            if (!extraBtn) return { error: 'no Extra Damage button rendered' };
            extraBtn.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
            const rollMsg = await new Promise((resolve) => {
                const started = Date.now();
                const poll = () => {
                    const msg = game.messages.contents.find(
                        (m) =>
                            m.id !== card.id &&
                            m.rolls?.length &&
                            m.flags?.sla?.isWeapon === undefined &&
                            m.timestamp >= card.timestamp
                    );
                    if (msg || Date.now() - started > 20000) return resolve(msg ?? null);
                    setTimeout(poll, 200);
                };
                poll();
            });
            const total = rollMsg?.rolls?.[0]?.total ?? null;
            await actor.delete();
            return { total, sizeBefore: before };
        });

        expect(result.error).toBeUndefined();
        expect(result.total).toBe(8);
    });

    test('damage button rebuilt after a Luck spend keeps the weapon minimum', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            const [actor] = await Actor.createDocuments([
                { name: `E2E MinDmg Luck ${stamp}`, type: 'character', system: { stats: { luck: { value: 3 } } } }
            ]);
            const roll = await new Roll('1d10 + 2d10').evaluate();
            const flags = {
                isWeapon: true,
                itemName: 'E2E WEAPON',
                tn: 1,
                baseModifier: 0,
                damageBase: '1',
                damageMod: 0,
                minDamage: 8,
                adValue: 0,
                pvMod: 0,
                ammoName: null,
                attackType: 'melee',
                targets: [],
                luckSpent: false
            };
            const { renderTemplate } = foundry.applications.handlebars;
            const { buildWeaponCardContext } = await import('/systems/sla-industries/module/helpers/chat/pure.mjs');
            const content = await renderTemplate('systems/sla-industries/templates/chat/chat-weapon-rolls.hbs', {
                ...buildWeaponCardContext(flags),
                actorUuid: actor.uuid,
                outcome: 'success',
                itemName: flags.itemName,
                successTotal: 10,
                tooltip: '',
                skillDice: [],
                notes: '',
                showDamageButton: true,
                dmgFormula: '1',
                dmgDisplay: '1',
                mos: { isSuccess: true, hits: 0, effect: '' },
                canUseLuck: true,
                luckValue: 3,
                luckSpent: false
            });
            const card = await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content,
                rolls: [roll],
                flags: { sla: flags }
            });

            // Spend Luck through the real dialog path, which rebuilds the card from its flags.
            const { LuckDialog } = await import('/systems/sla-industries/module/apps/luck-dialog.mjs');
            const luckContext = await LuckDialog.prepareContext(actor, roll, card.id);
            const dialog = new LuckDialog(actor, roll, card.id, luckContext);
            await dialog._updateMessage(roll, null);

            const updated = game.messages.get(card.id);
            const minAttr = new DOMParser()
                .parseFromString(updated.content, 'text/html')
                .querySelector('.damage-roll')
                ?.getAttribute('data-min');

            const dmgBtn = document.querySelector(`[data-message-id="${card.id}"] .damage-roll`);
            if (!dmgBtn) {
                await actor.delete();
                return { minAttr, error: 'no damage button after Luck spend' };
            }
            const started = Date.now();
            dmgBtn.click();
            const rollMsg = await new Promise((resolve) => {
                const poll = () => {
                    const msg = game.messages.contents.find(
                        (m) =>
                            m.id !== card.id &&
                            m.rolls?.length &&
                            m.timestamp >= card.timestamp &&
                            m.id !== card.id &&
                            m.flags?.sla?.isWeapon === undefined
                    );
                    if (msg || Date.now() - started > 20000) return resolve(msg ?? null);
                    setTimeout(poll, 200);
                };
                poll();
            });
            const total = rollMsg?.rolls?.[0]?.total ?? null;
            await actor.delete();
            const label = dmgBtn.textContent.trim();
            return { minAttr, label, total };
        });

        expect(result.error).toBeUndefined();
        expect(result.minAttr).toBe('8');
        // The attack card's label applies the minimum too, so it agrees with the damage roll.
        expect(result.label).toMatch(/\b8$/);
        expect(result.total).toBe(8);
    });
});
