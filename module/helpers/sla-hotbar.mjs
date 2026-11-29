import { notify } from './notify.mjs';
/** @type {Promise<unknown> | null} */
let slaSheetClassesPromise = null;

function loadSlaSheetClasses() {
    slaSheetClassesPromise ??= Promise.all([
        import('../sheets/actor-sheet.mjs'),
        import('../sheets/actor-npc-sheet.mjs'),
        import('../sheets/actor-vehicle-sheet.mjs')
    ]);
    return slaSheetClassesPromise;
}

/** @type {Promise<unknown> | null} */
let reloadModulePromise = null;

/**
 * Dynamic import keeps this file's pure helpers (e.g. `actorItemMacroLabel`) unit-testable
 * without a Foundry runtime — `reload.mjs` pulls in `SlaSimpleContentDialog`, which touches
 * `foundry.applications.api` at module load time.
 */
function loadReloadModule() {
    reloadModulePromise ??= import('../sheets/actor/reload.mjs');
    return reloadModulePromise;
}

/**
 * Build an unrendered SLA sheet for `actor` so sheet-coupled roll/action helpers run without opening a window.
 * Used by hotbar macros and the GM Combat HUD.
 * Dynamic import avoids a circular dependency: actor-sheet → sla-hotbar → actor-npc-sheet → actor-sheet.
 * @param {Actor} actor
 */
export async function createEphemeralSlaSheet(actor) {
    const [{ SlaActorSheet }, { SlaNPCSheet }, { SlaVehicleSheet }] = await loadSlaSheetClasses();
    const SheetClass = actor.type === 'npc' ? SlaNPCSheet : actor.type === 'vehicle' ? SlaVehicleSheet : SlaActorSheet;
    const sheet = Object.create(SheetClass.prototype);
    // ActorSheetV2 exposes `actor` / `document` as getter-only; assignment throws — use own properties.
    Object.defineProperties(sheet, {
        document: { value: actor, writable: true, configurable: true, enumerable: true },
        actor: { value: actor, writable: true, configurable: true, enumerable: true },
        // The core getter reads `this.options`, which an unrendered sheet never initialised.
        isEditable: { get: () => actor.isOwner, configurable: true, enumerable: true },
        // Some action branches re-render the sheet after an update; there is nothing to render here.
        render: { value: () => undefined, writable: true, configurable: true }
    });
    return sheet;
}

/**
 * Core drag data for an item on an actor sheet uses a UUID like `Actor.<id>.Item.<id>`.
 * @param {string} [uuid]
 * @returns {boolean}
 */
function isActorEmbeddedItemUuid(uuid) {
    return typeof uuid === 'string' && uuid.startsWith('Actor.') && uuid.includes('.Item.');
}

/**
 * @param {object} data  Hotbar drop payload (from core drag data)
 * @returns {Promise<Item|null>}
 */
async function resolveItemFromHotbarData(data) {
    if (!data || data.type !== 'Item') return null;
    try {
        if (data.uuid) {
            const doc = await fromUuid(data.uuid);
            return doc instanceof Item ? doc : null;
        }
        const item = await Item.fromDropData(data);
        return item instanceof Item ? item : null;
    } catch (err) {
        console.warn('SLA Industries | hotbar item resolve failed:', err);
        return null;
    }
}

/**
 * Execute the same action as clicking the item roll control on the SLA actor sheet.
 * Invoked by hotbar macros (`game.sla.rollOwnedItem(uuid)`).
 * @param {string} itemUuid  Full UUID e.g. Actor.xxx.Item.yyy
 */
export async function rollOwnedItem(itemUuid) {
    if (!itemUuid || typeof itemUuid !== 'string') {
        notify.warn('SLA.Notify.Hotbar.InvalidItemMacro');
        return;
    }
    let item;
    try {
        item = await fromUuid(itemUuid);
    } catch {
        item = null;
    }
    if (!(item instanceof Item)) {
        notify.warn('SLA.Notify.Hotbar.ItemGone');
        return;
    }
    const actor = item.actor;
    if (!actor) {
        notify.warn('SLA.Notify.Hotbar.ItemNotOnActor');
        return;
    }
    if (!item.isOwner) {
        notify.warn('SLA.Notify.Hotbar.NotOwnItem');
        return;
    }
    const sheet = await createEphemeralSlaSheet(actor);
    await sheet.triggerItemRoll(item);
}

/**
 * Execute the same action as clicking a weapon's Reload button on the SLA actor sheet,
 * without requiring a rendered sheet. Invoked by macros/modules via `game.sla.reloadWeapon(uuid)`.
 *
 * When more than one magazine is linked to the weapon, this prompts with the same ammo-selection
 * dialog the sheet's Reload button uses — a Foundry Application renders as its own floating
 * window, so it doesn't need a sheet open. The returned promise resolves once the dialog closes,
 * whether by a confirmed choice or by cancelling/closing it.
 *
 * @param {string} weaponUuid  Full UUID e.g. Actor.xxx.Item.yyy
 * @returns {Promise<boolean>} Whether a magazine was found and consumed.
 */
export async function reloadWeapon(weaponUuid) {
    if (!weaponUuid || typeof weaponUuid !== 'string') {
        notify.warn('SLA.Notify.Hotbar.InvalidWeaponMacro');
        return false;
    }
    let weapon;
    try {
        weapon = await fromUuid(weaponUuid);
    } catch {
        weapon = null;
    }
    if (!(weapon instanceof Item)) {
        notify.warn('SLA.Notify.Hotbar.WeaponGone');
        return false;
    }
    const actor = weapon.actor;
    if (!actor) {
        notify.warn('SLA.Notify.Hotbar.WeaponNotOnActor');
        return false;
    }
    if (!weapon.isOwner) {
        notify.warn('SLA.Notify.Hotbar.NotOwnWeapon');
        return false;
    }
    if (weapon.type !== 'weapon') {
        notify.warn('SLA.Notify.Hotbar.NotWeapon');
        return false;
    }

    const { performReload, findLinkedMagazineCandidates, promptMagazineSelection } = await loadReloadModule();
    const candidates = findLinkedMagazineCandidates(actor, weapon);
    if (candidates.length === 0) {
        notify.warn('SLA.Notify.Hotbar.NoClips', { weapon: weapon.name });
        return false;
    }

    const sheet = await createEphemeralSlaSheet(actor);
    if (candidates.length > 1) {
        return promptMagazineSelection(sheet, weapon, candidates);
    }

    await performReload(sheet, weapon, candidates[0]);
    return true;
}

/** Item types whose sheet row renders the `.item-toggle` equip control. */
const EQUIPPABLE_ITEM_TYPES = new Set(['item', 'weapon', 'armor']);

/**
 * Execute the same action as clicking an item's equip/holster toggle on the SLA actor sheet,
 * without requiring a rendered sheet. Invoked by macros/modules via
 * `game.sla.toggleItemEquipped(uuid)`.
 *
 * @param {string} itemUuid  Full UUID e.g. Actor.xxx.Item.yyy
 * @returns {Promise<boolean|undefined>} The item's new equipped state, or `undefined` if the
 *   toggle could not be performed (see warnings).
 */
export async function toggleItemEquipped(itemUuid) {
    if (!itemUuid || typeof itemUuid !== 'string') {
        notify.warn('SLA.Notify.Hotbar.InvalidItemMacro');
        return;
    }
    let item;
    try {
        item = await fromUuid(itemUuid);
    } catch {
        item = null;
    }
    if (!(item instanceof Item)) {
        notify.warn('SLA.Notify.Hotbar.ItemGone');
        return;
    }
    const actor = item.actor;
    if (!actor) {
        notify.warn('SLA.Notify.Hotbar.ItemNotOnActor');
        return;
    }
    if (!item.isOwner) {
        notify.warn('SLA.Notify.Hotbar.NotOwnItem');
        return;
    }
    if (!EQUIPPABLE_ITEM_TYPES.has(item.type)) {
        notify.warn('SLA.Notify.Hotbar.CannotEquip', { item: item.name });
        return;
    }

    return item.setEquipped(!item.system.equipped);
}

/**
 * @param {Item} item
 */
export function actorItemMacroLabel(item) {
    const t = item.actor?.type;
    if (t === 'character') return 'Operative';
    if (t === 'npc') return 'Threat';
    if (t === 'vehicle') return 'Vehicle';
    return 'Actor';
}

/**
 * @returns {number|null} First empty slot index (1-based), or null if full.
 */
function findFirstEmptyHotbarSlot() {
    const hb = game.user.hotbar ?? {};
    for (let i = 1; i <= 50; i++) {
        const id = hb[i] ?? hb[String(i)];
        if (!id) return i;
    }
    return null;
}

/**
 * Create or reuse the script macro that rolls / uses this embedded item.
 * @param {Item} item
 * @returns {Promise<Macro|null>}
 */
export async function getOrCreateSlaItemRollMacro(item) {
    if (!item?.actor) {
        notify.warn('SLA.Notify.Hotbar.NotOnActor');
        return null;
    }
    if (!item.isOwner) {
        notify.warn('SLA.Notify.Hotbar.NoMacroForUnowned');
        return null;
    }

    const macroName = `${actorItemMacroLabel(item)}: ${item.name}`.slice(0, 200);
    const command = `await game.sla.rollOwnedItem("${item.uuid}");`;

    const existing = game.macros.find((m) => m.getFlag('sla-industries', 'itemMacroUuid') === item.uuid && m.isOwner);

    return (
        existing ??
        (await Macro.create({
            name: macroName,
            type: 'script',
            img: item.img || 'icons/svg/item-bag.svg',
            command,
            scope: 'global',
            flags: { 'sla-industries': { itemMacroUuid: item.uuid } }
        }))
    );
}

/**
 * Add an actor-owned item to the first free hotbar slot (context menu / convenience).
 * @param {Item} item
 */
export async function addActorItemToHotbar(item) {
    const macro = await getOrCreateSlaItemRollMacro(item);
    if (!macro) return;

    const slot = findFirstEmptyHotbarSlot();
    if (slot === null) {
        notify.warn('SLA.Notify.Hotbar.Full');
        return;
    }

    await game.user.assignHotbarMacro(macro, slot);
    notify.info('SLA.Notify.Hotbar.Added', { item: item.name, slot });
}

/**
 * @param {object} data
 * @param {number} slot
 */
async function createSlaItemHotbarMacro(data, slot) {
    const item = await resolveItemFromHotbarData(data);
    if (!item?.actor) {
        notify.warn('SLA.Notify.Hotbar.ResolveFailed');
        return;
    }

    const macro = await getOrCreateSlaItemRollMacro(item);
    if (!macro) return;

    await game.user.assignHotbarMacro(macro, slot);
}

export function registerSlaHotbar() {
    Hooks.on('hotbarDrop', (_hotbar, data, slot) => {
        if (data?.type !== 'Item') return true;
        if (!isActorEmbeddedItemUuid(data.uuid)) return true;

        void createSlaItemHotbarMacro(data, slot);
        return false;
    });
}
