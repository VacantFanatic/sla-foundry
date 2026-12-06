/**
 * World settings: the definitions table, the language file and .docs/WORLD_SETTINGS.md must agree.
 * Setting text is localized (Foundry localizes name/hint/choice keys), named consistently, grouped by topic, and every
 * setting a GM can change is documented under the heading GMs see in the settings window.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    CONFIGURABLE_SETTINGS,
    SETTING_GROUPS,
    WORLD_SETTINGS,
    buildSettingRegistration,
    settingChoiceKey,
    settingHintKey,
    settingNameKey
} from '../../module/settings-definitions.mjs';

const root = new URL('../../', import.meta.url).pathname;
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));
const doc = readFileSync(join(root, '.docs/WORLD_SETTINGS.md'), 'utf8');

test('setting keys are unique', () => {
    const keys = WORLD_SETTINGS.map((s) => s.key);
    assert.equal(new Set(keys).size, keys.length);
});

test('the keys worlds already store values under are unchanged', () => {
    // Renaming a key silently resets that setting in every existing world.
    const expected = [
        'enableCombatMovementLock',
        'enableAutomaticWoundPenalties',
        'enableNPCWoundTracking',
        'secondsPerRound',
        'enableTargetRequiredFeatures',
        'enableLongRangeFeature',
        'enableAutomaticAmmoConsumption',
        'enableLowAmmoValidation',
        'enableExplosiveThrowAutomation',
        'blastRegionVisibility',
        'packagesCompendiumId',
        'enableMigrationWorldBackup',
        'sclManual',
        'moneyDebtAutoPay',
        'moneyDebtPercentPerRank',
        'systemMigrationVersion',
        'schemaVersion',
        'ammoReloadNoticeShown',
        'askRollVisibility',
        'hideDiceForHiddenRolls',
        'enableCombatHud',
        'combatHudAutoOpen',
        'blindRollToggle'
    ];
    for (const key of expected)
        assert.ok(
            WORLD_SETTINGS.some((s) => s.key === key),
            `missing ${key}`
        );
});

test('every visible setting has a localized name and hint, and every choice a label', () => {
    for (const s of CONFIGURABLE_SETTINGS) {
        assert.ok(en[settingNameKey(s)], `${s.key}: missing name`);
        assert.ok(en[settingHintKey(s)], `${s.key}: missing hint`);
        for (const choice of s.choices ?? []) assert.ok(en[settingChoiceKey(s.key, choice)], `${s.key}.${choice}`);
    }
});

test('names say what the setting does, not that it is enabled', () => {
    for (const s of CONFIGURABLE_SETTINGS) {
        const name = en[settingNameKey(s)];
        assert.doesNotMatch(
            name,
            /^enable\b/i,
            `${s.key}: "${name}" starts with Enable (a checkbox already says on/off)`
        );
        assert.ok(name.length <= 60, `${s.key}: name is ${name.length} characters`);
    }
    const names = CONFIGURABLE_SETTINGS.map((s) => en[settingNameKey(s)]);
    assert.equal(new Set(names).size, names.length, 'two settings share a name');
});

test('hints lead with the effect, not "When enabled/disabled", and stay readable', () => {
    for (const s of CONFIGURABLE_SETTINGS) {
        const hint = en[settingHintKey(s)];
        assert.doesNotMatch(hint, /^when (?:enabled|disabled)/i, `${s.key}: boilerplate hint`);
        assert.ok(hint.length <= 420, `${s.key}: hint is ${hint.length} characters`);
    }
});

test('defaults match the declared type', () => {
    for (const s of WORLD_SETTINGS) {
        if (s.type === 'boolean') assert.equal(typeof s.default, 'boolean', s.key);
        if (s.type === 'number') {
            assert.ok(Number.isInteger(s.default) && s.default >= (s.min ?? 0), s.key);
        }
        if (s.type === 'string') assert.equal(typeof s.default, 'string', s.key);
        if (s.type === 'choice') assert.ok(s.choices.includes(s.default), s.key);
    }
});

test('settings are grouped by topic: each group is contiguous and in the declared order', () => {
    const groups = CONFIGURABLE_SETTINGS.map((s) => s.group);
    const collapsed = groups.filter((g, i) => g !== groups[i - 1]);
    assert.deepEqual(collapsed, [...SETTING_GROUPS]);
});

test('hidden settings carry an internal name and are never shown', () => {
    for (const s of WORLD_SETTINGS.filter((x) => !x.config)) {
        assert.equal(s.group, 'internal', s.key);
        assert.ok(s.internalName, s.key);
    }
});

test('WORLD_SETTINGS.md documents every visible setting under its on-screen name, with its key and default', () => {
    for (const s of CONFIGURABLE_SETTINGS) {
        const name = en[settingNameKey(s)];
        assert.ok(doc.includes(`### ${name}\n`), `doc has no "### ${name}" heading`);
        assert.ok(doc.includes(`**Key:** \`${s.key}\``), `doc does not mention key ${s.key}`);
    }
});

test('WORLD_SETTINGS.md does not document settings that no longer exist', () => {
    const keys = new Set(WORLD_SETTINGS.map((s) => s.key));
    for (const [, key] of doc.matchAll(/\*\*Key:\*\* `([^`]+)`/g))
        assert.ok(keys.has(key), `doc lists unknown key ${key}`);
});

class FakeNumberField {
    constructor(options) {
        this.options = options;
    }
}
const fields = { NumberField: FakeNumberField };
const def = (key) => WORLD_SETTINGS.find((s) => s.key === key);

test('registration data: a visible toggle is a world Boolean with localized name and hint keys', () => {
    const data = buildSettingRegistration(def('enableLongRangeFeature'), fields);
    assert.equal(data.scope, 'world');
    assert.equal(data.config, true);
    assert.equal(data.type, Boolean);
    assert.equal(data.default, true);
    assert.equal(data.name, 'SLA.Settings.enableLongRangeFeature.name');
    assert.equal(data.hint, 'SLA.Settings.enableLongRangeFeature.hint');
});

test('registration data: a GM-typed number is a whole number field with its minimum', () => {
    const data = buildSettingRegistration(def('secondsPerRound'), fields);
    assert.ok(data.type instanceof FakeNumberField);
    assert.deepEqual(data.type.options, { required: true, nullable: false, integer: true, min: 0, initial: 5 });
    assert.equal(data.default, 5);
});

test('registration data: a choice maps each value to its localized label key', () => {
    const data = buildSettingRegistration(def('blastRegionVisibility'), fields);
    assert.equal(data.type, String);
    assert.deepEqual(data.choices, {
        observer: 'SLA.Settings.blastRegionVisibility.choice.observer',
        always: 'SLA.Settings.blastRegionVisibility.choice.always'
    });
});

test('registration data: internal settings are hidden, plain, and keep their internal name', () => {
    const counter = buildSettingRegistration(def('schemaVersion'), fields);
    assert.equal(counter.config, false);
    assert.equal(counter.type, Number);
    assert.equal(counter.name, 'Data Model Schema Version');
    assert.equal(counter.hint, undefined);
});

test('registration data: a change handler is attached only to the setting it belongs to', () => {
    const handler = () => {};
    const handlers = { secondsPerRound: handler };
    assert.equal(buildSettingRegistration(def('secondsPerRound'), fields, handlers).onChange, handler);
    assert.equal(buildSettingRegistration(def('enableLongRangeFeature'), fields, handlers).onChange, undefined);
});

test('every definition builds registration data without throwing', () => {
    for (const s of WORLD_SETTINGS) assert.doesNotThrow(() => buildSettingRegistration(s, fields), s.key);
});
