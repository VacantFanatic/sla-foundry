/**
 * The moved flag is shared through the combatant, so every client sees a move. It only locks the turn it was set in.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    isMovedThisTurn,
    movementTurnKey,
    MOVED_FLAG,
    MOVED_TURN_FLAG,
    SYSTEM_ID
} from '../../module/helpers/combat-movement.mjs';

const combat = { round: 2, turn: 1 };
const combatant = (flags) => ({ flags: { [SYSTEM_ID]: flags } });

describe('isMovedThisTurn', () => {
    test('a move made this turn locks the combatant on every client', () => {
        const flags = { [MOVED_FLAG]: true, [MOVED_TURN_FLAG]: movementTurnKey(combat) };
        assert.equal(isMovedThisTurn(combatant(flags), combat), true);
    });

    test('a flag from an earlier turn does not lock the current one', () => {
        const flags = { [MOVED_FLAG]: true, [MOVED_TURN_FLAG]: movementTurnKey({ round: 1, turn: 1 }) };
        assert.equal(isMovedThisTurn(combatant(flags), combat), false);
    });

    test('no flag, a cleared flag, or no combatant does not lock', () => {
        assert.equal(isMovedThisTurn(combatant({}), combat), false);
        assert.equal(isMovedThisTurn(combatant({ [MOVED_FLAG]: false }), combat), false);
        assert.equal(isMovedThisTurn(null, combat), false);
    });

    test('the turn key changes with the round and the turn', () => {
        assert.equal(movementTurnKey({ round: 3, turn: 0 }), '3:0');
        assert.notEqual(movementTurnKey({ round: 3, turn: 0 }), movementTurnKey({ round: 3, turn: 1 }));
    });
});
