/**
 * World setting definitions for the SLA Industries system (pure data: no Foundry runtime needed).
 *
 * Settings are listed in the order Foundry shows them, which is grouped by topic. Every setting shown to GMs
 * (`config: true`) takes its label from the language file: `SLA.Settings.<key>.name`, `SLA.Settings.<key>.hint`, and
 * for choices `SLA.Settings.<key>.choice.<value>`. Foundry localizes those keys itself. Registration lives in
 * `sla-industries.mjs` (`registerWorldSettings`), and `tests/unit/settings-definitions.test.mjs` keeps this table,
 * the language file and `.docs/WORLD_SETTINGS.md` in step.
 *
 * Setting KEYS never change (worlds store values under them); only the display text may.
 */

import { DEFAULT_SECONDS_PER_ROUND } from './helpers/game-clock-pure.mjs';
import { DEFAULT_DEBT_PERCENT_PER_RANK } from './helpers/money-ledger-pure.mjs';
import { DEFAULT_UI_THEME, UI_THEMES } from './helpers/ui-theme.mjs';

export const SETTINGS_NAMESPACE = 'sla-industries';

/** Topic groups, in display order. Settings of one group are adjacent in {@link WORLD_SETTINGS}. */
export const SETTING_GROUPS = Object.freeze([
    'combat',
    'ranged',
    'explosives',
    'content',
    'money',
    'rollVisibility',
    'combatHud',
    'appearance'
]);

/**
 * @typedef {object} WorldSettingDefinition
 * @property {string} key
 * @property {'combat'|'ranged'|'explosives'|'content'|'money'|'rollVisibility'|'combatHud'|'appearance'|'internal'} group `internal` settings are not shown in the UI.
 * @property {'world'|'client'} [scope] Defaults to `world`; `client` settings are per user.
 * @property {string} [nameKey] Language key for the name (default `SLA.Settings.<key>.name`).
 * @property {string} [hintKey] Language key for the hint (default `SLA.Settings.<key>.hint`).
 * @property {boolean} config Whether Foundry lists it under Game Settings.
 * @property {'boolean'|'number'|'string'|'choice'} type
 * @property {boolean|number|string} default
 * @property {string[]} [choices] Allowed values for `type: 'choice'`.
 * @property {number} [min] Minimum for `type: 'number'` (whole numbers only).
 * @property {string} [internalName] Label for `config: false` settings (never shown to users).
 */

/** @type {readonly WorldSettingDefinition[]} */
export const WORLD_SETTINGS = Object.freeze([
    // ---- Combat ----------------------------------------------------------------------------------------------
    { key: 'enableCombatMovementLock', group: 'combat', config: true, type: 'boolean', default: true },
    { key: 'enableAutomaticWoundPenalties', group: 'combat', config: true, type: 'boolean', default: true },
    { key: 'enableNPCWoundTracking', group: 'combat', config: true, type: 'boolean', default: true },
    {
        key: 'secondsPerRound',
        group: 'combat',
        config: true,
        type: 'number',
        default: DEFAULT_SECONDS_PER_ROUND,
        min: 0
    },
    { key: 'enforceHandLimit', group: 'combat', config: true, type: 'boolean', default: true },
    { key: 'enableAutomaticDualWielding', group: 'combat', config: true, type: 'boolean', default: true },

    // ---- Ranged attacks and ammo -----------------------------------------------------------------------------
    { key: 'enableTargetRequiredFeatures', group: 'ranged', config: true, type: 'boolean', default: true },
    { key: 'enableLongRangeFeature', group: 'ranged', config: true, type: 'boolean', default: true },
    { key: 'enableAutomaticAmmoConsumption', group: 'ranged', config: true, type: 'boolean', default: true },
    { key: 'enableLowAmmoValidation', group: 'ranged', config: true, type: 'boolean', default: true },

    // ---- Explosives ------------------------------------------------------------------------------------------
    { key: 'enableExplosiveThrowAutomation', group: 'explosives', config: true, type: 'boolean', default: true },
    {
        key: 'blastRegionVisibility',
        group: 'explosives',
        config: true,
        type: 'choice',
        choices: ['observer', 'always'],
        default: 'observer'
    },

    // ---- Content and data ------------------------------------------------------------------------------------
    { key: 'packagesCompendiumId', group: 'content', config: true, type: 'string', default: '' },
    { key: 'enableMigrationWorldBackup', group: 'content', config: true, type: 'boolean', default: true },

    // ---- Money -----------------------------------------------------------------------------------------------
    // ---- Clearance -------------------------------------------------------------------------------------------
    { key: 'sclManual', group: 'money', config: true, type: 'boolean', default: false },

    { key: 'moneyDebtAutoPay', group: 'money', config: true, type: 'boolean', default: true },
    {
        key: 'moneyDebtPercentPerRank',
        group: 'money',
        config: true,
        type: 'number',
        default: DEFAULT_DEBT_PERCENT_PER_RANK,
        min: 0
    },

    // ---- Roll visibility (per user) --------------------------------------------------------------------------
    {
        key: 'askRollVisibility',
        group: 'rollVisibility',
        scope: 'client',
        config: true,
        type: 'boolean',
        default: true,
        nameKey: 'SLA.RollVisibility.AskSettingName',
        hintKey: 'SLA.RollVisibility.AskSettingHint'
    },
    {
        key: 'hideDiceForHiddenRolls',
        group: 'rollVisibility',
        scope: 'client',
        config: true,
        type: 'boolean',
        default: true,
        nameKey: 'SLA.RollVisibility.HideDiceSettingName',
        hintKey: 'SLA.RollVisibility.HideDiceSettingHint'
    },

    // ---- Combat HUD (per user) -------------------------------------------------------------------------------
    {
        key: 'enableCombatHud',
        group: 'combatHud',
        scope: 'client',
        config: true,
        type: 'boolean',
        default: false,
        nameKey: 'SLA.CombatHud.SettingEnable',
        hintKey: 'SLA.CombatHud.SettingEnableHint'
    },
    {
        key: 'combatHudAutoOpen',
        group: 'combatHud',
        scope: 'client',
        config: true,
        type: 'boolean',
        default: true,
        nameKey: 'SLA.CombatHud.SettingAutoOpen',
        hintKey: 'SLA.CombatHud.SettingAutoOpenHint'
    },

    // ---- Appearance (per user) -------------------------------------------------------------------------------
    {
        key: 'uiTheme',
        group: 'appearance',
        scope: 'client',
        config: true,
        type: 'choice',
        choices: [...UI_THEMES],
        default: DEFAULT_UI_THEME
    },

    // ---- Internal bookkeeping (never shown) ------------------------------------------------------------------
    {
        key: 'systemMigrationVersion',
        group: 'internal',
        config: false,
        type: 'string',
        default: '0.0.0',
        // Legacy: kept registered so existing worlds do not error on read; no longer used for comparison.
        internalName: 'System Migration Version (legacy)'
    },
    {
        key: 'schemaVersion',
        group: 'internal',
        config: false,
        type: 'number',
        default: 0,
        min: 0,
        internalName: 'Data Model Schema Version'
    },
    {
        key: 'blindRollToggle',
        group: 'internal',
        scope: 'client',
        config: false,
        type: 'boolean',
        default: false,
        internalName: 'Blind GM Roll (internal)'
    },
    {
        key: 'ammoReloadNoticeShown',
        group: 'internal',
        config: false,
        type: 'boolean',
        default: false,
        internalName: 'Ammo Reload Notice Shown (internal)'
    }
]);

/** The settings a GM can see and change. */
export const CONFIGURABLE_SETTINGS = Object.freeze(WORLD_SETTINGS.filter((setting) => setting.config));

/** @param {string} key */
const defaultNameKey = (key) => `SLA.Settings.${key}.name`;
/** @param {string} key */
const defaultHintKey = (key) => `SLA.Settings.${key}.hint`;
/** The language key for a setting's name, honouring an explicit `nameKey`. @param {WorldSettingDefinition} def */
export const settingNameKey = (def) =>
    typeof def === 'string' ? defaultNameKey(def) : (def.nameKey ?? defaultNameKey(def.key));
/** The language key for a setting's hint, honouring an explicit `hintKey`. @param {WorldSettingDefinition} def */
export const settingHintKey = (def) =>
    typeof def === 'string' ? defaultHintKey(def) : (def.hintKey ?? defaultHintKey(def.key));
/** @param {string} key @param {string} value */
export const settingChoiceKey = (key, value) => `SLA.Settings.${key}.choice.${value}`;

/**
 * Build the object passed to `game.settings.register` for one definition. Pure, so the registration data can be
 * tested without Foundry: the `NumberField` class is passed in.
 * @param {WorldSettingDefinition} def
 * @param {{ NumberField: new (options: object) => unknown }} fields Foundry's `foundry.data.fields`.
 * @param {Record<string, (value: unknown) => void>} [handlers] `onChange` handlers by setting key.
 */
export function buildSettingRegistration(def, fields, handlers = {}) {
    let type;
    if (def.type === 'boolean') type = Boolean;
    else if (def.type === 'string' || def.type === 'choice') type = String;
    // Counters written by code stay plain numbers; a number a GM types is whole and never below its minimum, so the
    // settings form rejects anything else instead of storing it.
    else if (!def.config) type = Number;
    else
        type = new fields.NumberField({
            required: true,
            nullable: false,
            integer: true,
            min: def.min ?? 0,
            initial: def.default
        });

    const data = { scope: def.scope ?? 'world', config: def.config, type, default: def.default };
    if (def.config) {
        data.name = settingNameKey(def);
        data.hint = settingHintKey(def);
    } else {
        data.name = def.internalName;
    }
    if (def.type === 'choice') {
        data.choices = Object.fromEntries(def.choices.map((value) => [value, settingChoiceKey(def.key, value)]));
    }
    if (handlers[def.key]) data.onChange = handlers[def.key];
    return data;
}
