import { applyDiceSoNiceVisibility } from './helpers/dice-animation.mjs';
// Import document classes.
import { BoilerplateActor, SlaActor } from './documents/actor.mjs';
import { BoilerplateItem, SlaItem } from './documents/item.mjs';
import { LuckDialog } from './apps/luck-dialog.mjs';

import { ACTOR_DATA_MODELS, ITEM_DATA_MODELS } from './data/registry.mjs';

// Import sheet classes.
import { SlaActorSheet } from './sheets/actor-sheet.mjs';
import { SlaNPCSheet } from './sheets/actor-npc-sheet.mjs';
import { SlaVehicleSheet } from './sheets/actor-vehicle-sheet.mjs';
import { SlaItemSheet } from './sheets/item-sheet.mjs';
import { SlaWeaponItemSheet } from './sheets/item/item-weapon-sheet.mjs';
import { SlaArmorItemSheet } from './sheets/item/item-armor-sheet.mjs';
import { SlaExplosiveItemSheet } from './sheets/item/item-explosive-sheet.mjs';
import { SlaMagazineItemSheet } from './sheets/item/item-magazine-sheet.mjs';
import { SlaDrugItemSheet } from './sheets/item/item-drug-sheet.mjs';
import { SlaToxicantItemSheet } from './sheets/item/item-toxicant-sheet.mjs';
import { SlaGearItemSheet } from './sheets/item/item-gear-sheet.mjs';
import { SlaTraitItemSheet } from './sheets/item/item-trait-sheet.mjs';
import { SlaEbbFormulaItemSheet } from './sheets/item/item-ebb-formula-sheet.mjs';
import { SlaSkillItemSheet } from './sheets/item/item-skill-sheet.mjs';
import { SlaDisciplineItemSheet } from './sheets/item/item-discipline-sheet.mjs';
import { SlaSpeciesItemSheet } from './sheets/item/item-species-sheet.mjs';
import { SlaPackageItemSheet } from './sheets/item/item-package-sheet.mjs';
import { SlaBlueprintNewsItemSheet } from './sheets/item/item-blueprint-news-sheet.mjs';

// Import ruler.
import { SLATokenRuler } from './canvas/sla-ruler.mjs';

// Import helpers.
import { preloadHandlebarsTemplates } from './helpers/templates.mjs';
import { DEFAULT_SECONDS_PER_ROUND, normalizeRoundSeconds } from './helpers/game-clock-pure.mjs';
import { advanceTime, openGameClock, setDate } from './apps/game-clock.mjs';
import {
    expireOverdueEffects,
    recheckEffectOwner,
    switchOffDrugWhenExpired
} from './documents/actor/effect-expiry.mjs';
import { SLAChat } from './helpers/chat.mjs';
import { SLA } from './config.mjs';

import { migrateWorld, DATA_MODEL_VERSION, notifyAmmoTypeReloadNeeded } from './migration.mjs';
import {
    rollOwnedItem,
    addActorItemToHotbar,
    registerSlaHotbar,
    reloadWeapon,
    toggleItemEquipped
} from './helpers/sla-hotbar.mjs';

const movementActionState = new Map();

function getMovementStateKey(combatId, combatantId) {
    if (!combatId || !combatantId) return null;
    return `${combatId}:${combatantId}`;
}

function getTokenDocument(tokenLike) {
    if (!tokenLike) return null;
    return tokenLike.document ?? tokenLike;
}

function getCombatAndCombatantForToken(tokenLike) {
    const combat = game.combat;
    if (!combat) return { combat: null, combatant: null };
    const tokenDoc = getTokenDocument(tokenLike);
    const tokenId = tokenDoc?.id;
    if (!tokenId) return { combat, combatant: null };
    const combatant = combat.combatants.find((c) => c.tokenId === tokenId) ?? null;
    return { combat, combatant };
}

function resetMovementActionForTurn(combat, combatant) {
    const key = getMovementStateKey(combat?.id, combatant?.id);
    if (!key) return;
    const tokenDoc = combatant?.token;
    movementActionState.set(key, {
        movementUsed: false,
        round: combat?.round ?? null,
        turn: combat?.turn ?? null,
        turnStart: tokenDoc ? { x: tokenDoc.x, y: tokenDoc.y } : null
    });
}

function markMovementActionUsed(tokenLike) {
    const tokenDoc = getTokenDocument(tokenLike);
    const { combat, combatant } = getCombatAndCombatantForToken(tokenLike);
    if (!combat || !combat.started || !combatant) return;
    const key = getMovementStateKey(combat.id, combatant.id);
    if (!key) return;
    const current = movementActionState.get(key) ?? {};
    movementActionState.set(key, {
        ...current,
        movementUsed: true,
        round: combat.round ?? null,
        turn: combat.turn ?? null,
        turnStart: current.turnStart ?? (tokenDoc ? { x: tokenDoc.x, y: tokenDoc.y } : null)
    });
}

function resetMovementActionUsed(tokenLike) {
    const tokenDoc = getTokenDocument(tokenLike);
    const { combat, combatant } = getCombatAndCombatantForToken(tokenLike);
    if (!combat || !combat.started || !combatant) return;
    const key = getMovementStateKey(combat.id, combatant.id);
    if (!key) return;
    const current = movementActionState.get(key) ?? {};
    movementActionState.set(key, {
        ...current,
        movementUsed: false,
        round: combat.round ?? null,
        turn: combat.turn ?? null,
        turnStart: current.turnStart ?? (tokenDoc ? { x: tokenDoc.x, y: tokenDoc.y } : null)
    });
}

function isMovementActionUsed(tokenLike) {
    const { combat, combatant } = getCombatAndCombatantForToken(tokenLike);
    if (!combat || !combat.started || !combatant) return false;
    const key = getMovementStateKey(combat.id, combatant.id);
    if (!key) return false;

    const entry = movementActionState.get(key);
    if (!entry) return false;
    const sameTurn = entry.round === (combat.round ?? null) && entry.turn === (combat.turn ?? null);
    if (!sameTurn) {
        movementActionState.delete(key);
        return false;
    }
    return entry.movementUsed === true;
}

function canTokenMoveThisTurn(tokenLike) {
    if (!game.settings.get('sla-industries', 'enableCombatMovementLock')) return true;
    const { combat, combatant } = getCombatAndCombatantForToken(tokenLike);
    if (!combat || !combat.started || !combatant) return true;

    const activeCombatant = combat.combatant;
    if (!activeCombatant || activeCombatant.id !== combatant.id) return true;
    return !isMovementActionUsed(tokenLike);
}

function isUndoMovement(options) {
    return options?.isUndo === true || options?.undo === true || options?.undoMovement === true;
}

/* -------------------------------------------- */
/* Init Hook                                   */
/* -------------------------------------------- */
/**
 * Mirror the `secondsPerRound` world setting into Foundry's own round length, which is what makes a combat round
 * advance the world clock and lets round-based effect durations convert to time.
 */
function applyRoundTime() {
    CONFIG.time.roundTime = normalizeRoundSeconds(game.settings.get('sla-industries', 'secondsPerRound'));
}

Hooks.once('init', async function () {
    console.log('SLA INDUSTRIES | Initializing System...');

    CONFIG.SLA = SLA;

    game.boilerplate = {
        SlaActorSheet,
        SlaItemSheet,
        SlaActor,
        SlaItem,
        BoilerplateActor,
        BoilerplateItem
    };
    CONFIG.Actor.documentClass = SlaActor;
    CONFIG.Item.documentClass = SlaItem;

    // REGISTER DATA MODELS
    CONFIG.Actor.dataModels = ACTOR_DATA_MODELS;
    CONFIG.Item.dataModels = ITEM_DATA_MODELS;

    // REGISTER CUSTOM TOKEN RULER
    CONFIG.Token.rulerClass = SLATokenRuler;

    CONFIG.Combat.initiative = SLA.combatInitiative;

    // Legacy setting — kept registered so existing worlds don't error on read; no longer used for comparison.
    game.settings.register('sla-industries', 'systemMigrationVersion', {
        name: 'System Migration Version (legacy)',
        scope: 'world',
        config: false,
        type: String,
        default: '0.0.0'
    });

    game.settings.register('sla-industries', 'schemaVersion', {
        name: 'Data Model Schema Version',
        scope: 'world',
        config: false,
        type: Number,
        default: 0
    });

    game.settings.register('sla-industries', 'ammoReloadNoticeShown', {
        name: 'Ammo Reload Notice Shown (internal)',
        scope: 'world',
        config: false,
        type: Boolean,
        default: false
    });

    game.settings.register('sla-industries', 'enableMigrationWorldBackup', {
        name: 'Download JSON Backup Before Migration',
        hint: 'When the SLA system migrates this world, the active GM’s browser downloads a JSON snapshot of primary world documents (actors, items, scenes, journal, etc.). Chat messages and fog exploration are omitted to keep the file smaller. Turn off if you do not want that download.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'askRollVisibility', {
        name: 'SLA.RollVisibility.AskSettingName',
        hint: 'SLA.RollVisibility.AskSettingHint',
        scope: 'client',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'hideDiceForHiddenRolls', {
        name: 'SLA.RollVisibility.HideDiceSettingName',
        hint: 'SLA.RollVisibility.HideDiceSettingHint',
        scope: 'client',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'blindRollToggle', {
        name: 'Blind GM Roll (internal)',
        scope: 'client',
        config: false,
        type: Boolean,
        default: false
    });

    game.settings.register('sla-industries', 'enableLongRangeFeature', {
        name: 'Enable Long Range Feature',
        hint: "When enabled, ranged attacks beyond half the weapon's maximum range apply a -1 Skill Die penalty.",
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableTargetRequiredFeatures', {
        name: 'Enable Target-Required Features',
        hint: 'When enabled, attacks require a target to be selected and range calculations are performed. When disabled, attacks can be made without targets and range calculations are skipped.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableAutomaticAmmoConsumption', {
        name: 'Enable Automatic Ammo Consumption',
        hint: 'When enabled, ammo is automatically reduced when firing ranged weapons. When disabled, ammo must be tracked manually.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableLowAmmoValidation', {
        name: 'Enable Low Ammo Validation',
        hint: 'When enabled, prevents firing high-cost modes without enough ammo and applies -2 DMG penalty for low ammo. When disabled, these restrictions are removed.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableExplosiveThrowAutomation', {
        name: 'Enable Explosive Throw Automation',
        hint: 'When enabled, throws prompt for a canvas aim point, apply wall checks on the throw and deviation paths, random deviation by distance, and place blast Region templates. When disabled, the throw still rolls and consumes the item, but you resolve placement on the map yourself.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'blastRegionVisibility', {
        name: 'Explosive Blast Region Visibility',
        hint: 'Who sees blast area Regions created by explosive throw automation. Observer matches the previous SLA default. Always shows blast overlays to any user who can see the scene (aligned with Foundry 14.360+ measured-template visibility).',
        scope: 'world',
        config: true,
        type: String,
        choices: {
            observer: 'Observers (owner and GM)',
            always: 'Always (all users who see the scene)'
        },
        default: 'observer'
    });

    game.settings.register('sla-industries', 'enableAutomaticWoundPenalties', {
        name: 'Enable Automatic Wound Penalties',
        hint: 'When enabled, wound count automatically reduces all dice rolls. When disabled, wound penalties are not applied.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableNPCWoundTracking', {
        name: 'Enable NPC Wound Tracking',
        hint: 'When enabled, NPCs track wounds and display the wounds section. When disabled, NPC wound tracking is disabled and the wounds section is hidden.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'enableCombatMovementLock', {
        name: 'Enable Combat Movement Lock',
        hint: 'When enabled, a combatant can only move once per turn. Disable to allow multiple movement updates during a turn.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    game.settings.register('sla-industries', 'secondsPerRound', {
        name: 'Seconds per Combat Round',
        hint: 'How much game time one combat round lasts. Each new combat round advances the game clock by this many seconds, and an effect that lasts a number of rounds counts down on the clock when its owner is not in a running combat. Set to 0 to keep combat and the game clock separate: outside combat, a rounds-based effect then ends the next time the game clock moves.',
        scope: 'world',
        config: true,
        type: Number,
        default: DEFAULT_SECONDS_PER_ROUND,
        onChange: () => applyRoundTime()
    });

    game.settings.register('sla-industries', 'packagesCompendiumId', {
        name: 'Training Packages Compendium',
        hint: 'The ID of the compendium pack opened when clicking the Training Package field on actor sheets. System-owned packs are replaced on every update, so create a world-level compendium (Compendium tab → Create Compendium, type Item) containing your package items and paste its ID here — for example "world.packages". World compendiums are stored in your world folder and are never overwritten by system updates.',
        scope: 'world',
        config: true,
        type: String,
        default: ''
    });

    CONFIG.statusEffects = SLA.statusEffects;
    CONFIG.Actor.trackableAttributes = SLA.trackableAttributes;

    // REGISTER HANDLEBARS HELPERS
    Handlebars.registerHelper('capitalize', function (str) {
        if (typeof str !== 'string') return '';
        return str.charAt(0).toUpperCase() + str.slice(1);
    });

    Handlebars.registerHelper('upper', function (str) {
        if (typeof str !== 'string') return '';
        return str.toUpperCase();
    });

    foundry.documents.collections.Actors.unregisterSheet('core', foundry.appv1.sheets.ActorSheet);
    foundry.documents.collections.Actors.registerSheet('sla-industries', SlaActorSheet, {
        types: ['character'],
        makeDefault: true,
        label: 'SLA Operative Sheet'
    });
    foundry.documents.collections.Actors.registerSheet('sla-industries', SlaNPCSheet, {
        types: ['npc'],
        makeDefault: true,
        label: 'SLA Threat Sheet'
    });
    foundry.documents.collections.Actors.registerSheet('sla-industries', SlaVehicleSheet, {
        types: ['vehicle'],
        makeDefault: true,
        label: 'SLA Vehicle Sheet'
    });

    foundry.documents.collections.Items.unregisterSheet('core', foundry.appv1.sheets.ItemSheet);
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaGearItemSheet, {
        types: ['item'],
        makeDefault: true,
        label: 'SLA Gear Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaSkillItemSheet, {
        types: ['skill'],
        makeDefault: true,
        label: 'SLA Skill Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaTraitItemSheet, {
        types: ['trait'],
        makeDefault: true,
        label: 'SLA Trait Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaWeaponItemSheet, {
        types: ['weapon'],
        makeDefault: true,
        label: 'SLA Weapon Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaExplosiveItemSheet, {
        types: ['explosive'],
        makeDefault: true,
        label: 'SLA Explosive Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaArmorItemSheet, {
        types: ['armor'],
        makeDefault: true,
        label: 'SLA Armor Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaEbbFormulaItemSheet, {
        types: ['ebbFormula'],
        makeDefault: true,
        label: 'SLA Ebb Formula Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaDisciplineItemSheet, {
        types: ['discipline'],
        makeDefault: true,
        label: 'SLA Discipline Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaDrugItemSheet, {
        types: ['drug'],
        makeDefault: true,
        label: 'SLA Drug Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaToxicantItemSheet, {
        types: ['toxicant'],
        makeDefault: true,
        label: 'SLA Toxicant Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaSpeciesItemSheet, {
        types: ['species'],
        makeDefault: true,
        label: 'SLA Species Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaPackageItemSheet, {
        types: ['package'],
        makeDefault: true,
        label: 'SLA Package Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaBlueprintNewsItemSheet, {
        types: ['blueprintNews'],
        makeDefault: true,
        label: 'SLA Blueprint News Sheet'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaMagazineItemSheet, {
        types: ['magazine'],
        makeDefault: true,
        label: 'SLA Magazine Sheet'
    });

    game.sla = foundry.utils.mergeObject(game.sla ?? {}, {
        rollOwnedItem,
        addActorItemToHotbar,
        canTokenMoveThisTurn,
        reloadWeapon,
        toggleItemEquipped,
        advanceTime,
        setDate,
        openGameClock,
        SlaActor,
        SlaItem
    });

    // GM-only button in the left scene controls that opens the game clock.
    Hooks.on('getSceneControlButtons', (controls) => {
        const tools = controls.tokens?.tools;
        if (!tools) return;
        tools.slaGameClock = {
            name: 'slaGameClock',
            order: Object.keys(tools).length + 1,
            title: 'SLA.GameClock.Title',
            icon: 'fa-solid fa-hourglass-half',
            button: true,
            visible: game.user.isGM,
            onChange: () => openGameClock()
        };
    });

    return preloadHandlebarsTemplates();
});

/* -------------------------------------------- */
/* Helpers                                     */
/* -------------------------------------------- */
Handlebars.registerHelper('toLowerCase', function (str) {
    return str ? str.toLowerCase() : '';
});
Handlebars.registerHelper('eq', function (a, b) {
    return a === b;
});
Handlebars.registerHelper('ne', function (a, b) {
    return a !== b;
});
Handlebars.registerHelper('or', function (a, b) {
    return a || b;
});
Handlebars.registerHelper('gt', function (a, b) {
    return a > b;
});
Handlebars.registerHelper('lt', function (a, b) {
    return a < b;
});
Handlebars.registerHelper('and', function (a, b) {
    return a && b;
});

/* -------------------------------------------- */
/* Global Listeners (Rolling & Applying Damage) */
/* -------------------------------------------- */
Hooks.once('ready', async function () {
    // 1. Check current schema version
    const currentSchemaVersion = game.settings.get('sla-industries', 'schemaVersion');

    // 2. If world data model is behind current code, run migration
    if (DATA_MODEL_VERSION > currentSchemaVersion) {
        await migrateWorld();
    }

    // 2b. One-time GM notice for the 2.8.6 ammoType-on-Reload caveat (not a schema migration)
    await notifyAmmoTypeReloadNeeded();

    // 3. Initialize Global Chat Listeners
    SLAChat.init();
    Hooks.on('renderChatMessageHTML', SLAChat.onRenderChatMessage);

    // Dice So Nice (optional): do not animate dice on screens that may not see the roll. A hook name no
    // module fires is harmless, so this needs no Dice So Nice check.
    Hooks.on('diceSoNiceRollStart', (messageId, context) => {
        applyDiceSoNiceVisibility(messageId, context, {
            getMessage: (id) => game.messages.get(id),
            user: game.user,
            enabled: game.settings.get('sla-industries', 'hideDiceForHiddenRolls')
        });
    });

    registerSlaHotbar();

    applyRoundTime();

    Hooks.on('updateActiveEffect', switchOffDrugWhenExpired);
    Hooks.on('updateActiveEffect', recheckEffectOwner);
    Hooks.on('createActiveEffect', (effect) => recheckEffectOwner(effect));
    Hooks.on('updateWorldTime', () => expireOverdueEffects());
    expireOverdueEffects();

    Hooks.on('updateCombat', (combat, changed) => {
        if (!combat?.started) return;
        if (!(foundry.utils.hasProperty(changed, 'turn') || foundry.utils.hasProperty(changed, 'round'))) return;
        const activeCombatant = combat.combatant;
        if (!activeCombatant?.id) return;
        resetMovementActionForTurn(combat, activeCombatant);
    });

    Hooks.on('deleteCombat', (combat) => {
        if (!combat?.id) return;
        for (const key of movementActionState.keys()) {
            if (key.startsWith(`${combat.id}:`)) movementActionState.delete(key);
        }
    });

    Hooks.on('preUpdateToken', (tokenDocument, changed, options) => {
        const isMoveUpdate = foundry.utils.hasProperty(changed, 'x') || foundry.utils.hasProperty(changed, 'y');
        if (!isMoveUpdate) return true;
        if (isUndoMovement(options)) return true;
        if (canTokenMoveThisTurn(tokenDocument)) return true;

        ui.notifications.warn('Movement action already used this turn.');
        return false;
    });

    Hooks.on('updateToken', (tokenDocument, changed, options) => {
        const isMoveUpdate = foundry.utils.hasProperty(changed, 'x') || foundry.utils.hasProperty(changed, 'y');
        if (!isMoveUpdate) return;
        if (isUndoMovement(options)) {
            resetMovementActionUsed(tokenDocument);
            ui.notifications.info('Movement undo detected: movement action reset for this turn.');
            return;
        }
        markMovementActionUsed(tokenDocument);
    });

    // Stunned: act at the lowest initiative in the encounter — clamp to current minimum when initiative updates
    Hooks.on('updateCombatant', async (combatant, changed, options) => {
        if (options?.slaStunnedInitiative) return;
        if (!game.user?.isActiveGM) return;
        if (!foundry.utils.hasProperty(changed, 'initiative')) return;
        const combat = combatant.combat;
        if (!combat) return;

        const all = combat.combatants.contents;
        const numeric = all.map((c) => c.initiative).filter((v) => typeof v === 'number' && !Number.isNaN(v));
        if (!numeric.length) return;
        const minInit = Math.min(...numeric);

        const updates = [];
        for (const c of all) {
            if (!c.actor?.effects?.some((e) => e.statuses.has('stunned'))) continue;
            if (typeof c.initiative !== 'number' || Number.isNaN(c.initiative)) continue;
            if (c.initiative > minInit) {
                updates.push({ _id: c.id, initiative: minInit });
            }
        }
        if (updates.length) {
            await combat.updateEmbeddedDocuments('Combatant', updates, { slaStunnedInitiative: true });
        }
    });
});
