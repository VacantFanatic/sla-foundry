/**
 * E2E coverage for module/helpers/chat.mjs's rendered-card DOM mutation
 * functions -- both read message.flags.sla back out to lock/relabel buttons
 * on re-render, a "flags round-trip" pattern, and were previously untested.
 */
const { test, expect } = require('@playwright/test');
const { joinGame, waitForSLASystem } = require('./fixtures');

const needsAuth = () => {
    test.skip(!process.env.FOUNDRY_USER, 'Set FOUNDRY_USER (and FOUNDRY_URL / FOUNDRY_PASSWORD if needed)');
};

test.describe.configure({ timeout: 60_000 });

test.describe('GM: SLAChat card render helpers (document API)', () => {
    test.beforeEach(async ({ page }) => {
        needsAuth();
        await joinGame(page);
        await waitForSLASystem(page);
        const gm = await page.evaluate(() => game.user?.isGM === true);
        test.skip(!gm, 'Requires GM — use a Gamemaster account for FOUNDRY_USER');
    });

    test('applyEbbHealWoundOrLockFromMessage disables the heal button once the wound path was used', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const html = document.createElement('div');
            html.innerHTML =
                '<div class="sla-chat-card">' +
                '<button class="damage-roll"></button>' +
                '<button class="sla-ebb-remove-wounds-btn"></button>' +
                '</div>';
            const message = { flags: { sla: { ebbHealWoundMutualExclude: true, ebbHealWoundPathUsed: 'wounds' } } };

            const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
            SLAChat.applyEbbHealWoundOrLockFromMessage(message, html);

            const healBtn = html.querySelector('.damage-roll');
            const woundBtn = html.querySelector('.sla-ebb-remove-wounds-btn');
            return {
                healDisabled: healBtn.disabled,
                healHasTitle: Boolean(healBtn.getAttribute('title')),
                woundDisabled: woundBtn.disabled,
                woundHasTitle: Boolean(woundBtn.getAttribute('title'))
            };
        });

        // "wounds" path used -> heal button locked (can't also heal), wound button shows "already used".
        expect(result.healDisabled).toBe(true);
        expect(result.healHasTitle).toBe(true);
        expect(result.woundDisabled).toBe(true);
        expect(result.woundHasTitle).toBe(true);
    });

    test('applyEbbHealWoundOrLockFromMessage is a no-op when no path has been used yet', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const html = document.createElement('div');
            html.innerHTML =
                '<div class="sla-chat-card">' +
                '<button class="damage-roll"></button>' +
                '<button class="sla-ebb-remove-wounds-btn"></button>' +
                '</div>';
            const message = { flags: { sla: { ebbHealWoundMutualExclude: true } } };

            const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
            SLAChat.applyEbbHealWoundOrLockFromMessage(message, html);

            return {
                healDisabled: html.querySelector('.damage-roll').disabled,
                woundDisabled: html.querySelector('.sla-ebb-remove-wounds-btn').disabled
            };
        });

        expect(result.healDisabled).toBe(false);
        expect(result.woundDisabled).toBe(false);
    });

    test('onRenderChatMessage relabels the apply-damage and Ebb-effect buttons with the resolved target name', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const stamp = Date.now();
            // fromUuid() resolves any document type; an Actor stands in for the target document
            // here since onRenderChatMessage only reads .name off whatever it resolves.
            const [target] = await Actor.createDocuments([{ name: `E2E Render Target ${stamp}`, type: 'character' }]);

            const html = document.createElement('div');
            html.innerHTML =
                '<div class="apply-damage-btn" data-target="target"></div>' +
                '<div class="sla-ebb-effect-actions">' +
                '<button class="sla-ebb-apply-effect-btn" data-target="target"></button>' +
                '</div>';
            const message = { flags: { sla: { targets: [target.uuid] } } };

            const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
            await SLAChat.onRenderChatMessage(message, html, {});

            const dmgBtn = html.querySelector('.apply-damage-btn');
            const ebbBtn = html.querySelector('.sla-ebb-apply-effect-btn');
            const persisted = {
                dmgLabel: dmgBtn.innerHTML,
                dmgTargetUuid: dmgBtn.getAttribute('data-target-uuid'),
                ebbLabel: ebbBtn.innerHTML,
                ebbTargetUuid: ebbBtn.getAttribute('data-target-uuid')
            };
            await target.delete();
            return persisted;
        });

        expect(result.dmgLabel).toContain('E2E Render Target');
        expect(result.dmgTargetUuid).toBeTruthy();
        expect(result.ebbLabel).toContain('E2E Render Target');
        expect(result.ebbTargetUuid).toBeTruthy();
    });

    test('chat-damage-result.hbs renders a clickable, enabled Undo button', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-damage-result.hbs',
                {
                    victimName: 'Target',
                    rawDamage: 8,
                    effectivePV: 2,
                    finalDamage: 6,
                    hpData: { old: 10, new: 4 },
                    armorData: null,
                    undo: { victimUuid: 'Actor.xyz', undone: false }
                }
            );
            const fragment = document.createElement('div');
            fragment.innerHTML = content;
            const btn = fragment.querySelector('.undo-damage-btn');
            return {
                found: Boolean(btn),
                disabled: btn?.disabled,
                victimUuid: btn?.getAttribute('data-victim-uuid')
            };
        });

        expect(result.found).toBe(true);
        expect(result.disabled).toBe(false);
        expect(result.victimUuid).toBe('Actor.xyz');
    });

    test('chat-damage-result.hbs renders a disabled Undo button once undo.undone is true', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-damage-result.hbs',
                {
                    victimName: 'Target',
                    rawDamage: 8,
                    effectivePV: 2,
                    finalDamage: 6,
                    hpData: { old: 10, new: 4 },
                    armorData: null,
                    undo: { victimUuid: 'Actor.xyz', undone: true }
                }
            );
            const fragment = document.createElement('div');
            fragment.innerHTML = content;
            const btn = fragment.querySelector('.undo-damage-btn');
            return { disabled: btn?.disabled, hasTitle: Boolean(btn?.getAttribute('title')) };
        });

        expect(result.disabled).toBe(true);
        expect(result.hasTitle).toBe(true);
    });

    test('applyUndoLockFromMessage disables the Undo button once the message flags say undone', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const html = document.createElement('div');
            html.innerHTML =
                '<div class="sla-chat-card damage-result">' + '<button class="undo-damage-btn"></button>' + '</div>';
            const message = { flags: { sla: { undo: { undone: true } } } };

            const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
            SLAChat.applyUndoLockFromMessage(message, html);

            const btn = html.querySelector('.undo-damage-btn');
            return { disabled: btn.disabled, hasTitle: Boolean(btn.getAttribute('title')) };
        });

        expect(result.disabled).toBe(true);
        expect(result.hasTitle).toBe(true);
    });

    test('applyUndoLockFromMessage is a no-op when the message has not been undone', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const html = document.createElement('div');
            html.innerHTML =
                '<div class="sla-chat-card damage-result">' + '<button class="undo-damage-btn"></button>' + '</div>';
            const message = { flags: { sla: { undo: { undone: false } } } };

            const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
            SLAChat.applyUndoLockFromMessage(message, html);

            return { disabled: html.querySelector('.undo-damage-btn').disabled };
        });

        expect(result.disabled).toBe(false);
    });

    test('onRenderChatMessage strips the Undo button for non-GM viewers', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const html = document.createElement('div');
            html.innerHTML = '<div class="sla-chat-card damage-result"><button class="undo-damage-btn"></button></div>';
            const message = { flags: { sla: {} } };

            // isGM is typically inherited (not an own property), so there is nothing to restore
            // via defineProperty afterward -- deleting the instance override reveals it again.
            const hadOwnDescriptor = Object.prototype.hasOwnProperty.call(game.user, 'isGM');
            const originalDescriptor = hadOwnDescriptor ? Object.getOwnPropertyDescriptor(game.user, 'isGM') : null;
            Object.defineProperty(game.user, 'isGM', { configurable: true, get: () => false });
            try {
                const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
                await SLAChat.onRenderChatMessage(message, html, {});
            } finally {
                if (hadOwnDescriptor) {
                    Object.defineProperty(game.user, 'isGM', originalDescriptor);
                } else {
                    delete game.user.isGM;
                }
            }

            return { found: Boolean(html.querySelector('.undo-damage-btn')) };
        });

        expect(result.found).toBe(false);
    });

    // The Adjust Difficulty row is the GM's tool: the stored card carries it, and the render hook drops it for players.
    for (const viewer of ['player', 'GM']) {
        test(`onRenderChatMessage leaves the difficulty buttons only for the GM (${viewer} viewer)`, async ({
            page
        }) => {
            const result = await page.evaluate(async (asGM) => {
                const content = await foundry.applications.handlebars.renderTemplate(
                    'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
                    {
                        actorUuid: 'Actor.xyz',
                        outcome: 'success',
                        itemName: 'DETECT',
                        successTotal: 11,
                        skillDice: [{ total: 8, isHit: true }],
                        isWeapon: false,
                        isEbb: false,
                        mos: { isSuccess: true }
                    }
                );
                const html = document.createElement('div');
                html.innerHTML = content;
                const rendered = html.querySelectorAll('.sla-diff-btn').length;

                const hadOwnDescriptor = Object.prototype.hasOwnProperty.call(game.user, 'isGM');
                const originalDescriptor = hadOwnDescriptor ? Object.getOwnPropertyDescriptor(game.user, 'isGM') : null;
                Object.defineProperty(game.user, 'isGM', { configurable: true, get: () => asGM });
                try {
                    const { SLAChat } = await import('/systems/sla-industries/module/helpers/chat.mjs');
                    await SLAChat.onRenderChatMessage({ flags: { sla: {} } }, html, {});
                } finally {
                    if (hadOwnDescriptor) {
                        Object.defineProperty(game.user, 'isGM', originalDescriptor);
                    } else {
                        delete game.user.isGM;
                    }
                }

                return {
                    rendered,
                    rows: html.querySelectorAll('.sla-difficulty-select').length,
                    buttons: html.querySelectorAll('.sla-diff-btn').length
                };
            }, viewer === 'GM');

            // The template itself still renders all five TN buttons; only the viewer decides whether they stay.
            expect(result.rendered).toBe(5);
            if (viewer === 'GM') {
                expect(result.rows).toBe(1);
                expect(result.buttons).toBe(5);
            } else {
                expect(result.rows).toBe(0);
                expect(result.buttons).toBe(0);
            }
        });
    }

    test('success-die breakdown is collapsed in a real stored chat message, and the total toggles it (#444)', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const roll = await new Roll('1d10 + 2d10').evaluate();
            const { generateDiceTooltip } = await import('/systems/sla-industries/module/helpers/dice.mjs');
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
                {
                    actorUuid: 'Actor.xyz',
                    outcome: 'success',
                    itemName: 'PISTOL',
                    successTotal: 12,
                    tooltip: generateDiceTooltip(roll, 3),
                    skillDice: [],
                    mos: { isSuccess: true }
                }
            );
            const msg = await ChatMessage.create({ content, rolls: [roll] });
            ui.sidebar?.expand?.();
            ui.sidebar?.changeTab?.('chat', 'primary');
            return msg.id;
        });
        const tooltip = page.locator(`#chat .chat-message[data-message-id="${result}"] .dice-tooltip`);
        await expect(tooltip).toBeHidden({ timeout: 15_000 });
        const toggle = page.locator(`#chat .chat-message[data-message-id="${result}"] .roll-toggle`);
        await toggle.click();
        await expect(tooltip).toBeVisible();
        await toggle.click();
        await expect(tooltip).toBeHidden();
        await page.evaluate((id) => game.messages.get(id)?.delete(), result);
    });

    test('damage card total toggles a collapsed breakdown in a real stored chat message (#548)', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const roll = await new Roll('2d10 - 4').evaluate();
            const rawTotal = roll.total;
            // 2d10 - 4 ranges from 2 to 16, so a minimum of 17 is always raised: the test never depends on the dice.
            const minDamage = 17;
            const { buildDamageTooltip } = await import('/systems/sla-industries/module/helpers/dice.mjs');
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-damage.hbs',
                {
                    damageTotal: Math.max(rawTotal, minDamage),
                    adValue: 0,
                    tooltip: buildDamageTooltip(roll, { rawTotal, minDamage }),
                    flavor: ''
                }
            );
            const msg = await ChatMessage.create({ content, rolls: [roll] });
            ui.sidebar?.expand?.();
            ui.sidebar?.changeTab?.('chat', 'primary');
            return msg.id;
        });
        const card = page.locator(`#chat .chat-message[data-message-id="${result}"] .sla-chat-card--damage`);
        const tooltip = card.locator('.dice-tooltip');
        await expect(tooltip).toBeHidden({ timeout: 15_000 });
        const toggle = card.locator('.roll-toggle');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.click();
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toContainText('2d10 - 4');
        await expect(tooltip).toContainText('Raised to minimum damage 17 (final 17)');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        // A Foundry tour overlay can sit over the chat after the first click; dispatch the second click directly.
        await toggle.evaluate((el) => el.click());
        await expect(tooltip).toBeHidden();
        await page.evaluate((id) => game.messages.get(id)?.delete(), result);
    });

    test('chat-weapon-rolls.hbs renders token-styled, keyboard-reachable controls with no inline styles', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
                {
                    actorUuid: 'Actor.xyz',
                    outcome: 'success',
                    itemName: 'PISTOL',
                    successTotal: 12,
                    tooltip: '<div class="dice-tooltip is-collapsed">breakdown</div>',
                    skillDice: [
                        { total: 9, isHit: true },
                        { total: 3, isHit: false }
                    ],
                    showDamageButton: true,
                    dmgFormula: '2d6',
                    canUseLuck: true,
                    luckValue: 2,
                    mos: { isSuccess: true, effect: 'Hit' }
                }
            );
            const host = document.createElement('div');
            host.innerHTML = content;
            document.body.appendChild(host);
            try {
                const card = host.querySelector('.sla-chat-card');
                const toggle = host.querySelector('.roll-toggle');
                const luck = host.querySelector('.chat-btn-luck');
                const damage = host.querySelector('.damage-roll');
                const box = (el) => el?.getBoundingClientRect();
                toggle.click();
                return {
                    inlineStyled: host.querySelectorAll('[style]').length,
                    hasSuccess: card.classList.contains('is-success'),
                    toggleIsButton: toggle.tagName === 'BUTTON',
                    toggleType: toggle.getAttribute('type'),
                    luckVisible: box(luck).width > 0 && box(luck).height > 0,
                    damageVisible: box(damage).width > 0 && box(damage).height > 0,
                    tooltipHidden: host.querySelector('.dice-tooltip').classList.contains('is-collapsed'),
                    buttonsWithoutType: [...host.querySelectorAll('button')].filter((b) => !b.getAttribute('type'))
                        .length
                };
            } finally {
                host.remove();
            }
        });

        expect(result.inlineStyled).toBe(0);
        expect(result.hasSuccess).toBe(true);
        expect(result.toggleIsButton).toBe(true);
        expect(result.toggleType).toBe('button');
        expect(result.luckVisible).toBe(true);
        expect(result.damageVisible).toBe(true);
        expect(result.buttonsWithoutType).toBe(0);
    });

    test('chat-damage.hbs renders a primary Apply-to-Target button and no inline styles', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const content = await foundry.applications.handlebars.renderTemplate(
                'systems/sla-industries/templates/chat/chat-damage.hbs',
                { damageTotal: 7, adValue: 2, pvMod: -1, ammoName: 'AP', flavor: '' }
            );
            const host = document.createElement('div');
            host.innerHTML = content;
            return {
                inlineStyled: host.querySelectorAll('[style]').length,
                primary: host.querySelectorAll('.apply-damage-btn.sla-chat-btn--primary[data-target="target"]').length,
                targets: [...host.querySelectorAll('.apply-damage-btn')].map((b) => b.dataset.target)
            };
        });

        expect(result.inlineStyled).toBe(0);
        expect(result.primary).toBe(1);
        expect(result.targets).toEqual(['target', 'selected']);
    });
    test('reload, drug, toxicant and damage-result cards render localized text in definition lists', async ({
        page
    }) => {
        const result = await page.evaluate(async () => {
            const render = (name, data) =>
                foundry.applications.handlebars.renderTemplate(`systems/sla-industries/templates/chat/${name}`, data);
            const cards = {
                reload: await render('reload.hbs', {
                    weaponName: 'Pistol',
                    actorName: 'Kade',
                    magazineName: 'Clip',
                    ammoLoaded: 12,
                    magazinesRemaining: 2
                }),
                drug: await render('drug-use.hbs', {
                    itemName: 'Stim',
                    actorName: 'Kade',
                    duration: '1 hour',
                    remaining: 1
                }),
                toxicant: await render('toxicant-infection.hbs', {
                    itemName: 'Spore',
                    actorName: 'Kade',
                    sdRaw: 5,
                    strVal: 4,
                    total: 9,
                    infectionRating: 10,
                    success: false
                }),
                damage: await render('chat-damage-result.hbs', {
                    victimName: 'Target',
                    rawDamage: 8,
                    effectivePV: 2,
                    finalDamage: 6,
                    hpData: { old: 10, new: 4 },
                    undo: { victimUuid: 'Actor.xyz', undone: false }
                })
            };
            return Object.fromEntries(
                Object.entries(cards).map(([name, html]) => {
                    const host = document.createElement('div');
                    host.innerHTML = html;
                    return [
                        name,
                        {
                            // A missing language key renders as the key itself.
                            unresolvedKeys: /SLA\.Chat\./.test(host.textContent),
                            facts: host.querySelectorAll('dl.sla-chat-facts dt').length,
                            inlineStyled: host.querySelectorAll('[style]').length
                        }
                    ];
                })
            );
        });

        for (const [name, card] of Object.entries(result)) {
            expect(card.unresolvedKeys, `${name} shows a raw language key`).toBe(false);
            expect(card.facts, `${name} has label/value pairs`).toBeGreaterThan(0);
            expect(card.inlineStyled, `${name} has inline styles`).toBe(0);
        }
    });
});
