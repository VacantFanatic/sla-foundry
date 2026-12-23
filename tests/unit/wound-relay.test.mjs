/**
 * Issue #516: a tactical wound update on a target the player does not own must be relayed to the active GM.
 * The GM takes the target from the chat card, and only the card's author who owns the attacker may relay.
 */
import './support/i18n.mjs';
import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
    buildWoundRelayMessage,
    decideWoundWrite,
    sanitizeWoundUpdates
} from '../../module/helpers/chat/wound-relay.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('decideWoundWrite', () => {
    test('writes directly when the user can modify the target', () => {
        assert.equal(decideWoundWrite({ canModify: true, hasActiveGM: false }), 'direct');
        assert.equal(decideWoundWrite({ canModify: true, hasActiveGM: true }), 'direct');
    });

    test('relays to the GM when the user cannot modify the target and a GM is online', () => {
        assert.equal(decideWoundWrite({ canModify: false, hasActiveGM: true }), 'relay');
    });

    test('blocks when the user cannot modify the target and no GM is online', () => {
        assert.equal(decideWoundWrite({ canModify: false, hasActiveGM: false }), 'blocked');
    });
});

describe('sanitizeWoundUpdates', () => {
    test('keeps only wound flags set to true', () => {
        const out = sanitizeWoundUpdates({
            'system.wounds.lArm': true,
            'system.wounds.rLeg': false,
            'system.wounds.head': 'yes'
        });
        assert.deepEqual(out, { 'system.wounds.lArm': true });
    });

    test('drops any key outside the wound flags', () => {
        const out = sanitizeWoundUpdates({
            'system.hp.value': 0,
            'system.finance.credits': 999999,
            'system.wounds.torso': true,
            'flags.sla.x': true
        });
        assert.deepEqual(out, { 'system.wounds.torso': true });
    });

    test('returns an empty object for non-object input', () => {
        assert.deepEqual(sanitizeWoundUpdates(null), {});
        assert.deepEqual(sanitizeWoundUpdates('system.wounds.head'), {});
    });
});

describe('buildWoundRelayMessage', () => {
    test('builds the action, card id and sanitized updates, with no target uuid', () => {
        const msg = buildWoundRelayMessage({
            messageId: 'msg1',
            updates: { 'system.wounds.lArm': true, 'system.hp.value': 0 }
        });
        assert.deepEqual(msg, {
            action: 'applyWoundUpdates',
            messageId: 'msg1',
            updates: { 'system.wounds.lArm': true }
        });
        assert.equal('actorUuid' in msg, false);
    });

    test('returns null when nothing valid is left to relay', () => {
        assert.equal(buildWoundRelayMessage({ messageId: 'msg1', updates: { 'system.hp.value': 0 } }), null);
        assert.equal(buildWoundRelayMessage({ messageId: 'msg1', updates: {} }), null);
    });
});

describe('relay emit and GM-side handler', () => {
    let emitted;
    let handlers;
    let actorsByUuid;
    let messagesById;
    let usersById;

    const makeActor = (documentName = 'Actor', { ownedBy = [] } = {}) => ({
        documentName,
        updates: [],
        testUserPermission: (user) => ownedBy.includes(user.id),
        async update(data) {
            this.updates.push(data);
        }
    });

    const card = ({ authorId = 'player', attacker = null, targets = ['Actor.target'] } = {}) => ({
        id: 'msg1',
        author: { id: authorId },
        speaker: { actor: attacker?.id ?? null },
        flags: { sla: { targets } }
    });

    let ledgerOverride = null;

    const setGame = ({ isActiveGM = true, hasGM = true } = {}) => {
        globalThis.game = {
            user: { isActiveGM },
            users: { activeGM: hasGM ? { id: 'gm' } : null, get: (id) => usersById[id] },
            messages: { get: (id) => messagesById[id] },
            // Default ledger: what each card was posted with. A test can set ledgerOverride to model an edit.
            settings: {
                get: (_ns, key) => {
                    if (key !== 'attackTargetLedger') return undefined;
                    if (ledgerOverride) return ledgerOverride;
                    return Object.fromEntries(
                        Object.entries(messagesById).map(([id, m]) => [id, m.flags?.sla?.targets ?? []])
                    );
                }
            },
            socket: {
                emit: (event, data) => emitted.push([event, data]),
                on: (event, fn) => handlers.set(event, fn)
            }
        };
        globalThis.ChatMessage = {
            getSpeakerActor: (speaker) => (speaker?.actor ? (globalThis.attackerForSpeaker ?? null) : null)
        };
    };

    beforeEach(() => {
        ledgerOverride = null;
        emitted = [];
        handlers = new Map();
        actorsByUuid = {};
        messagesById = {};
        usersById = { player: { id: 'player' }, other: { id: 'other' } };
        globalThis.fromUuid = async (uuid) => actorsByUuid[uuid] ?? null;
    });

    afterEach(() => {
        delete globalThis.game;
        delete globalThis.fromUuid;
        delete globalThis.ChatMessage;
        delete globalThis.attackerForSpeaker;
    });

    test('relayWoundUpdates emits the card id and flags on the shared system socket event', async () => {
        setGame();
        const { relayWoundUpdates } = await import('../../module/helpers/chat/wound-relay.mjs');
        relayWoundUpdates('msg1', { 'system.wounds.rArm': true });
        assert.deepEqual(emitted, [
            [
                'system.sla-industries',
                { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.rArm': true } }
            ]
        ]);
    });

    test('the active GM applies the wound to the card target when the author owns the attacker', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        const attacker = makeActor('Actor', { ownedBy: ['player'] });
        globalThis.attackerForSpeaker = attacker;
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lLeg': true } },
            'player'
        );
        assert.deepEqual(target.updates, [{ 'system.wounds.lLeg': true }]);
    });

    test('an author who edits the targets on their own card cannot redirect the wound', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const recordedTarget = makeActor();
        const redirected = makeActor();
        actorsByUuid['Actor.target'] = recordedTarget;
        actorsByUuid['Actor.redirected'] = redirected;
        // The GM recorded the original target when the card was created.
        ledgerOverride = { msg1: ['Actor.target'] };
        // The author then rewrites the card's own flags to point at a different actor.
        messagesById.msg1 = card({ attacker: { id: 'a1' }, targets: ['Actor.redirected'] });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.torso': true } },
            'player'
        );
        assert.deepEqual(redirected.updates, []);
        assert.deepEqual(recordedTarget.updates, [{ 'system.wounds.torso': true }]);
    });

    test('a card the GM never recorded fails closed', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        ledgerOverride = {};
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        assert.deepEqual(target.updates, []);
    });

    test('ignores a target uuid sent in the payload and uses the card target instead', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const cardTarget = makeActor();
        const forged = makeActor();
        actorsByUuid['Actor.target'] = cardTarget;
        actorsByUuid['Actor.forged'] = forged;
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            {
                action: 'applyWoundUpdates',
                messageId: 'msg1',
                actorUuid: 'Actor.forged',
                updates: { 'system.wounds.lArm': true }
            },
            'player'
        );
        assert.equal(forged.updates.length, 0);
        assert.deepEqual(cardTarget.updates, [{ 'system.wounds.lArm': true }]);
    });

    test('refuses when the sender is not the card author', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['other'] });
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        messagesById.msg1 = card({ authorId: 'player', attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'other'
        );
        assert.equal(target.updates.length, 0);
    });

    test('refuses when the card attacker is not owned by the sender', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['gm-only'] });
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        assert.equal(target.updates.length, 0);
    });

    test('fails closed when the socket does not name the sender', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            messageId: 'msg1',
            updates: { 'system.wounds.lArm': true }
        });
        assert.equal(target.updates.length, 0);
    });

    test('unwraps a token uuid on the card target to its actor', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const target = makeActor();
        actorsByUuid['Scene.s.Token.t'] = { documentName: 'Token', actor: target };
        messagesById.msg1 = card({ attacker: { id: 'a1' }, targets: ['Scene.s.Token.t'] });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        assert.equal(target.updates.length, 1);
    });

    test('ignores clients that are not the active GM', async () => {
        setGame({ isActiveGM: false });
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const target = makeActor();
        actorsByUuid['Actor.target'] = target;
        messagesById.msg1 = card({ attacker: { id: 'a1' } });
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        assert.equal(target.updates.length, 0);
    });

    test('ignores other actions, missing ids, non-actor targets and non-wound keys', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        globalThis.attackerForSpeaker = makeActor('Actor', { ownedBy: ['player'] });
        const item = makeActor('Item');
        actorsByUuid['Item.i'] = item;
        messagesById.msg1 = card({ attacker: { id: 'a1' }, targets: ['Item.i'] });
        await handleWoundRelaySocketMessage({ action: 'applyHeadWound', messageId: 'msg1' }, 'player');
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        await handleWoundRelaySocketMessage(
            { action: 'applyWoundUpdates', messageId: 'msg1', updates: { 'system.wounds.lArm': true } },
            'player'
        );
        await handleWoundRelaySocketMessage(undefined, 'player');
        assert.equal(item.updates.length, 0);
    });
});

describe('source wiring', () => {
    test('the chat wound action uses the decision and relays instead of updating unconditionally', () => {
        const src = readFileSync(join(root, 'module/helpers/chat/handlers.mjs'), 'utf8');
        assert.match(src, /decideWoundWrite\(/);
        assert.match(src, /relayWoundUpdates\(getChatMessageId\(card\)/);
        assert.match(src, /writeMode === 'direct'\)\s*\{\s*await targetActor\.update\(outcome\.woundUpdates\)/);
    });

    test('the GM-side relay handler is registered on ready', () => {
        const src = readFileSync(join(root, 'module/sla-industries.mjs'), 'utf8');
        assert.match(src, /Hooks\.once\('ready', registerWoundRelaySocket\)/);
    });
});
