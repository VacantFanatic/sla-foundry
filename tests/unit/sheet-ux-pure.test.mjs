import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    activeConditions,
    clampHpValue,
    countWounds,
    hpBarState,
    isEncumbranceOverloaded,
    isEncumbranceWarning,
    normalizeOperativeTabId,
    operativeTabOrder,
    shouldRedirectEbbTab,
    statPlayColorClass
} from '../../module/sheets/actor/sheet-ux-pure.mjs';

describe('sheet-ux-pure', () => {
    it('countWounds sums checked wound locations', () => {
        assert.equal(countWounds({ head: true, torso: false, lArm: true }), 2);
        assert.equal(countWounds(undefined), 0);
    });

    it('statPlayColorClass reflects total vs base', () => {
        assert.equal(statPlayColorClass(5, 3), 'sla-stat-buffed');
        assert.equal(statPlayColorClass(2, 4), 'sla-stat-debuffed');
        assert.equal(statPlayColorClass(4, 4), 'sla-stat-neutral');
    });

    it('clampHpValue floors at zero and ceilings at max', () => {
        assert.equal(clampHpValue(5, 10), 5);
        assert.equal(clampHpValue(15, 10), 10);
        assert.equal(clampHpValue(-3, 10), 0);
        assert.equal(clampHpValue(8, 0), 0);
        assert.equal(clampHpValue('12', '9'), 9);
    });

    it('hpBarState returns percent and tone thresholds', () => {
        assert.deepEqual(hpBarState(7, 10), { percent: 70, tone: 'warning' });
        assert.deepEqual(hpBarState(4, 10), { percent: 40, tone: 'critical' });
        assert.deepEqual(hpBarState(9, 10), { percent: 90, tone: 'healthy' });
        assert.deepEqual(hpBarState(0, 0), { percent: 0, tone: 'empty' });
    });

    it('encumbrance helpers detect warning and overload', () => {
        assert.equal(isEncumbranceWarning(9, 10), true);
        assert.equal(isEncumbranceOverloaded(10, 10), true);
        assert.equal(isEncumbranceWarning(5, 10), false);
    });

    it('normalizeOperativeTabId maps legacy biography tab', () => {
        assert.equal(normalizeOperativeTabId('biography'), 'traits');
        assert.equal(normalizeOperativeTabId('combat'), 'combat');
    });

    it('operativeTabOrder appends ebb only for Ebonites', () => {
        assert.deepEqual(operativeTabOrder(false), ['main', 'combat', 'inventory', 'effects', 'traits', 'notes']);
        assert.deepEqual(operativeTabOrder(true), ['main', 'combat', 'inventory', 'effects', 'traits', 'notes', 'ebb']);
    });

    it('shouldRedirectEbbTab only ever gates the "ebb" tab', () => {
        assert.equal(shouldRedirectEbbTab('character', 'combat', { isEbonite: false }), false);
        assert.equal(shouldRedirectEbbTab('npc', 'combat', { ebbEnabled: false }), false);
    });

    it('shouldRedirectEbbTab redirects a non-Ebonite character off the ebb tab', () => {
        assert.equal(shouldRedirectEbbTab('character', 'ebb', { isEbonite: false }), true);
        assert.equal(shouldRedirectEbbTab('character', 'ebb', { isEbonite: true }), false);
    });

    it('shouldRedirectEbbTab redirects an NPC without Ebb enabled off the ebb tab', () => {
        assert.equal(shouldRedirectEbbTab('npc', 'ebb', { ebbEnabled: false }), true);
        assert.equal(shouldRedirectEbbTab('npc', 'ebb', { ebbEnabled: true }), false);
    });

    it('shouldRedirectEbbTab redirects any other actor type off the ebb tab', () => {
        assert.equal(shouldRedirectEbbTab('vehicle', 'ebb', {}), true);
    });

    it('activeConditions lists only the conditions that are on, in a stable order, with Critical last', () => {
        assert.deepEqual(activeConditions(undefined), []);
        assert.deepEqual(activeConditions({}), []);
        assert.deepEqual(
            activeConditions({ stunned: true, bleeding: true, prone: false, critical: true }).map((c) => c.id),
            ['bleeding', 'stunned', 'critical']
        );
    });

    it('activeConditions gives each condition the label key and icon the Status panel uses', () => {
        const [prone] = activeConditions({ prone: true });
        assert.deepEqual(prone, { id: 'prone', labelKey: 'SLA.ActorSheet.ConditionProne', icon: 'fa-user-injured' });
        const [critical] = activeConditions({ critical: true });
        assert.equal(critical.labelKey, 'SLA.ActorSheet.ConditionCritical');
        assert.equal(critical.icon, 'fa-skull');
    });
});
