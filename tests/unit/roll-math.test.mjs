/**
 * Unit tests for actor sheet roll math helpers (no Foundry runtime).
 */
import './support/i18n.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyExplosiveRollAdjustments,
    applySuccessThroughExperience,
    applyWeaponAimAndConditionMods,
    buildEbbDamageFormula,
    buildExplosiveMods,
    buildSkillDiceResults,
    buildSkillRollFormula,
    buildRollModifierNote,
    buildSkillRollModifierBreakdown,
    buildWeaponRollMods,
    calculateEbbModifier,
    computeExplosiveMaxRange,
    computeMeleeStrDamageModifier,
    computeSkillRollModifier,
    computeSuccessDieOutcome,
    isStatCheckSuccess,
    computeWeaponSkillDiceCount,
    buildWeaponDamageFormula,
    parseSituationalModifier,
    readExplosiveRollForm,
    readWeaponRollFormState,
    resolveEbbDisciplineName,
    resolveEbbOutcomeText,
    resolveExplosiveBlastData,
    resolveWeaponMosOutcome
} from '../../module/sheets/actor/roll-math.mjs';

function mockWeaponRoll(successDieRaw, skillDieRaws = []) {
    return {
        terms: [{ results: [{ result: successDieRaw }] }, {}, { results: skillDieRaws.map((r) => ({ result: r })) }]
    };
}

describe('buildSkillRollFormula', () => {
    test('rank 0 rolls one skill die', () => {
        assert.equal(buildSkillRollFormula(0), '1d10 + 1d10');
    });

    test('rank 2 rolls three skill dice', () => {
        assert.equal(buildSkillRollFormula(2), '1d10 + 3d10');
    });
});

describe('isStatCheckSuccess', () => {
    test('requires total above TN for stat checks', () => {
        assert.equal(isStatCheckSuccess(10), false);
        assert.equal(isStatCheckSuccess(11), true);
    });
});

describe('computeSkillRollModifier', () => {
    test('sums stat, rank, and global modifiers', () => {
        const mod = computeSkillRollModifier({
            statValue: 3,
            rank: 2,
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: true
        });
        assert.equal(mod, 5);
    });

    test('applies prone and stunned penalties', () => {
        const mod = computeSkillRollModifier({
            statValue: 3,
            rank: 1,
            prone: true,
            stunned: true,
            woundPenalty: 0,
            applyWoundPenalties: true
        });
        assert.equal(mod, 2);
    });

    test('subtracts wound penalty when enabled', () => {
        const mod = computeSkillRollModifier({
            statValue: 4,
            rank: 1,
            prone: false,
            stunned: false,
            woundPenalty: 2,
            applyWoundPenalties: true
        });
        assert.equal(mod, 3);
    });

    test('applies a standing roll modifier (e.g. an Active Effect on system.rollModifier.bonus)', () => {
        const mod = computeSkillRollModifier({
            statValue: 3,
            rank: 2,
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: true,
            rollModifier: -2
        });
        assert.equal(mod, 3);
    });

    test('defaults the roll modifier to 0 when omitted', () => {
        const mod = computeSkillRollModifier({
            statValue: 3,
            rank: 2,
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: true
        });
        assert.equal(mod, 5);
    });
});

describe('buildSkillRollModifierBreakdown', () => {
    function sumOf(entries) {
        return entries.reduce((total, entry) => total + entry.value, 0);
    }

    test('always sums to the same total computeSkillRollModifier returns for the same inputs', () => {
        const cases = [
            {
                statLabel: 'STR',
                statValue: 3,
                rank: 2,
                prone: false,
                stunned: false,
                woundPenalty: 0,
                applyWoundPenalties: true
            },
            {
                statLabel: 'DEX',
                statValue: 5,
                rank: 0,
                prone: true,
                stunned: true,
                woundPenalty: 1,
                applyWoundPenalties: true
            },
            {
                statLabel: 'STR',
                statValue: 5,
                rank: 0,
                prone: false,
                stunned: true,
                woundPenalty: 1,
                applyWoundPenalties: true
            },
            {
                statLabel: 'STR',
                statValue: 5,
                rank: 0,
                prone: false,
                stunned: true,
                woundPenalty: 2,
                applyWoundPenalties: true
            },
            {
                statLabel: 'CONC',
                statValue: 4,
                rank: 1,
                prone: false,
                stunned: false,
                woundPenalty: 2,
                applyWoundPenalties: false
            },
            {
                statLabel: 'CHA',
                statValue: 3,
                rank: 2,
                prone: false,
                stunned: false,
                woundPenalty: 0,
                applyWoundPenalties: true,
                rollModifier: -2
            }
        ];
        for (const params of cases) {
            const breakdown = buildSkillRollModifierBreakdown(params);
            assert.equal(sumOf(breakdown), computeSkillRollModifier(params));
        }
    });

    test('lists only the stat when nothing else contributes', () => {
        const breakdown = buildSkillRollModifierBreakdown({
            statLabel: 'STR',
            statValue: 3,
            rank: 0,
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: true
        });
        assert.deepEqual(breakdown, [{ label: 'STR', value: 3 }]);
    });

    test('omits the wound entry when automatic wound penalties are disabled', () => {
        const breakdown = buildSkillRollModifierBreakdown({
            statLabel: 'STR',
            statValue: 4,
            rank: 0,
            prone: false,
            stunned: false,
            woundPenalty: 2,
            applyWoundPenalties: false
        });
        assert.deepEqual(breakdown, [{ label: 'STR', value: 4 }]);
    });

    test('matches issue #390: STR 5, 1 wound, Stunned -> Base 3', () => {
        const breakdown = buildSkillRollModifierBreakdown({
            statLabel: 'STR',
            statValue: 5,
            rank: 0,
            prone: false,
            stunned: true,
            woundPenalty: 1,
            applyWoundPenalties: true
        });
        assert.deepEqual(breakdown, [
            { label: 'STR', value: 5 },
            { label: 'Stunned', value: -1 },
            { label: 'Wound Penalty', value: -1 }
        ]);
        assert.equal(sumOf(breakdown), 3);
    });

    test('includes rank and a nonzero roll modifier', () => {
        const breakdown = buildSkillRollModifierBreakdown({
            statLabel: 'DEX',
            statValue: 2,
            rank: 2,
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: true,
            rollModifier: 1
        });
        assert.deepEqual(breakdown, [
            { label: 'DEX', value: 2 },
            { label: 'Rank', value: 2 },
            { label: 'Roll Modifier', value: 1 }
        ]);
    });
});

describe('buildWeaponDamageFormula', () => {
    test('appends positive modifier to base damage', () => {
        assert.equal(buildWeaponDamageFormula('2d10', 3), '2d10 + 3');
    });

    test('returns modifier alone when base is zero', () => {
        assert.equal(buildWeaponDamageFormula('0', 2), '2');
    });
});

describe('computeMeleeStrDamageModifier', () => {
    test('scales STR bonus for melee damage', () => {
        assert.equal(computeMeleeStrDamageModifier(5), 1);
        assert.equal(computeMeleeStrDamageModifier(6), 2);
        assert.equal(computeMeleeStrDamageModifier(7), 4);
        assert.equal(computeMeleeStrDamageModifier(3), 0);
    });
});

describe('computeSuccessDieOutcome', () => {
    test('success when modified total meets TN', () => {
        const r = computeSuccessDieOutcome({ sdRaw: 6, baseModifier: 4, successDieModifier: 0, targetNumber: 10 });
        assert.equal(r.isBaseSuccess, true);
        assert.equal(r.sdTotal, 10);
    });
});

describe('applySuccessThroughExperience', () => {
    test('converts failed SD with 4+ skill hits to success', () => {
        const r = applySuccessThroughExperience({ isBaseSuccess: false, skillSuccessCount: 4 });
        assert.equal(r.isSuccess, true);
        assert.equal(r.successThroughExperience, true);
        assert.ok(r.note);
    });
});

describe('buildSkillDiceResults', () => {
    test('counts skill dice at or above TN', () => {
        const roll = mockWeaponRoll(3, [8, 4, 10]);
        const { skillSuccessCount, skillDiceData } = buildSkillDiceResults({
            roll,
            baseModifier: 0,
            targetNumber: 8
        });
        assert.equal(skillSuccessCount, 2);
        assert.equal(skillDiceData.length, 3);
    });
});

describe('computeWeaponSkillDiceCount', () => {
    test('subtracts reserved and aim-auto dice from pool', () => {
        assert.equal(computeWeaponSkillDiceCount(3, { reservedDice: 1, aimAuto: 1 }), 2);
    });
});

describe('resolveExplosiveBlastData', () => {
    test('defaults outer blast to 5 when unset', () => {
        const d = resolveExplosiveBlastData({ blastRadiusInner: 2, blastRadiusOuter: 0 });
        assert.equal(d.innerDist, 2);
        assert.equal(d.outerDist, 5);
    });
});

describe('computeExplosiveMaxRange', () => {
    test('scales throw range with STR up to 5', () => {
        assert.equal(computeExplosiveMaxRange(0), 15);
        assert.equal(computeExplosiveMaxRange(3), 30);
        assert.equal(computeExplosiveMaxRange(5), 40);
        assert.equal(computeExplosiveMaxRange(9), 40);
    });
});

describe('buildExplosiveMods', () => {
    test('maps form modifier to allDice', () => {
        const mods = buildExplosiveMods({ mod: 2 });
        assert.equal(mods.allDice, 2);
        assert.equal(mods.successDie, 0);
    });
});

describe('applyExplosiveRollAdjustments', () => {
    test('applies prone, wounds, cover, and aiming', () => {
        const mods = buildExplosiveMods({ mod: 1 });
        applyExplosiveRollAdjustments({
            prone: true,
            stunned: false,
            woundPenalty: 2,
            applyWoundPenalties: true,
            rollData: { cover: 1, aiming: 'sd' },
            mods
        });
        assert.equal(mods.allDice, -2);
        assert.equal(mods.successDie, 2);
    });

    test('skill aiming grants auto skill success', () => {
        const mods = buildExplosiveMods({ mod: 0 });
        applyExplosiveRollAdjustments({
            prone: false,
            stunned: false,
            woundPenalty: 0,
            applyWoundPenalties: false,
            rollData: { cover: 0, aiming: 'skill' },
            mods
        });
        assert.equal(mods.autoSkillSuccesses, 1);
    });
});

describe('resolveEbbDisciplineName', () => {
    test('resolves discipline key to display label', () => {
        const name = resolveEbbDisciplineName('blast', { blast: 'Blast Discipline', heal: 'Heal' });
        assert.equal(name, 'Blast Discipline');
    });

    test('returns input when no mapping matches', () => {
        assert.equal(resolveEbbDisciplineName('Unknown', {}), 'Unknown');
    });
});

describe('calculateEbbModifier', () => {
    test('uses CONC and rank with global penalties', () => {
        const mod = calculateEbbModifier({
            statValue: 4,
            rank: 2,
            prone: true,
            stunned: false,
            woundPenalty: 1,
            applyWoundPenalties: true
        });
        assert.equal(mod, 4);
    });

    test('applies a standing roll modifier on top of stat/rank/condition math', () => {
        const mod = calculateEbbModifier({
            statValue: 4,
            rank: 2,
            prone: true,
            stunned: false,
            woundPenalty: 1,
            applyWoundPenalties: true,
            rollModifier: -2
        });
        assert.equal(mod, 2);
    });
});

describe('resolveEbbOutcomeText', () => {
    test('MOS 4 damage attack is critical with flux regain text and no extra damage', () => {
        const r = resolveEbbOutcomeText(true, 4, 'damage');
        assert.equal(r.isSuccessful, true);
        assert.match(r.mosEffectText, /CRITICAL/);
        assert.match(r.mosEffectText, /FLUX/);
        assert.doesNotMatch(r.mosEffectText, /Dmg/);
    });

    test('all dice failed is severe failure', () => {
        const r = resolveEbbOutcomeText(false, 0, 'effect');
        assert.equal(r.isSuccessful, false);
        assert.match(r.failureConsequence, /SEVERE FAILURE/);
    });

    test('MOS 3 effect formula describes the +3 reuse modifier, not FLUX', () => {
        const r = resolveEbbOutcomeText(true, 3, 'effect');
        assert.equal(r.isSuccessful, true);
        assert.doesNotMatch(r.mosEffectText, /FLUX/);
        assert.match(r.mosEffectText, /\+3/);
        assert.match(r.mosEffectText, /5 minutes/);
    });

    test('MOS 3 damage formula surfaces only the reuse text, no damage bonus', () => {
        const r = resolveEbbOutcomeText(true, 3, 'damage');
        assert.equal(r.isSuccessful, true);
        assert.doesNotMatch(r.mosEffectText, /Damage/);
        assert.doesNotMatch(r.mosEffectText, /FLUX/);
        assert.match(r.mosEffectText, /\+3/);
    });

    test('custom resourceLabel replaces FLUX in the MOS 4 critical text', () => {
        const r = resolveEbbOutcomeText(true, 4, 'damage', 'Flow');
        assert.equal(r.isSuccessful, true);
        assert.match(r.mosEffectText, /Regain 1 Flow/);
        assert.doesNotMatch(r.mosEffectText, /FLUX/);
    });

    test('custom resourceLabel replaces FLUX in the severe-failure text', () => {
        const r = resolveEbbOutcomeText(false, 0, 'effect', 'Flow');
        assert.equal(r.isSuccessful, false);
        assert.match(r.failureConsequence, /extra Flow/);
        assert.doesNotMatch(r.failureConsequence, /FLUX/);
    });

    test('omitting resourceLabel keeps the default FLUX wording', () => {
        const critical = resolveEbbOutcomeText(true, 4, 'damage');
        const failure = resolveEbbOutcomeText(false, 0, 'effect');
        assert.match(critical.mosEffectText, /Regain 1 FLUX/);
        assert.match(failure.failureConsequence, /extra FLUX/);
    });
});

describe('buildEbbDamageFormula', () => {
    test('adds MOS bonus for successful damage formula', () => {
        const item = {
            system: {
                damage: '2d10',
                ebbEffect: 'damage',
                removeWounds: 0
            }
        };
        const r = buildEbbDamageFormula(item, true, 2);
        assert.equal(r.finalDmgFormula, '2d10 + 1');
        assert.equal(r.showHpRollButton, true);
        assert.equal(r.ebbEffect, 'damage');
    });

    test('effect-only heal wounds shows remove wounds without HP roll', () => {
        const item = {
            system: {
                damage: '0',
                ebbEffect: 'effect',
                removeWounds: 2
            }
        };
        const r = buildEbbDamageFormula(item, true, 1);
        assert.equal(r.showRemoveWoundsOnly, true);
        assert.equal(r.showHpRollButton, false);
    });

    describe('Heal discipline configurations (rulebook)', () => {
        const heal = (system) => ({ system: { ebbEffect: 'heal', ...system } });

        test('Rank 1 Heal Wound (#421): heal, no HP formula, 1 wound shows Remove Wounds only', () => {
            const r = buildEbbDamageFormula(
                heal({ damage: '', removeWounds: 1, ebbTarget: 'self', ebbHealWoundMode: 'or' }),
                true,
                1
            );
            assert.equal(r.showRemoveWoundsOnly, true);
            assert.equal(r.showHpRollButton, false);
            assert.equal(r.removeWoundsBundledWithHpRoll, 0);
        });

        test('Heal Wound with damage "0" behaves like an empty HP formula', () => {
            const r = buildEbbDamageFormula(heal({ damage: '0', removeWounds: 1 }), true, 1);
            assert.equal(r.showRemoveWoundsOnly, true);
            assert.equal(r.showHpRollButton, false);
        });

        test('Heal Wound shows no button on a failed roll', () => {
            const r = buildEbbDamageFormula(heal({ damage: '', removeWounds: 1 }), false, 0);
            assert.equal(r.showRemoveWoundsOnly, false);
            assert.equal(r.showHpRollButton, false);
        });

        test('heal with no HP formula and no wounds to remove shows no buttons', () => {
            const r = buildEbbDamageFormula(heal({ damage: '', removeWounds: 0 }), true, 1);
            assert.equal(r.showRemoveWoundsOnly, false);
            assert.equal(r.showHpRollButton, false);
        });

        test('Rank 1 Heal Injury: HP formula only shows the heal roll', () => {
            const r = buildEbbDamageFormula(heal({ damage: '3', removeWounds: 0 }), true, 1);
            assert.equal(r.showHpRollButton, true);
            assert.equal(r.showRemoveWoundsOnly, false);
            assert.equal(r.removeWoundsBundledWithHpRoll, 0);
            assert.equal(r.finalDmgFormula, '3');
        });

        test('Rank 2 Healing Touch ("or"): both a heal roll and a separate Remove Wounds button', () => {
            const r = buildEbbDamageFormula(
                heal({ damage: '3', removeWounds: 1, ebbHealWoundMode: 'or', ebbTarget: 'ally' }),
                true,
                1
            );
            assert.equal(r.showHpRollButton, true);
            assert.equal(r.showRemoveWoundsOnly, true);
            assert.equal(r.removeWoundsBundledWithHpRoll, 0);
        });

        test('Rank 3 Advanced Heal ("and"): one heal roll that bundles the wound removal', () => {
            const r = buildEbbDamageFormula(
                heal({ damage: '6', removeWounds: 1, ebbHealWoundMode: 'and', ebbTarget: 'ally' }),
                true,
                1
            );
            assert.equal(r.showHpRollButton, true);
            assert.equal(r.showRemoveWoundsOnly, false);
            assert.equal(r.removeWoundsBundledWithHpRoll, 1);
        });

        test('heal formulas never add the MOS damage bonus', () => {
            const r = buildEbbDamageFormula(heal({ damage: '6', removeWounds: 1 }), true, 3);
            assert.equal(r.finalDmgFormula, '6');
        });

        test('Rank 2 Poison Leech (effect, no numbers) shows no HP or wound buttons', () => {
            const r = buildEbbDamageFormula({ system: { ebbEffect: 'effect', damage: '', removeWounds: 0 } }, true, 1);
            assert.equal(r.showHpRollButton, false);
            assert.equal(r.showRemoveWoundsOnly, false);
        });
    });
});

describe('resolveWeaponMosOutcome', () => {
    test('MOS 2 offers arm wound choice', () => {
        const mos = resolveWeaponMosOutcome({
            isSuccess: true,
            successThroughExperience: false,
            skillSuccessCount: 2
        });
        assert.equal(mos.mosChoiceData.hasChoice, true);
        assert.equal(mos.mosChoiceData.choiceType, 'arm');
    });

    test('MOS 4+ is head shot with +6 damage', () => {
        const mos = resolveWeaponMosOutcome({
            isSuccess: true,
            successThroughExperience: false,
            skillSuccessCount: 4
        });
        assert.equal(mos.mosDamageBonus, 6);
        assert.equal(mos.shouldApplyHeadWound, true);
    });
});

describe('readWeaponRollFormState', () => {
    test('reads numeric fields and coerces missing inputs to 0', () => {
        const form = {
            modifier: { value: '2' },
            aim_sd: { value: '1' },
            aim_auto: { value: '' },
            combatDef: { value: '3' },
            acroDef: { value: undefined },
            prone: { checked: true }
        };
        const state = readWeaponRollFormState(form);
        assert.deepEqual(state, {
            modifier: 2,
            aimSd: 1,
            aimAuto: 0,
            combatDef: 3,
            acroDef: 0,
            targetProne: true
        });
    });

    test('defaults to 0/false when the form is empty', () => {
        const state = readWeaponRollFormState({});
        assert.deepEqual(state, {
            modifier: 0,
            aimSd: 0,
            aimAuto: 0,
            combatDef: 0,
            acroDef: 0,
            targetProne: false
        });
    });
});

describe('buildWeaponRollMods', () => {
    test('carries form-derived values through, zeroing the roll-computed fields', () => {
        const mods = buildWeaponRollMods({
            modifier: 2,
            aimSd: 1,
            aimAuto: 3,
            combatDef: 1,
            acroDef: 2,
            targetProne: true
        });
        assert.deepEqual(mods, {
            successDie: 0,
            allDice: 2,
            rank: 0,
            damage: 0,
            autoSkillSuccesses: 0,
            reservedDice: 0,
            aimSd: 1,
            aimAuto: 3,
            combatDef: 1,
            acroDef: 2,
            targetProne: true
        });
    });
});

describe('readExplosiveRollForm', () => {
    test('reads numeric/string/checkbox fields and coerces missing inputs', () => {
        const form = {
            modifier: { value: '1' },
            cover: { value: '2' },
            aiming: { value: 'careful' },
            blind: { checked: true }
        };
        assert.deepEqual(readExplosiveRollForm(form), { mod: 1, cover: 2, aiming: 'careful', blind: true });
    });

    test('defaults aiming to "none" and blind to false when absent', () => {
        assert.deepEqual(readExplosiveRollForm({}), { mod: 0, cover: 0, aiming: 'none', blind: false });
    });
});

describe('applyWeaponAimAndConditionMods', () => {
    function baseMods(overrides = {}) {
        return { allDice: 0, successDie: 0, autoSkillSuccesses: 0, aimSd: 0, aimAuto: 0, ...overrides };
    }

    test('rejects an aim total exceeding rank and leaves mods untouched', () => {
        const mods = baseMods({ aimSd: 2, aimAuto: 2, allDice: 5 });
        const result = applyWeaponAimAndConditionMods({ mods, rank: 3, prone: false, stunned: false });
        assert.equal(result, null);
        assert.deepEqual(mods, baseMods({ aimSd: 2, aimAuto: 2, allDice: 5 }));
    });

    test('applies prone/stunned penalties and aim bonuses when within rank', () => {
        const mods = baseMods({ aimSd: 1, aimAuto: 1 });
        const result = applyWeaponAimAndConditionMods({ mods, rank: 3, prone: true, stunned: true });
        assert.deepEqual(result, { totalAim: 2 });
        assert.equal(mods.allDice, -2);
        assert.equal(mods.successDie, 1);
        assert.equal(mods.autoSkillSuccesses, 1);
    });

    test('a zero aim total applies no aim bonus even when prone/stunned adjust allDice', () => {
        const mods = baseMods();
        const result = applyWeaponAimAndConditionMods({ mods, rank: 0, prone: true, stunned: false });
        assert.deepEqual(result, { totalAim: 0 });
        assert.equal(mods.allDice, -1);
        assert.equal(mods.successDie, 0);
        assert.equal(mods.autoSkillSuccesses, 0);
    });
});

describe('situational modifier (skill and stat roll prompt)', () => {
    const base = {
        statValue: 3,
        rank: 2,
        prone: false,
        stunned: false,
        woundPenalty: 1,
        applyWoundPenalties: true,
        rollModifier: -1
    };

    test('computeSkillRollModifier adds a situational modifier on top of everything else', () => {
        assert.equal(computeSkillRollModifier(base), 3);
        assert.equal(computeSkillRollModifier({ ...base, situationalModifier: 2 }), 5);
        assert.equal(computeSkillRollModifier({ ...base, situationalModifier: -4 }), -1);
    });

    test('the breakdown names the situational modifier and still sums to the computed total', () => {
        const entries = buildSkillRollModifierBreakdown({ statLabel: 'DEX', ...base, situationalModifier: 2 });
        assert.deepEqual(entries.at(-1), { label: 'Situational Modifier', value: 2 });
        assert.equal(
            entries.reduce((total, entry) => total + entry.value, 0),
            computeSkillRollModifier({ ...base, situationalModifier: 2 })
        );
    });

    test('the breakdown omits a zero situational modifier', () => {
        const entries = buildSkillRollModifierBreakdown({ statLabel: 'DEX', ...base, situationalModifier: 0 });
        assert.equal(
            entries.some((entry) => entry.label === 'Situational Modifier'),
            false
        );
    });

    test('parseSituationalModifier coerces form input to a whole number', () => {
        assert.equal(parseSituationalModifier('3'), 3);
        assert.equal(parseSituationalModifier('-2'), -2);
        assert.equal(parseSituationalModifier(' 4 '), 4);
        assert.equal(parseSituationalModifier(2.7), 2);
        assert.equal(parseSituationalModifier(-2.7), -2);
        assert.equal(parseSituationalModifier(''), 0);
        assert.equal(parseSituationalModifier('abc'), 0);
        assert.equal(parseSituationalModifier(undefined), 0);
        assert.equal(parseSituationalModifier(null), 0);
    });

    test('buildRollModifierNote matches the Ebb card wording and skips zero values', () => {
        assert.equal(buildRollModifierNote({ rollModifier: 0, situationalModifier: 0 }), '');
        assert.equal(buildRollModifierNote({ rollModifier: -2, situationalModifier: 0 }), 'Roll Modifier (-2)');
        assert.equal(buildRollModifierNote({ rollModifier: 0, situationalModifier: 3 }), 'Situational Modifier (+3)');
        assert.equal(
            buildRollModifierNote({ rollModifier: 1, situationalModifier: -2 }),
            'Roll Modifier (+1) Situational Modifier (-2)'
        );
        assert.equal(buildRollModifierNote({}), '');
    });
});
