/**
 * Decides whether the ready hook should run the world schema migration (no Foundry runtime).
 * Only the GM may run it: players cannot update unowned actors or world settings, so a player's
 * run throws. An unset stored schema counts as version 0.
 * @param {{ isGM: boolean, currentSchemaVersion: number | null | undefined, targetVersion: number }} args
 * @returns {boolean}
 */
export function shouldRunMigration({ isGM, currentSchemaVersion, targetVersion }) {
    if (!isGM) return false;
    const current = Number.isFinite(currentSchemaVersion) ? currentSchemaVersion : 0;
    return targetVersion > current;
}
