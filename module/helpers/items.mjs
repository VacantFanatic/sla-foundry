/**
 * Helper functions for preparing item data for actor sheets.
 */

import { t } from './chat/text.mjs';
import { isDiceFormula, resolveStaticFormula } from './static-formula.mjs';
import { resolveClipCapacity } from '../sheets/actor/reload-pure.mjs';
import { isInCombatLoadout } from '../documents/derived/carry-state.mjs';

const NON_RELOADABLE_SKILLS = new Set(['melee', 'unarmed']);

/**
 * Normalize legacy `ebbEffect` on Ebb formulas (`none` → `effect`).
 * @param {string|undefined|null} raw
 * @returns {"damage"|"heal"|"effect"|string}
 */
export function normalizeEbbEffect(raw) {
    const v = raw || 'damage';
    return v === 'none' ? 'effect' : v;
}

/**
 * Heal formulas only: `and` = heal and wound removal on one apply; `or` = separate actions.
 * @param {string|undefined|null} raw
 * @returns {"and"|"or"}
 */
export function normalizeEbbHealWoundMode(raw) {
    const v = String(raw ?? 'and').toLowerCase();
    return v === 'or' ? 'or' : 'and';
}

/**
 * Increments a skill rank stored as a string (SLA StringField).
 * @param {string|number|null|undefined} rank
 * @returns {string}
 */
export function incrementSkillRank(rank) {
    return String((Number(rank) || 0) + 1);
}

/**
 * Prepares and organizes items for display in the actor sheet.
 * @param {Array} items - The actor's items collection.
 * @param {Object} rollData - The actor's roll data for resolving formulas.
 * @param {{ loadoutOnly?: boolean }} [options] `loadoutOnly` (characters) lists only what the Combat loadout shows:
 *   equipped weapons and armor, plus carried explosives. NPCs and vehicles keep every weapon and armor piece.
 * @returns {Object} Organized item data structure.
 */
export function prepareItems(items, rollData, options = {}) {
    const buckets = initPrepareItemBuckets();
    classifyItems(items, rollData, buckets);
    sortPreparedBuckets(buckets);
    const nestedDisciplines = buildNestedDisciplines(buckets.disciplines, buckets.ebbFormulas);

    return {
        inventory: buckets.inventory,
        infections: buckets.infections,
        traits: buckets.traits,
        disciplines: nestedDisciplines,
        skillsByStat: buckets.skillsByStat,
        weapons: options.loadoutOnly ? buckets.combatAttackItems.filter(isInCombatLoadout) : buckets.combatAttackItems,
        armors: options.loadoutOnly ? buckets.armors.filter(isInCombatLoadout) : buckets.armors,
        skills: buckets.skills
    };
}

function initPrepareItemBuckets() {
    return {
        inventory: {
            weapon: { label: t('SLA.Inventory.Group.Weapon'), items: [] },
            armor: { label: t('SLA.Inventory.Group.Armor'), items: [] },
            explosive: { label: t('SLA.Inventory.Group.Explosive'), items: [] },
            magazine: { label: t('SLA.Inventory.Group.Magazine'), items: [] },
            drug: { label: t('SLA.Inventory.Group.Drug'), items: [] },
            item: { label: t('SLA.Inventory.Group.Item'), items: [] }
        },
        infections: [],
        traits: [],
        ebbFormulas: [],
        disciplines: [],
        skills: [],
        skillsByStat: {
            str: { label: 'STR', items: [] },
            dex: { label: 'DEX', items: [] },
            know: { label: 'KNOW', items: [] },
            conc: { label: 'CONC', items: [] },
            cha: { label: 'CHA', items: [] },
            cool: { label: 'COOL', items: [] },
            other: { label: t('SLA.Inventory.Group.Other').toUpperCase(), items: [] }
        },
        // Includes weapon and explosive attackables; exposed as "weapons" for template compatibility.
        combatAttackItems: [],
        armors: []
    };
}

/**
 * A plain row for the sheet and HUD templates. The derived fields set in classifyItems go on this row, never on
 * the Item document: documents are shared by every render, the combat HUD and the rolls. The list is the fields
 * the templates read.
 *
 * @param {object} item - an Item document (or a plain object with the same fields)
 * @returns {object}
 */
function itemRow(item) {
    return {
        _id: item._id,
        id: item.id,
        uuid: item.uuid,
        name: item.name,
        type: item.type,
        img: item.img,
        system: item.system
    };
}

function classifyItems(items, rollData, buckets) {
    for (const source of items) {
        const item = itemRow(source);
        item.img = item.img || 'icons/svg/item-bag.svg';

        if (item.type === 'toxicant') {
            buckets.infections.push(item);
        } else if (buckets.inventory[item.type]) {
            buckets.inventory[item.type].items.push(item);
        }

        switch (item.type) {
            case 'weapon': {
                const skillKey = (item.system.skill || '').toLowerCase();
                item.isReloadable = !NON_RELOADABLE_SKILLS.has(skillKey);
                item.resolvedDamage = resolveDamage(item.system.damage, item.system.minDamage, rollData);
                item.clipCapacity = resolveClipCapacity(item.system);
                buckets.combatAttackItems.push(item);
                break;
            }
            case 'explosive':
                item.resolvedDamage = item.system.damage;
                buckets.combatAttackItems.push(item);
                break;
            case 'armor':
                buckets.armors.push(item);
                break;
            case 'trait':
                buckets.traits.push(item);
                break;
            case 'ebbFormula': {
                const ebbTargetKey = item.system.ebbTarget || 'enemy';
                const e = normalizeEbbEffect(item.system.ebbEffect);
                item.ebbTargetLabel = game.i18n?.localize(`SLA.EbbTarget.${ebbTargetKey}`) ?? ebbTargetKey;
                item.ebbEffectLabel = game.i18n?.localize(`SLA.EbbEffect.${e}`) ?? e;
                buckets.ebbFormulas.push(item);
                break;
            }
            case 'discipline':
                buckets.disciplines.push(item);
                break;
            case 'skill': {
                const stat = (item.system.stat || 'dex').toLowerCase();
                (buckets.skillsByStat[stat] || buckets.skillsByStat.other).items.push(item);
                buckets.skills.push(item);
                break;
            }
        }
    }
}

function sortPreparedBuckets(buckets) {
    const sortFn = (a, b) => a.name.localeCompare(b.name);
    const sortIfNeeded = (list) => {
        if (list.length > 1) list.sort(sortFn);
    };

    for (const category of Object.values(buckets.inventory)) {
        sortIfNeeded(category.items);
    }
    sortIfNeeded(buckets.infections);
    sortIfNeeded(buckets.traits);
    sortIfNeeded(buckets.ebbFormulas);
    sortIfNeeded(buckets.disciplines);
    sortIfNeeded(buckets.combatAttackItems);
    sortIfNeeded(buckets.armors);
    sortIfNeeded(buckets.skills);
    for (const bucket of Object.values(buckets.skillsByStat)) {
        sortIfNeeded(bucket.items);
    }
}

function buildNestedDisciplines(disciplines, ebbFormulas) {
    const configDis = CONFIG.SLA?.disciplineSkills || {};
    const nestedDisciplines = [];
    const disciplineByName = new Map();

    for (const discipline of disciplines) {
        discipline.formulas = [];
        nestedDisciplines.push(discipline);

        const nameKey = (discipline.name || '').toLowerCase();
        if (nameKey && !disciplineByName.has(nameKey)) {
            disciplineByName.set(nameKey, discipline);
        }
    }

    for (const formula of ebbFormulas) {
        const rawKey = formula.system.discipline || '';
        const key = rawKey.toLowerCase();
        const label = configDis[rawKey] || configDis[key];
        const labelKey = (label || '').toLowerCase();
        const parent = disciplineByName.get(key) || disciplineByName.get(labelKey);
        if (parent) parent.formulas.push(formula);
    }

    return nestedDisciplines;
}

/**
 * Resolves a damage formula string to a numeric value or keeps the formula.
 * @param {string|number} dmg - The damage value or formula.
 * @param {number} minDamage - Minimum damage value.
 * @param {Object} rollData - Roll data for formula resolution.
 * @returns {string|number} Resolved damage value or original formula.
 */
function resolveDamage(dmg, minDamage, rollData) {
    try {
        const dmgStr = String(dmg || '0');
        const minDmg = Math.max(0, Number(minDamage) || 0);

        // Check if it contains dice (e.g., "1d6", "2d4+1")
        if (isDiceFormula(dmgStr)) {
            // Keep formula if dice present (minDamage will be enforced during roll)
            return dmgStr;
        }

        // Check if it contains a variable (e.g. @stats) or math operators
        if (typeof dmg === 'string' && (dmgStr.includes('@') || dmgStr.match(/[+\-*\/]/))) {
            // Resolve variables and evaluate the arithmetic (null if the text is not plain arithmetic)
            let total = resolveStaticFormula(dmgStr, rollData);

            // CHECK MIN DAMAGE
            if (total !== null) {
                total = Math.max(0, total); // Never allow negative damage
                if (total < minDmg) {
                    total = minDmg;
                }
            }

            return total === null ? dmgStr : total;
        } else {
            // Static damage value (no formula, no dice)
            // Convert to number and apply minDamage
            let total = Number(dmg);
            if (isNaN(total)) {
                // If conversion fails, return original
                return dmg;
            }

            // Apply minDamage to static values
            total = Math.max(0, total); // Never allow negative damage
            if (total < minDmg) {
                total = minDmg;
            }

            return total;
        }
    } catch (err) {
        console.warn(`SLA | Failed to resolve damage`, err);
        return dmg;
    }
}
