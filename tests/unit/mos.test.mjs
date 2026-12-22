/**
 * The weapon MOS path and the Luck recalculation path read one table (helpers/mos.mjs). These tests pin that the
 * two callers agree on damage and effect text for every hit count, and that only the weapon path flags a head wound.
 */
import './support/i18n.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMosOutcome } from '../../module/helpers/mos.mjs';
import { getMOS } from '../../module/helpers/dice.mjs';
import { resolveWeaponMosOutcome } from '../../module/sheets/actor/roll-math.mjs';

const HIT_COUNTS = [0, 1, 2, 3, 4, 5];

describe('shared MOS table', () => {
    for (const skillHits of HIT_COUNTS) {
        test(`weapon path and Luck path agree at ${skillHits} hits`, () => {
            const base = { isSuccess: true, successThroughExperience: false };
            const weapon = resolveWeaponMosOutcome({ ...base, skillSuccessCount: skillHits });
            const luck = getMOS({ ...base, skillHits });
            assert.equal(luck.damageBonus, weapon.mosDamageBonus);
            assert.equal(luck.effect, weapon.mosEffectText);
            assert.equal(luck.hasChoice, weapon.mosChoiceData.hasChoice);
            assert.equal(luck.choiceType, weapon.mosChoiceData.choiceType);
            assert.equal(luck.choiceDmg, weapon.mosChoiceData.choiceDmg);
        });
    }

    test('a headshot (4+ hits) flags the head wound on the weapon path only through the shared table', () => {
        const outcome = resolveMosOutcome({ isSuccess: true, successThroughExperience: false, skillHits: 4 });
        assert.equal(outcome.shouldApplyHeadWound, true);
        assert.equal(outcome.mosDamageBonus, 6);
        assert.equal(
            resolveWeaponMosOutcome({ isSuccess: true, successThroughExperience: false, skillSuccessCount: 4 })
                .shouldApplyHeadWound,
            true
        );
        assert.equal(
            Object.hasOwn(
                getMOS({ isSuccess: true, successThroughExperience: false, skillHits: 4 }),
                'shouldApplyHeadWound'
            ),
            false
        );
    });

    test('a failed roll gets no bonus and no choice on either path', () => {
        const weapon = resolveWeaponMosOutcome({
            isSuccess: false,
            successThroughExperience: false,
            skillSuccessCount: 4
        });
        const luck = getMOS({ isSuccess: false, successThroughExperience: false, skillHits: 4 });
        assert.equal(weapon.mosDamageBonus, 0);
        assert.equal(luck.damageBonus, 0);
        assert.equal(weapon.shouldApplyHeadWound, false);
    });
});
