/**
 * Issue #418: head-wound side effects must respect document permissions.
 * Relayed head wounds are accepted only from a sender who owns the attacking actor.
 */
import { englishI18n } from './support/i18n.mjs';
import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('SlaActor#_onUpdate (source contract)', () => {
    test('returns early on clients that did not make the update, before any write', () => {
        const src = readFileSync(join(root, 'module/documents/actor.mjs'), 'utf8');
        const body = src.slice(src.indexOf('async _onUpdate('));
        const guard = body.indexOf('if (game.user.id !== userId) return;');
        assert.ok(guard > 0, 'guard missing');
        assert.ok(guard < body.indexOf('this.update('), 'guard must precede the HP clamp write');
        assert.ok(guard < body.indexOf('handleWoundEffects('), 'guard must precede wound effects');
    });
});

describe('system.json', () => {
    test('enables system sockets for the head-wound relay', () => {
        const manifest = JSON.parse(readFileSync(join(root, 'system.json'), 'utf8'));
        assert.equal(manifest.socket, true);
    });
});

describe('applyHeadshotSideEffect', () => {
    let applyHeadshotSideEffect;
    let emitted;
    let handlers;

    const setGame = ({ canModify, activeGM = { id: 'gm' } }) => {
        const actor = {
            uuid: 'Actor.target',
            system: { wounds: { head: false } },
            updates: [],
            canUserModify: () => canModify,
            async update(data) {
                this.updates.push(data);
            }
        };
        globalThis.game = {
            i18n: englishI18n,
            user: { targets: { size: 1, first: () => ({ actor }) } },
            users: { activeGM },
            socket: {
                emit: (event, data) => emitted.push([event, data]),
                on: (event, fn) => handlers.set(event, fn)
            }
        };
        return actor;
    };

    beforeEach(async () => {
        emitted = [];
        handlers = new Map();
        globalThis.Hooks = { once: () => {} };
        ({ applyHeadshotSideEffect } = await import('../../module/sheets/actor/sheet-helpers.mjs'));
    });

    afterEach(() => {
        delete globalThis.game;
        delete globalThis.Hooks;
    });

    test('writes directly when the user can modify the target', async () => {
        const actor = setGame({ canModify: true });
        const notes = [];
        await applyHeadshotSideEffect(notes, { uuid: 'Actor.attacker' });
        assert.deepEqual(actor.updates, [{ 'system.wounds.head': true }]);
        assert.equal(emitted.length, 0);
        assert.equal(notes.length, 1);
    });

    test('relays the action, target and attacker uuids to the GM when the user cannot modify the target', async () => {
        const actor = setGame({ canModify: false });
        const notes = [];
        await applyHeadshotSideEffect(notes, { uuid: 'Actor.attacker' });
        assert.equal(actor.updates.length, 0);
        assert.deepEqual(emitted, [
            [
                'system.sla-industries',
                { action: 'applyHeadWound', actorUuid: 'Actor.target', attackerUuid: 'Actor.attacker' }
            ]
        ]);
        assert.equal(notes.length, 1);
    });

    test('reports and does not write or emit when no GM is online', async () => {
        const actor = setGame({ canModify: false, activeGM: null });
        const notes = [];
        await applyHeadshotSideEffect(notes, { uuid: 'Actor.attacker' });
        assert.equal(actor.updates.length, 0);
        assert.equal(emitted.length, 0);
        assert.match(notes[0], /no GM is online/);
    });
});

describe('handleHeadshotSocketMessage (active-GM side of the relay)', () => {
    let handleHeadshotSocketMessage;

    const makeActor = (head = false, { ownedBy = [] } = {}) => ({
        documentName: 'Actor',
        system: { wounds: { head } },
        updates: [],
        testUserPermission: (user) => ownedBy.includes(user.id),
        async update(data) {
            this.updates.push(data);
        }
    });

    const PLAYER = { id: 'player' };
    const OTHER = { id: 'other' };

    const setup = ({ isActiveGM = true, docs = {} } = {}) => {
        globalThis.game = {
            user: { isActiveGM },
            users: { get: (id) => ({ player: PLAYER, other: OTHER })[id] }
        };
        globalThis.fromUuid = async (uuid) => docs[uuid] ?? null;
    };

    const attackerOwnedByPlayer = makeActor(false, { ownedBy: ['player'] });

    beforeEach(async () => {
        globalThis.Hooks = { once: () => {} };
        ({ handleHeadshotSocketMessage } = await import('../../module/sheets/actor/sheet-helpers.mjs'));
    });

    afterEach(() => {
        delete globalThis.game;
        delete globalThis.fromUuid;
        delete globalThis.Hooks;
    });

    test('applies the head wound when the sender owns the attacker', async () => {
        const actor = makeActor();
        setup({ docs: { 'Actor.a': actor, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Actor.a', attackerUuid: 'Actor.att' },
            'player'
        );
        assert.deepEqual(actor.updates, [{ 'system.wounds.head': true }]);
    });

    test('unwraps a token uuid to its actor', async () => {
        const actor = makeActor();
        setup({ docs: { 'Scene.s.Token.t': { documentName: 'Token', actor }, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Scene.s.Token.t', attackerUuid: 'Actor.att' },
            'player'
        );
        assert.equal(actor.updates.length, 1);
    });

    test('refuses when the sender does not own the attacker', async () => {
        const actor = makeActor();
        setup({ docs: { 'Actor.a': actor, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Actor.a', attackerUuid: 'Actor.att' },
            'other'
        );
        assert.equal(actor.updates.length, 0);
    });

    test('fails closed when the socket does not name the sender', async () => {
        const actor = makeActor();
        setup({ docs: { 'Actor.a': actor, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage({
            action: 'applyHeadWound',
            actorUuid: 'Actor.a',
            attackerUuid: 'Actor.att'
        });
        assert.equal(actor.updates.length, 0);
    });

    test('does nothing when the actor already has the head wound', async () => {
        const actor = makeActor(true);
        setup({ docs: { 'Actor.a': actor, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Actor.a', attackerUuid: 'Actor.att' },
            'player'
        );
        assert.equal(actor.updates.length, 0);
    });

    test('ignores clients that are not the active GM', async () => {
        const actor = makeActor();
        setup({ isActiveGM: false, docs: { 'Actor.a': actor, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Actor.a', attackerUuid: 'Actor.att' },
            'player'
        );
        assert.equal(actor.updates.length, 0);
    });

    test('ignores unknown actions, missing/invalid uuids and non-actor documents', async () => {
        const actor = makeActor();
        const item = { ...makeActor(), documentName: 'Item' };
        setup({ docs: { 'Actor.a': actor, 'Item.i': item, 'Actor.att': attackerOwnedByPlayer } });
        await handleHeadshotSocketMessage(
            { action: 'deleteEverything', actorUuid: 'Actor.a', attackerUuid: 'Actor.att' },
            'player'
        );
        await handleHeadshotSocketMessage({ action: 'applyHeadWound', actorUuid: 'Actor.a' }, 'player');
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 42, attackerUuid: 'Actor.att' },
            'player'
        );
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Item.i', attackerUuid: 'Actor.att' },
            'player'
        );
        await handleHeadshotSocketMessage(
            { action: 'applyHeadWound', actorUuid: 'Actor.missing', attackerUuid: 'Actor.att' },
            'player'
        );
        await handleHeadshotSocketMessage(undefined, 'player');
        assert.equal(actor.updates.length, 0);
        assert.equal(item.updates.length, 0);
    });
});
