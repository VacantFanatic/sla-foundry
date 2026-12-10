/**
 * Issue #516: a tactical wound update on a target the player does not own must be relayed to the active GM.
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
    test('builds the action, actor uuid and sanitized updates', () => {
        const msg = buildWoundRelayMessage({
            actorUuid: 'Actor.target',
            updates: { 'system.wounds.lArm': true, 'system.hp.value': 0 }
        });
        assert.deepEqual(msg, {
            action: 'applyWoundUpdates',
            actorUuid: 'Actor.target',
            updates: { 'system.wounds.lArm': true }
        });
    });

    test('returns null when nothing valid is left to relay', () => {
        assert.equal(buildWoundRelayMessage({ actorUuid: 'Actor.target', updates: { 'system.hp.value': 0 } }), null);
        assert.equal(buildWoundRelayMessage({ actorUuid: 'Actor.target', updates: {} }), null);
    });
});

describe('relay emit and GM-side handler', () => {
    let emitted;
    let handlers;
    let actorsByUuid;

    const makeActor = (documentName = 'Actor') => ({
        documentName,
        updates: [],
        async update(data) {
            this.updates.push(data);
        }
    });

    const setGame = ({ isActiveGM = true, hasGM = true } = {}) => {
        globalThis.game = {
            user: { isActiveGM },
            users: { activeGM: hasGM ? { id: 'gm' } : null },
            socket: {
                emit: (event, data) => emitted.push([event, data]),
                on: (event, fn) => handlers.set(event, fn)
            }
        };
    };

    beforeEach(() => {
        emitted = [];
        handlers = new Map();
        actorsByUuid = {};
        globalThis.fromUuid = async (uuid) => actorsByUuid[uuid] ?? null;
    });

    afterEach(() => {
        delete globalThis.game;
        delete globalThis.fromUuid;
    });

    test('relayWoundUpdates emits one message on the shared system socket event', async () => {
        setGame();
        const { relayWoundUpdates } = await import('../../module/helpers/chat/wound-relay.mjs');
        relayWoundUpdates('Actor.target', { 'system.wounds.rArm': true });
        assert.deepEqual(emitted, [
            [
                'system.sla-industries',
                { action: 'applyWoundUpdates', actorUuid: 'Actor.target', updates: { 'system.wounds.rArm': true } }
            ]
        ]);
    });

    test('the active GM applies a relayed wound update', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        const actor = makeActor();
        actorsByUuid['Actor.target'] = actor;
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 'Actor.target',
            updates: { 'system.wounds.lLeg': true }
        });
        assert.deepEqual(actor.updates, [{ 'system.wounds.lLeg': true }]);
    });

    test('unwraps a token uuid to its actor', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        const actor = makeActor();
        actorsByUuid['Scene.s.Token.t'] = { documentName: 'Token', actor };
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 'Scene.s.Token.t',
            updates: { 'system.wounds.lArm': true }
        });
        assert.equal(actor.updates.length, 1);
    });

    test('ignores clients that are not the active GM', async () => {
        setGame({ isActiveGM: false });
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        const actor = makeActor();
        actorsByUuid['Actor.target'] = actor;
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 'Actor.target',
            updates: { 'system.wounds.lArm': true }
        });
        assert.equal(actor.updates.length, 0);
    });

    test('ignores other actions, bad uuids, non-actor documents and non-wound keys', async () => {
        setGame();
        const { handleWoundRelaySocketMessage } = await import('../../module/helpers/chat/wound-relay.mjs');
        const actor = makeActor();
        const item = makeActor('Item');
        actorsByUuid['Actor.target'] = actor;
        actorsByUuid['Item.i'] = item;
        await handleWoundRelaySocketMessage({ action: 'applyHeadWound', actorUuid: 'Actor.target' });
        await handleWoundRelaySocketMessage({ action: 'applyWoundUpdates', updates: { 'system.wounds.lArm': true } });
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 42,
            updates: { 'system.wounds.lArm': true }
        });
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 'Item.i',
            updates: { 'system.wounds.lArm': true }
        });
        await handleWoundRelaySocketMessage({
            action: 'applyWoundUpdates',
            actorUuid: 'Actor.target',
            updates: { 'system.finance.credits': 1000 }
        });
        await handleWoundRelaySocketMessage(undefined);
        assert.equal(actor.updates.length, 0);
        assert.equal(item.updates.length, 0);
    });
});

describe('source wiring', () => {
    test('the chat wound action uses the decision and relays instead of updating unconditionally', () => {
        const src = readFileSync(join(root, 'module/helpers/chat/handlers.mjs'), 'utf8');
        assert.match(src, /decideWoundWrite\(/);
        assert.match(src, /relayWoundUpdates\(/);
        assert.match(src, /writeMode === 'direct'\)\s*\{\s*await targetActor\.update\(outcome\.woundUpdates\)/);
    });

    test('the GM-side relay handler is registered on ready', () => {
        const src = readFileSync(join(root, 'module/sla-industries.mjs'), 'utf8');
        assert.match(src, /Hooks\.once\('ready', registerWoundRelaySocket\)/);
    });
});
