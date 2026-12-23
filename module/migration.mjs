import { migrateNaturalWeapons } from './migration/natural-weapons.mjs';
import {
    getActorMigrationUpdate,
    getEbbFormulaMigrationUpdate,
    getArmorMigrationData,
    getWeaponMigrationData,
    getSpeciesMigrationData,
    getBlueprintNewsRewardMigrationUpdate,
    getBlueprintNewsSclMigrationUpdate,
    getInvalidCharacterScl,
    getTraitMigrationUpdate,
    runMigrationStep
} from './migration/pure.mjs';
import { notify } from './helpers/notify.mjs';

/** * module/migration.mjs
 * Schema version is stored in game.settings ("sla-industries", "schemaVersion") as a plain integer.
 * Increment DATA_MODEL_VERSION by 1 whenever migration steps change so older worlds re-run.
 * This is completely independent of the release version in package.json / system.json.
 */

/**
 * Monotonically increasing data model version.
 * History:
 *  1 — migrateTo200: HTML field normalisation for ApplicationV2 sheets
 *  2 — migrateTo210: remove legacy drug system.mods / system.damageReduction keys
 *  3 — ebbFormula: system.removeWounds boolean → integer 0–6 (true → 6)
 *  4 — ebbFormula: system.ebbEffect ‘none’ → ‘effect’
 *  5 — ebbFormula: system.ebbHpWoundMode → system.ebbHealWoundMode (interim dev field cleanup)
 *  6 — blueprintNews: numeric system.reward seeded from free-text creditsReward (money ledger)
 *  7 — trait: per-rank system.points seeded from xpCost; system.type normalised to advantage/disadvantage
 *  8 — blueprintNews: numeric system.sclAward seeded from sclIncrease; characters with empty SCL get "10"
 *  9 — vehicle actors: backfill notes, skill and dimensions (previously unreachable, see #517)
 */
export const DATA_MODEL_VERSION = 9;

/**
 * Client-side world snapshot for disaster recovery before migration runs.
 * Omits ChatMessage and FogExploration (often very large). Only the active GM triggers the download.
 * @see https://foundryvtt.com/api/v14/functions/foundry.utils.saveDataToFile.html
 */
async function downloadMigrationWorldBackup() {
    if (!game?.user?.isActiveGM) return;
    if (game.settings.get('sla-industries', 'enableMigrationWorldBackup') === false) return;

    const docClasses = [
        foundry.documents.Actor,
        foundry.documents.Item,
        foundry.documents.Scene,
        foundry.documents.JournalEntry,
        foundry.documents.Macro,
        foundry.documents.Playlist,
        foundry.documents.RollTable,
        foundry.documents.Combat,
        foundry.documents.Folder,
        foundry.documents.User,
        foundry.documents.Cards
    ];
    if (foundry.documents.Setting) docClasses.push(foundry.documents.Setting);

    try {
        notify.info('SLA.Notify.Migration.BackupPreparing', undefined, { permanent: false });

        const collections = {};
        for (const DocClass of docClasses) {
            const col = DocClass.collection;
            if (!col?.documentName) continue;
            const docs = Array.isArray(col.contents) ? col.contents : Array.from(col);
            collections[col.documentName] = docs.map((d) => d.toObject());
        }

        const payload = {
            format: 'sla-industries-migration-backup',
            formatVersion: 1,
            exportedAt: new Date().toISOString(),
            world: { id: game.world?.id ?? null, title: game.world?.title ?? null },
            schemaVersionBefore: game.settings.get('sla-industries', 'schemaVersion'),
            schemaVersionTarget: DATA_MODEL_VERSION,
            foundryVersion: game.version,
            systemId: game.system?.id ?? null,
            systemVersion: game.system?.version ?? null,
            collections
        };

        const json = JSON.stringify(payload);
        const safeWorld = String(game.world?.id ?? 'world').replace(/[^a-z0-9._-]/gi, '_');
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `sla-migration-backup_${safeWorld}_${stamp}.json`;
        foundry.utils.saveDataToFile(json, 'application/json', filename);

        notify.info('SLA.Notify.Migration.BackupDownloaded', { file: filename }, { permanent: false });
    } catch (err) {
        console.error('SLA | Migration backup failed:', err);
        notify.error('SLA.Notify.Migration.BackupFailed', undefined, { permanent: true });
    }
}

/** @param {Item} item */
function getEbbFormulaMigrationEmbedded(item) {
    const u = getEbbFormulaMigrationUpdate(item);
    if (!u) return null;
    return { _id: item.id, ...u };
}

/**
 * Main Entry Point
 */
export async function migrateWorld() {
    notify.info('SLA.Notify.Migration.Applying', { version: DATA_MODEL_VERSION }, { permanent: true });

    await downloadMigrationWorldBackup();

    /** Characters whose stored SCL is not a valid SCL. Left untouched; reported once at the end. */
    const invalidScl = [];
    /** Documents whose migration threw. The rest still run; the schema version stays behind so the next load retries. */
    const failures = [];

    // Run version-specific migrations (before per-document loops below)
    await migrateTo200(failures);
    await migrateTo210(failures);

    const meleeSkills = ['melee', 'unarmed', 'thrown'];

    // 1. Migrate World Items
    for (const item of game.items.contents) {
        await runMigrationStep(failures, `world item "${item.name}"`, async () => {
            // Vehicles are Actors in SLA; Item type "vehicle" breaks validation (e.g. after bad import/drag)
            if (item.type === 'vehicle') {
                console.log(`SLA | Migrating world Item "${item.name}" from type vehicle → item`);
                await item.update({ type: 'item' });
                return;
            }
            if (item.type === 'weapon') await migrateWeaponItem(item, meleeSkills);
            if (item.type === 'armor') await migrateArmorItem(item);
            if (item.type === 'species') await migrateSpeciesItem(item);
            if (item.type === 'blueprintNews') {
                const u = {
                    ...getBlueprintNewsRewardMigrationUpdate(item),
                    ...getBlueprintNewsSclMigrationUpdate(item)
                };
                if (!foundry.utils.isEmpty(u)) await item.update(u);
            }
            if (item.type === 'trait') {
                const u = getTraitMigrationUpdate(item);
                if (u) await item.update(u);
            }
            if (item.type === 'ebbFormula') {
                const u = getEbbFormulaMigrationUpdate(item);
                if (u) {
                    console.log(`SLA | ebbFormula migration on world item "${item.name}"`);
                    await item.update(u);
                }
            }
        });
    }

    // 2. Migrate Actor Items & Data
    for (const actor of game.actors) {
        await runMigrationStep(failures, `actor "${actor.name}"`, async () => {
            // A. Actor-level data (vehicles, characters and NPCs). Vehicles must not be gated behind the
            // character/NPC check (#517); getActorMigrationUpdate branches on type itself.
            const actorUpdate = getActorMigrationUpdate(actor);
            const badScl = getInvalidCharacterScl(actor);
            if (badScl !== null) {
                console.warn(`SLA | ${actor.name} has an invalid SCL "${badScl}"; left unchanged.`);
                invalidScl.push(actor.name);
            }

            // B. Migrate Embedded Items (all actor types, including vehicles)
            const updates = [];
            const actorItems = actor.items.contents;
            for (const item of actorItems) {
                if (item.type === 'vehicle') {
                    console.log(
                        `SLA | Migrating embedded Item "${item.name}" on ${actor.name} from type vehicle → item`
                    );
                    updates.push({ _id: item.id, type: 'item' });
                    continue;
                }
                let updateData = null;
                if (item.type === 'weapon') updateData = getWeaponMigrationData(item, meleeSkills);
                if (item.type === 'armor') updateData = getArmorMigrationData(item);
                if (item.type === 'species') updateData = getSpeciesMigrationData(item);
                if (item.type === 'ebbFormula') updateData = getEbbFormulaMigrationEmbedded(item);
                if (item.type === 'blueprintNews') {
                    const u = {
                        ...getBlueprintNewsRewardMigrationUpdate(item),
                        ...getBlueprintNewsSclMigrationUpdate(item)
                    };
                    if (!foundry.utils.isEmpty(u)) updateData = { _id: item.id, ...u };
                }
                if (item.type === 'trait') {
                    const u = getTraitMigrationUpdate(item);
                    if (u) updateData = { _id: item.id, ...u };
                }
                if (updateData) updates.push(updateData);
            }

            // C. Apply Updates
            if (!foundry.utils.isEmpty(actorUpdate)) {
                console.log(`Migrating Actor Data for ${actor.name}: ${Object.keys(actorUpdate).join(', ')}`);
                await actor.update(actorUpdate);
            }

            if (updates.length > 0) {
                console.log(`Migrating Items for ${actor.name}...`);
                await actor.updateEmbeddedDocuments('Item', updates);
            }
        });
    }

    // 3. SPECIAL MIGRATIONS (External Scripts)
    // Run Natural Weapons Migration (Silent Mode)
    await migrateNaturalWeapons(true);

    if (failures.length) {
        // Leave the schema version behind so the next load tries the failed documents again.
        console.error(`SLA | Migration finished with ${failures.length} failed document(s):`, failures);
        notify.warn('SLA.Notify.Migration.PartialFailure', { names: failures.join(', ') }, { permanent: true });
    } else {
        // 4. Update the Setting so it doesn't run again
        await game.settings.set('sla-industries', 'schemaVersion', DATA_MODEL_VERSION);
        notify.info('SLA.Notify.Migration.Complete', undefined, { permanent: false });
    }
    if (invalidScl.length) {
        notify.warn('SLA.Notify.Scl.MigrationInvalid', { names: invalidScl.join(', ') }, { permanent: true });
    }
}

/**
 * Migration Logic for Armor
 */
async function migrateArmorItem(item) {
    const updateData = getArmorMigrationData(item);
    if (updateData) {
        console.log(`Migrating Armor: ${item.name}`);
        await item.update(updateData);
    }
}

/**
 * Migration Logic for a single Item
 */
async function migrateWeaponItem(item, meleeSkills) {
    const updateData = getWeaponMigrationData(item, meleeSkills);
    if (updateData) {
        console.log(`Migrating Item: ${item.name}`);
        await item.update(updateData);
    }
}

/**
 * Migration Logic for Species
 */
async function migrateSpeciesItem(item) {
    const updateData = getSpeciesMigrationData(item);
    if (updateData) {
        console.log(`Migrating Species: ${item.name}`);
        await item.update(updateData);
    }
}

/** HTML paths to persist as empty strings when missing (ProseMirror / Application V2 sheets). */
const MIGRATION_200_ACTOR_HTML_FIELDS = {
    character: ['system.biography', 'system.appearance', 'system.notes'],
    npc: ['system.biography', 'system.notes'],
    vehicle: ['system.biography', 'system.appearance', 'system.notes']
};

/**
 * 2.0.0: Application V2 sheets use `<prose-mirror>` for these fields; undefined/null in the database
 * can prevent clean binding. Normalize once so migrated worlds have explicit empty HTML strings.
 */
export async function migrateTo200(failures = []) {
    console.log('SLA Industries | Migration 2.0.0: HTML field normalization for V2 sheets');

    for (const actor of game.actors) {
        await runMigrationStep(failures, `actor "${actor.name}"`, async () => {
            const paths = MIGRATION_200_ACTOR_HTML_FIELDS[actor.type];
            if (!paths?.length) return;

            const updates = {};
            for (const path of paths) {
                const v = foundry.utils.getProperty(actor, path);
                if (v === undefined || v === null) updates[path] = '';
            }
            if (!foundry.utils.isEmpty(updates)) {
                await actor.update(updates);
                console.log(`SLA | 2.0.0: Default HTML fields on actor "${actor.name}" (${actor.type})`);
            }
        });
    }

    for (const item of game.items.contents) {
        await runMigrationStep(failures, `world item "${item.name}"`, async () => {
            const desc = foundry.utils.getProperty(item, 'system.description');
            if (desc === undefined || desc === null) {
                await item.update({ 'system.description': '' });
                console.log(`SLA | 2.0.0: Initialized system.description on world item "${item.name}"`);
            }
        });
    }

    for (const actor of game.actors) {
        await runMigrationStep(failures, `items on "${actor.name}"`, async () => {
            const embedded = [];
            for (const item of actor.items.contents) {
                const desc = foundry.utils.getProperty(item, 'system.description');
                if (desc === undefined || desc === null) embedded.push({ _id: item.id, 'system.description': '' });
            }
            if (embedded.length) {
                await actor.updateEmbeddedDocuments('Item', embedded);
                console.log(
                    `SLA | 2.0.0: Initialized system.description on ${embedded.length} item(s) on "${actor.name}"`
                );
            }
        });
    }
}

/**
 * 2.1.0: Drug items no longer use `system.mods` or `system.damageReduction` (use embedded Active Effects).
 * Drop those keys from persisted data so it matches the current drug item schema.
 */
export async function migrateTo210(failures = []) {
    console.log('SLA Industries | Migration 2.1.0: Remove legacy drug mod/damageReduction fields');

    /**
     * @param {Item} item
     * @returns {Record<string, unknown>|null}
     */
    const drugLegacyDelta = (item) => {
        if (item.type !== 'drug') return null;
        const src = item._source;
        if (!src) return null;
        const delta = {};
        let has = false;
        if (foundry.utils.hasProperty(src, 'system.mods')) {
            delta['system.-=mods'] = null;
            has = true;
        }
        if (foundry.utils.hasProperty(src, 'system.damageReduction')) {
            delta['system.-=damageReduction'] = null;
            has = true;
        }
        return has ? delta : null;
    };

    for (const item of game.items.contents) {
        await runMigrationStep(failures, `world item "${item.name}"`, async () => {
            const d = drugLegacyDelta(item);
            if (d) {
                await item.update(d);
                console.log(`SLA | 2.1.0: Stripped legacy drug fields from world item "${item.name}"`);
            }
        });
    }

    for (const actor of game.actors) {
        await runMigrationStep(failures, `items on "${actor.name}"`, async () => {
            const embedded = [];
            for (const item of actor.items.contents) {
                const d = drugLegacyDelta(item);
                if (d) embedded.push({ _id: item.id, ...d });
            }
            if (embedded.length) {
                await actor.updateEmbeddedDocuments('Item', embedded);
                console.log(
                    `SLA | 2.1.0: Stripped legacy drug fields on ${embedded.length} item(s) on "${actor.name}"`
                );
            }
        });
    }
}

/**
 * One-time, GM-only reminder for the 2.8.6 ammoType-on-Reload change: weapons already loaded
 * before this fix have no ammoType recorded and won't show ammo modifiers until reloaded again.
 * Not a data migration — nothing to compute from ammo/maxAmmo counts — so this is independent
 * of DATA_MODEL_VERSION/migrateWorld().
 */
export async function notifyAmmoTypeReloadNeeded() {
    if (!game.user.isGM) return;
    if (game.settings.get('sla-industries', 'ammoReloadNoticeShown')) return;

    notify.warn('SLA.Notify.Migration.AmmoTypeReload', undefined, { permanent: true });

    await game.settings.set('sla-industries', 'ammoReloadNoticeShown', true);
}
