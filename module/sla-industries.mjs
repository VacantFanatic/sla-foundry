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
import { normalizeRoundSeconds } from './helpers/game-clock-pure.mjs';
import { applyUiTheme } from './helpers/ui-theme.mjs';
import { SETTINGS_NAMESPACE, WORLD_SETTINGS, buildSettingRegistration } from './settings-definitions.mjs';
import { advanceTime, openGameClock, setDate } from './apps/game-clock.mjs';
import {
    addEarning,
    adjust,
    completeBpn,
    convertCurrency,
    logPurchase,
    payDebt,
    registerMoneyLedger,
    removeEntry,
    reverseEntry,
    setAutoPay,
    updateEntry
} from './apps/money-ledger.mjs';
import { registerItemPilesIntegration } from './integrations/item-piles.mjs';
import { openLedger, pickLedgerCharacter } from './apps/ledger-dialog.mjs';
import {
    expireOverdueEffects,
    recheckEffectOwner,
    switchOffDrugWhenExpired
} from './documents/actor/effect-expiry.mjs';
import { SLAChat } from './helpers/chat.mjs';
import { registerWoundRelaySocket } from './helpers/chat/wound-relay.mjs';
import { registerAttackTargetLedger } from './helpers/chat/attack-target-ledger.mjs';
import { SLA } from './config.mjs';

import { registerSclGuard } from './apps/scl.mjs';
import { migrateWorld, DATA_MODEL_VERSION, notifyAmmoTypeReloadNeeded } from './migration.mjs';
import {
    rollOwnedItem,
    addActorItemToHotbar,
    registerSlaHotbar,
    reloadWeapon,
    toggleItemEquipped
} from './helpers/sla-hotbar.mjs';
import { notify } from './helpers/notify.mjs';
import { shouldRunMigration } from './helpers/migration-gate.mjs';
import {
    MOVED_FLAG,
    MOVED_TURN_FLAG,
    SYSTEM_ID as MOVED_SYSTEM_ID,
    isMovedThisTurn,
    movementTurnKey,
    buildMovedResetUpdates,
    decorateTracker
} from './helpers/combat-movement.mjs';
import { applyCombatHudEnabled, openCombatHud, registerCombatHud, toggleCombatHud } from './apps/combat-hud.mjs';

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
    // The shared flag, set by whichever client moved this combatant this turn, locks it everywhere.
    if (isMovedThisTurn(combatant, combat)) return true;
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

/** Mirror the movement state onto the combatant so every client's tracker can show it. */
async function mirrorMovedFlag(combatant, used, combat) {
    if (!combatant?.canUserModify?.(game.user, 'update')) return;
    const turnKey = used && combat ? movementTurnKey(combat) : null;
    const flagUsed = combatant.getFlag(MOVED_SYSTEM_ID, MOVED_FLAG) === true;
    const flagTurn = combatant.getFlag(MOVED_SYSTEM_ID, MOVED_TURN_FLAG) ?? null;
    if (flagUsed === used && flagTurn === turnKey) return;
    await combatant.update({
        [`flags.${MOVED_SYSTEM_ID}.${MOVED_FLAG}`]: used,
        [`flags.${MOVED_SYSTEM_ID}.${MOVED_TURN_FLAG}`]: turnKey
    });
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

/** Warn the GM when the configured training-packages compendium cannot be used (nothing is changed). */
function validatePackagesCompendium(value) {
    if (!game.user?.isGM) return;
    const id = String(value ?? '').trim();
    if (!id) return;
    const pack = game.packs.get(id);
    if (!pack) {
        notify.warn('SLA.Settings.packagesCompendiumId.notFound', { id });
    } else if (pack.documentName !== 'Item') {
        notify.warn('SLA.Settings.packagesCompendiumId.wrongType', { id });
    }
}

/** Settings that react when changed, by key. */
const SETTING_CHANGE_HANDLERS = {
    secondsPerRound: () => applyRoundTime(),
    packagesCompendiumId: validatePackagesCompendium,
    enableCombatHud: () => applyCombatHudEnabled(),
    uiTheme: () => applyCurrentUiTheme()
};

/** Put the user's chosen theme class on `document.body` (Original adds none). */
function applyCurrentUiTheme() {
    applyUiTheme(document.body, game.settings.get(SETTINGS_NAMESPACE, 'uiTheme'));
}

/**
 * Register every world setting from `settings-definitions.mjs`. Names, hints and choice labels are language keys
 * (Foundry localizes them), so they can be translated. The registration KEYS are stable: worlds store values under them.
 */
function registerWorldSettings() {
    for (const def of WORLD_SETTINGS) {
        game.settings.register(
            SETTINGS_NAMESPACE,
            def.key,
            buildSettingRegistration(def, foundry.data.fields, SETTING_CHANGE_HANDLERS)
        );
    }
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

    registerWorldSettings();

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
        label: 'SLA.SheetName.Operative'
    });
    foundry.documents.collections.Actors.registerSheet('sla-industries', SlaNPCSheet, {
        types: ['npc'],
        makeDefault: true,
        label: 'SLA.SheetName.Threat'
    });
    foundry.documents.collections.Actors.registerSheet('sla-industries', SlaVehicleSheet, {
        types: ['vehicle'],
        makeDefault: true,
        label: 'SLA.SheetName.Vehicle'
    });

    foundry.documents.collections.Items.unregisterSheet('core', foundry.appv1.sheets.ItemSheet);
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaGearItemSheet, {
        types: ['item'],
        makeDefault: true,
        label: 'SLA.SheetName.Gear'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaSkillItemSheet, {
        types: ['skill'],
        makeDefault: true,
        label: 'SLA.SheetName.Skill'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaTraitItemSheet, {
        types: ['trait'],
        makeDefault: true,
        label: 'SLA.SheetName.Trait'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaWeaponItemSheet, {
        types: ['weapon'],
        makeDefault: true,
        label: 'SLA.SheetName.Weapon'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaExplosiveItemSheet, {
        types: ['explosive'],
        makeDefault: true,
        label: 'SLA.SheetName.Explosive'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaArmorItemSheet, {
        types: ['armor'],
        makeDefault: true,
        label: 'SLA.SheetName.Armor'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaEbbFormulaItemSheet, {
        types: ['ebbFormula'],
        makeDefault: true,
        label: 'SLA.SheetName.EbbFormula'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaDisciplineItemSheet, {
        types: ['discipline'],
        makeDefault: true,
        label: 'SLA.SheetName.Discipline'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaDrugItemSheet, {
        types: ['drug'],
        makeDefault: true,
        label: 'SLA.SheetName.Drug'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaToxicantItemSheet, {
        types: ['toxicant'],
        makeDefault: true,
        label: 'SLA.SheetName.Toxicant'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaSpeciesItemSheet, {
        types: ['species'],
        makeDefault: true,
        label: 'SLA.SheetName.Species'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaPackageItemSheet, {
        types: ['package'],
        makeDefault: true,
        label: 'SLA.SheetName.Package'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaBlueprintNewsItemSheet, {
        types: ['blueprintNews'],
        makeDefault: true,
        label: 'SLA.SheetName.BlueprintNews'
    });
    foundry.documents.collections.Items.registerSheet('sla-industries', SlaMagazineItemSheet, {
        types: ['magazine'],
        makeDefault: true,
        label: 'SLA.SheetName.Magazine'
    });

    registerCombatHud();
    registerMoneyLedger();
    registerSclGuard();
    registerItemPilesIntegration();

    game.sla = foundry.utils.mergeObject(game.sla ?? {}, {
        rollOwnedItem,
        addActorItemToHotbar,
        canTokenMoveThisTurn,
        reloadWeapon,
        toggleItemEquipped,
        advanceTime,
        setDate,
        openGameClock,
        openLedger,
        ledger: {
            addEarning,
            payDebt,
            adjust,
            logPurchase,
            convertCurrency,
            reverseEntry,
            updateEntry,
            removeEntry,
            completeBpn,
            setAutoPay
        },
        openCombatHud,
        toggleCombatHud,
        SlaActor,
        SlaItem
    });

    // GM-only button in the left scene controls that opens the game clock.
    Hooks.on('getSceneControlButtons', (controls) => {
        const tools = controls.tokens?.tools;
        if (!tools) return;
        tools.slaGmLedger = {
            name: 'slaGmLedger',
            order: Object.keys(tools).length + 1,
            title: 'SLA.Ledger.Title',
            icon: 'fa-solid fa-coins',
            button: true,
            visible: game.user.isGM,
            onChange: () => pickLedgerCharacter()
        };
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
Hooks.once('ready', registerWoundRelaySocket);
Hooks.once('init', registerAttackTargetLedger);
Hooks.once('ready', async function () {
    // 1. Check current schema version
    const currentSchemaVersion = game.settings.get('sla-industries', 'schemaVersion');

    // 2. If world data model is behind current code, the GM runs the migration. A failure is logged and
    // reported, and must not skip the listener setup below.
    if (shouldRunMigration({ isGM: game.user.isGM, currentSchemaVersion, targetVersion: DATA_MODEL_VERSION })) {
        try {
            await migrateWorld();
        } catch (err) {
            console.error('SLA | World data migration failed:', err);
            notify.error('SLA.Notify.Migration.Failed', undefined, { permanent: true });
        }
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

    applyCurrentUiTheme();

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
        if (game.user?.isActiveGM) {
            const updates = buildMovedResetUpdates(combat.combatants);
            if (updates.length) combat.updateEmbeddedDocuments('Combatant', updates);
        }
    });

    Hooks.on('renderCombatTracker', (app, html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        decorateTracker(root, app.viewed ?? game.combat, game.i18n.localize('SLA.Combat.HasMoved'));
    });
    Hooks.on('updateCombatant', (combatant, changed) => {
        if (foundry.utils.hasProperty(changed, `flags.${MOVED_SYSTEM_ID}.${MOVED_FLAG}`)) ui.combat?.render();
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

        notify.warn('SLA.Notify.Movement.AlreadyMoved');
        return false;
    });

    Hooks.on('updateToken', (tokenDocument, changed, options) => {
        const isMoveUpdate = foundry.utils.hasProperty(changed, 'x') || foundry.utils.hasProperty(changed, 'y');
        if (!isMoveUpdate) return;
        if (isUndoMovement(options)) {
            resetMovementActionUsed(tokenDocument);
            const undone = getCombatAndCombatantForToken(tokenDocument);
            mirrorMovedFlag(undone.combatant, false, undone.combat);
            notify.info('SLA.Notify.Movement.Undone');
            return;
        }
        markMovementActionUsed(tokenDocument);
        const moved = getCombatAndCombatantForToken(tokenDocument);
        mirrorMovedFlag(moved.combatant, true, moved.combat);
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
