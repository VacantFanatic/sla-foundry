import { XPDialog } from '../../apps/xp-dialog.mjs';
import { promptSclOverride } from '../../apps/scl.mjs';
import { openLedger } from '../../apps/ledger-dialog.mjs';
import { SlaSimpleContentDialog } from '../../apps/sla-simple-dialog.mjs';
import { onItemCreate } from './actor-drops.mjs';
import { onReloadWeapon } from './reload.mjs';
import { useDrugItem } from './item-actions.mjs';
import { executeCombatLoadoutDamageRoll } from './weapon-gates.mjs';
import { clampHpValue } from './sheet-ux-pure.mjs';
import { buildSpeciesRemovalUpdates } from './sheet-actions-pure.mjs';
import { handleSheetRoll } from './sheet-rolls.mjs';
import { notify } from '../../helpers/notify.mjs';
import { nextCarryState } from '../../documents/derived/carry-state.mjs';

/** @param {import('../actor-sheet.mjs').SlaActorSheet} sheet */
export async function openActorImagePicker(sheet) {
    const Picker = foundry.applications.apps?.FilePicker ?? globalThis.FilePicker;
    if (!Picker) {
        notify.error('SLA.Notify.Common.FilePickerUnavailable');
        return;
    }
    const fp = new Picker({
        type: 'image',
        current: sheet.actor.img,
        callback: (path) => {
            if (path) void sheet.actor.update({ img: path });
        }
    });
    await fp.render(true);
}

/** @param {import('../actor-sheet.mjs').SlaActorSheet} sheet */
export async function confirmSheetAction(
    sheet,
    title,
    contentHtml,
    onConfirm,
    actionLabel = game.i18n.localize('SLA.Dialog.Confirm'),
    flavor = 'danger'
) {
    await new SlaSimpleContentDialog({
        title,
        contentHtml,
        width: 420,
        classes: ['sla-dialog', 'sla-sheet'],
        actionLabel,
        flavor,
        onConfirm: async () => {
            await onConfirm();
        }
    }).render(true);
}

/** @param {import('../actor-sheet.mjs').SlaActorSheet} sheet */
export async function handleSheetClick(sheet, event) {
    const t = event.target;
    if (!(t instanceof Element)) return;

    if (t.closest('[data-scl-edit]')) {
        event.preventDefault();
        await promptSclOverride(sheet.actor);
        return;
    }

    const woundSlot = t.closest('.sla-wound-diagram__slot[data-wound]');
    if (woundSlot) {
        event.preventDefault();
        // Not `isEditable`: that is false for an owner on a "play" sheet. Ownership is what the update needs.
        if (!sheet.actor.isOwner) return;
        const key = woundSlot.dataset.wound;
        const current = sheet.actor.system.wounds?.[key] ?? false;
        try {
            await sheet.actor.update({ [`system.wounds.${key}`]: !current });
        } catch (error) {
            console.error('SLA Industries | Error updating wound:', error);
        }
        return;
    }

    const cond = t.closest('.condition-toggle');
    if (cond) {
        event.preventDefault();
        if (cond.classList.contains('condition-automatic') || !sheet.actor.isOwner) return;
        const conditionId = cond.dataset.condition;
        if (conditionId) await sheet.actor.toggleStatusEffect(conditionId);
        return;
    }

    const damageRoll = t.closest('.item-roll-damage');
    if (damageRoll) {
        event.preventDefault();
        await executeCombatLoadoutDamageRoll(sheet, damageRoll);
        return;
    }

    const rollable = t.closest('.item-rollable') || t.closest('.rollable');
    if (rollable) {
        event.preventDefault();
        await handleSheetRoll(sheet, event, rollable);
        return;
    }

    const comp = t.closest('.open-compendium');
    if (comp) {
        event.preventDefault();
        let compendiumId = comp.dataset.compendium;
        if (compendiumId === 'sla-industries.packages') {
            const configured = (game.settings.get('sla-industries', 'packagesCompendiumId') ?? '').trim();
            if (configured) compendiumId = configured;
        }
        const pack = game.packs.get(compendiumId);
        if (pack) {
            pack.render(true);
        } else {
            notify.warn('SLA.Notification.PackagesCompendiumNotConfigured');
        }
        return;
    }

    const dataEdit = t.closest('[data-edit]');
    if (dataEdit instanceof HTMLElement && sheet.isEditable && dataEdit.dataset.edit === 'img') {
        event.preventDefault();
        event.stopPropagation();
        await openActorImagePicker(sheet);
        return;
    }

    const itemToggle = t.closest('.item-toggle');
    if (itemToggle && sheet.actor.isOwner) {
        event.preventDefault();
        const li = itemToggle.closest('.item');
        const item = li?.dataset.itemId ? sheet.actor.items.get(li.dataset.itemId) : null;
        if (!item) return;
        if (item.type === 'drug') await item.toggleActive();
        else await item.setCarryState(nextCarryState(item.system.carryState));
        return;
    }

    // Leave an item behind (Owned: no encumbrance, not on the character).
    const itemStash = t.closest('.item-stash');
    if (itemStash && sheet.actor.isOwner) {
        event.preventDefault();
        const li = itemStash.closest('.item');
        const item = li?.dataset.itemId ? sheet.actor.items.get(li.dataset.itemId) : null;
        if (item) await item.setCarryState('owned');
        return;
    }

    const ledgerBtn = t.closest('.ledger-button');
    if (ledgerBtn && sheet.actor.isOwner) {
        event.preventDefault();
        openLedger(sheet.actor);
        return;
    }

    const xpBtn = t.closest('.xp-button');
    if (xpBtn && sheet.actor.isOwner) {
        event.preventDefault();
        await XPDialog.create(sheet.actor);
        return;
    }

    if (!sheet.isEditable) return;

    const drugBtn = t.closest('.item-use-drug');
    if (drugBtn) {
        event.preventDefault();
        const li = drugBtn.closest('.item');
        const itemId = li?.dataset.itemId;
        const item = itemId ? sheet.actor.items.get(itemId) : null;
        if (!item || item.type !== 'drug') return;
        await useDrugItem(sheet, item);
        return;
    }

    const toxicantBtn = t.closest('.item-use-toxicant');
    if (toxicantBtn) {
        event.preventDefault();
        const li = toxicantBtn.closest('.item');
        const itemId = li?.dataset.itemId;
        const item = itemId ? sheet.actor.items.get(itemId) : null;
        if (!item || item.type !== 'toxicant') return;
        await item.rollInfectionTest();
        return;
    }

    const effToggle = t.closest('.sla-effect-toggle');
    if (effToggle && sheet.actor.isOwner) {
        event.preventDefault();
        const id = effToggle.dataset.effectId;
        const effect = id ? sheet.actor.effects.get(id) : null;
        if (effect) await effect.update({ disabled: !effect.disabled });
        sheet.render(false);
        return;
    }
    const effEdit = t.closest('.sla-effect-edit');
    if (effEdit && sheet.actor.isOwner) {
        event.preventDefault();
        const id = effEdit.dataset.effectId;
        const effect = id ? sheet.actor.effects.get(id) : null;
        effect?.sheet?.render(true);
        return;
    }
    const effDel = t.closest('.sla-effect-delete');
    if (effDel && sheet.actor.isOwner) {
        event.preventDefault();
        const id = effDel.dataset.effectId;
        const effect = id ? sheet.actor.effects.get(id) : null;
        if (!effect) return;
        // Like deleting an item or removing a species: an effect can carry stat bonuses, so ask first
        await confirmSheetAction(
            sheet,
            game.i18n.localize('SLA.Dialog.Title.RemoveEffect'),
            `<p>${game.i18n.format('SLA.Dialog.Body.RemoveEffect', { name: foundry.utils.escapeHTML(effect.name) })}</p>`,
            async () => {
                await effect.delete();
                sheet.render(false);
            },
            game.i18n.localize('SLA.Dialog.Remove')
        );
        return;
    }
    const effAdd = t.closest('.sla-effect-create');
    if (effAdd && sheet.actor.isOwner && sheet.isEditable) {
        event.preventDefault();
        await sheet.actor.createEmbeddedDocuments('ActiveEffect', [
            {
                name: game.i18n.localize('DOCUMENT.ActiveEffect'),
                img: 'icons/svg/aura.svg',
                disabled: false
            }
        ]);
        sheet.render(false);
        return;
    }

    const chipSpecies = t.closest('.chip-delete[data-type="species"]');
    if (chipSpecies) {
        event.preventDefault();
        event.stopPropagation();
        const speciesItem = sheet.actor.items.find((i) => i.type === 'species');
        if (!speciesItem) return;
        const speciesSkillCount = sheet.actor.items.filter((i) => i.getFlag('sla-industries', 'fromSpecies')).length;
        await confirmSheetAction(
            sheet,
            game.i18n.localize('SLA.Dialog.Title.RemoveSpecies'),
            `<p>${game.i18n.format('SLA.Dialog.Body.RemoveSpecies', {
                name: foundry.utils.escapeHTML(speciesItem.name),
                count: speciesSkillCount
            })}</p>`,
            async () => {
                const skillsToDelete = sheet.actor.items
                    .filter((i) => i.getFlag('sla-industries', 'fromSpecies'))
                    .map((i) => i.id);
                await sheet.actor.deleteEmbeddedDocuments('Item', [speciesItem.id, ...skillsToDelete], {
                    render: false
                });
                await sheet.actor.update(buildSpeciesRemovalUpdates());
            },
            game.i18n.localize('SLA.Dialog.Remove')
        );
        return;
    }

    const chipPackage = t.closest('.chip-delete[data-type="package"]');
    if (chipPackage) {
        event.preventDefault();
        event.stopPropagation();
        const packageItem = sheet.actor.items.find((i) => i.type === 'package');
        if (!packageItem) return;
        const packageSkillCount = sheet.actor.items.filter((i) => i.getFlag('sla-industries', 'fromPackage')).length;
        await confirmSheetAction(
            sheet,
            game.i18n.localize('SLA.Dialog.Title.RemovePackage'),
            `<p>${game.i18n.format('SLA.Dialog.Body.RemovePackage', {
                name: foundry.utils.escapeHTML(packageItem.name),
                count: packageSkillCount
            })}</p>`,
            async () => {
                const skillsToDelete = sheet.actor.items
                    .filter((i) => i.getFlag('sla-industries', 'fromPackage'))
                    .map((i) => i.id);
                await sheet.actor.deleteEmbeddedDocuments('Item', [packageItem.id, ...skillsToDelete], {
                    render: false
                });
                await sheet.actor.update({ 'system.bio.package': '' });
            },
            game.i18n.localize('SLA.Dialog.Remove')
        );
        return;
    }

    const itemEdit = t.closest('.item-edit');
    if (itemEdit) {
        event.preventDefault();
        const li = itemEdit.closest('.item');
        const item = li?.dataset.itemId ? sheet.actor.items.get(li.dataset.itemId) : null;
        if (item) item.sheet.render(true);
        return;
    }

    const itemDelete = t.closest('.item-delete');
    if (itemDelete) {
        event.preventDefault();
        const li = itemDelete.closest('.item');
        const item = li?.dataset.itemId ? sheet.actor.items.get(li.dataset.itemId) : null;
        if (item) {
            await confirmSheetAction(
                sheet,
                game.i18n.format('SLA.Dialog.Title.DeleteItem', { name: item.name }),
                `<p>${game.i18n.format('SLA.Dialog.Body.DeleteItem', { name: foundry.utils.escapeHTML(item.name) })}</p>`,
                async () => {
                    await item.delete();
                    sheet.render(false);
                },
                game.i18n.localize('SLA.Dialog.Delete')
            );
        }
        return;
    }

    const itemReload = t.closest('.item-reload');
    if (itemReload) {
        await onReloadWeapon(sheet, event, itemReload);
        return;
    }

    const itemCreate = t.closest('.item-create');
    if (itemCreate) {
        await onItemCreate(sheet, event, itemCreate);
        return;
    }
}

/** @param {import('../actor-sheet.mjs').SlaActorSheet} sheet */
export async function handleSheetChange(sheet, event) {
    const root = event.currentTarget;
    if (!(root instanceof HTMLElement)) return;

    const el = event.target instanceof Element ? event.target : null;
    if (!el) return;

    const inlineInput = el.closest('.inline-edit');
    if (inlineInput) {
        if (!sheet.isEditable) return;
        event.preventDefault();
        const input = inlineInput;
        const row = input.closest('.item');
        const itemId = input.dataset.itemId || row?.dataset.itemId;
        if (!itemId) return;
        const item = sheet.actor.items.get(itemId);
        const field = input.dataset.field;
        if (item && field) await item.update({ [field]: Number(input.value) });
        return;
    }

    const hpInput = el.closest('input[name="system.hp.value"]');
    if (hpInput instanceof HTMLInputElement) {
        const max = sheet.actor.system.hp?.max ?? 0;
        const clamped = clampHpValue(hpInput.value, max);
        if (String(clamped) !== hpInput.value) {
            hpInput.value = String(clamped);
        }
        return;
    }
}
