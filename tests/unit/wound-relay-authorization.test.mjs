/**
 * Wound and head-wound relays: the active GM must derive the target from the chat card, not from ids in the
 * socket payload, and must accept a relay only from the card's author who owns the attacker.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
    buildWoundRelayMessage,
    resolveWoundRelayTarget,
    sanitizeWoundUpdates
} from '../../module/helpers/chat/wound-relay.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const TARGET = 'Scene.abc.Token.def';

const allowed = {
    cardAuthorId: 'player1',
    senderId: 'player1',
    attackerOwnedBySender: true,
    targets: [TARGET]
};

describe('resolveWoundRelayTarget', () => {
    test('returns the first target of a card its author sent for an attacker they own', () => {
        assert.equal(resolveWoundRelayTarget(allowed), TARGET);
    });

    test('refuses when the sender is not the card author', () => {
        assert.equal(resolveWoundRelayTarget({ ...allowed, senderId: 'player2' }), null);
    });

    test('refuses when the sender does not own the attacker', () => {
        assert.equal(resolveWoundRelayTarget({ ...allowed, attackerOwnedBySender: false }), null);
    });

    test('refuses when there is no sender id to check', () => {
        assert.equal(resolveWoundRelayTarget({ ...allowed, senderId: undefined }), null);
    });

    test('refuses a card with no targets, or a non-string target', () => {
        assert.equal(resolveWoundRelayTarget({ ...allowed, targets: [] }), null);
        assert.equal(resolveWoundRelayTarget({ ...allowed, targets: [42] }), null);
        assert.equal(resolveWoundRelayTarget({ ...allowed, targets: undefined }), null);
    });
});

describe('sanitizeWoundUpdates', () => {
    test('keeps only true wound flags', () => {
        assert.deepEqual(
            sanitizeWoundUpdates({ 'system.wounds.head': true, 'system.hp.value': 0, 'system.wounds.torso': false }),
            { 'system.wounds.head': true }
        );
    });
});

describe('buildWoundRelayMessage', () => {
    test('carries the card id and sanitized flags, and no target uuid', () => {
        const msg = buildWoundRelayMessage({ messageId: 'msg1', updates: { 'system.wounds.lArm': true } });
        assert.deepEqual(msg, {
            action: 'applyWoundUpdates',
            messageId: 'msg1',
            updates: { 'system.wounds.lArm': true }
        });
        assert.equal('actorUuid' in msg, false);
    });

    test('returns null when nothing valid is left to relay', () => {
        assert.equal(buildWoundRelayMessage({ messageId: 'msg1', updates: { 'system.hp.value': 0 } }), null);
    });
});

describe('relay wiring', () => {
    test('the head-wound relay validates the sender and derives the attacker from the payload only as an ownership check', () => {
        const src = readFileSync(join(root, 'module/sheets/actor/sheet-helpers.mjs'), 'utf8');
        const handler = src.slice(src.indexOf('export async function handleHeadshotSocketMessage'));
        assert.ok(handler.includes('senderId'), 'handler must take the sender id');
        assert.ok(
            handler.includes("testUserPermission(sender, 'OWNER')"),
            'handler must check the sender owns the attacker'
        );
    });
});
