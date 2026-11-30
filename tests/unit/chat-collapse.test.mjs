/**
 * Unit tests for collapsible chat cards (no Foundry runtime).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { initCardCollapse, toggleCard } from '../../module/helpers/chat/collapse.mjs';

function makeEl() {
    const attrs = {};
    const classes = new Set();
    return {
        attrs,
        classes,
        firstElementChild: null,
        classList: {
            add: (c) => classes.add(c),
            contains: (c) => classes.has(c),
            toggle: (c, force) => (force ? classes.add(c) : classes.delete(c))
        },
        setAttribute: (k, v) => {
            attrs[k] = v;
        }
    };
}

function makeCard() {
    const card = makeEl();
    card.firstElementChild = makeEl();
    return card;
}

describe('chat card collapse', () => {
    test('cards are collapsed by default', () => {
        const card = makeCard();
        initCardCollapse(card, 'msg-default');
        assert.ok(card.classes.has('is-collapsed'));
        assert.ok(card.classes.has('is-collapsible'));
        assert.equal(card.firstElementChild.attrs['aria-expanded'], 'false');
    });

    test('toggle expands, and the state survives a re-render of the same message', () => {
        const card = makeCard();
        initCardCollapse(card, 'msg-persist');
        assert.equal(toggleCard(card, 'msg-persist'), true);
        assert.ok(!card.classes.has('is-collapsed'));

        const rerendered = makeCard();
        initCardCollapse(rerendered, 'msg-persist');
        assert.ok(!rerendered.classes.has('is-collapsed'));
        assert.equal(rerendered.firstElementChild.attrs['aria-expanded'], 'true');
    });

    test('toggling again collapses and forgets the message', () => {
        const card = makeCard();
        initCardCollapse(card, 'msg-twice');
        toggleCard(card, 'msg-twice');
        assert.equal(toggleCard(card, 'msg-twice'), false);
        const rerendered = makeCard();
        initCardCollapse(rerendered, 'msg-twice');
        assert.ok(rerendered.classes.has('is-collapsed'));
    });
});
