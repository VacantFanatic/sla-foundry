import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { statPendingView } from '../../module/helpers/xp-stat-display-pure.mjs';

describe('xp-stat-display-pure', () => {
    it('shows nothing pending and only allows +1 when no increase is queued', () => {
        assert.deepEqual(statPendingView(undefined, 2), {
            pending: 0,
            hasPending: false,
            newValue: 2,
            canIncrease: true,
            canDecrease: false
        });
    });

    it('treats a queued +1 as pending, shows current → new, and only allows -1', () => {
        assert.deepEqual(statPendingView(1, 0), {
            pending: 1,
            hasPending: true,
            newValue: 1,
            canIncrease: false,
            canDecrease: true
        });
    });

    it('goes back to the empty view once the increase is removed (the #473 case)', () => {
        const removed = statPendingView(0, 0);
        assert.equal(removed.hasPending, false);
        assert.equal(removed.canDecrease, false);
        assert.equal(removed.newValue, 0);
    });

    it('ignores junk input', () => {
        assert.equal(statPendingView(null, 'x').newValue, 0);
        assert.equal(statPendingView(-3, 1).hasPending, false);
    });
});
