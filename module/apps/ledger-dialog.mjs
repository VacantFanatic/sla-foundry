/**
 * Money ledger window, one per character (like the XP dialog). The GM manages the ledger (add, edit, delete, undo);
 * the owning player tracks purchases (log a purchase, see where the money went). Conversion is a small pop-up.
 */
import {
    addEarning,
    adjust,
    convertCurrency,
    hasDebtCleared,
    isAutoPayOn,
    logPurchase,
    payDebt,
    removeEntry,
    reverseEntry,
    setAutoPay,
    updateEntry
} from './money-ledger.mjs';
import {
    MONEY_CATEGORIES,
    MONEY_LEDGER_TYPES,
    canReverse,
    creditEquivalent,
    filterEntries,
    spendingByCategory
} from '../helpers/money-ledger-pure.mjs';
import { notify } from '../helpers/notify.mjs';

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Entry types a GM can create by hand. */
const GM_CREATE_TYPES = ['earning', 'purchase', 'debt-payment', 'adjustment'];

/** Open the ledger for a character (GM or owner). Exposed as `game.sla.openLedger`. */
export function openLedger(actorOrUuid) {
    const actor = typeof actorOrUuid === 'string' ? fromUuidSync(actorOrUuid) : actorOrUuid;
    if (actor?.type !== 'character' || !actor.isOwner) {
        notify.warn('SLA.Ledger.NotOwner');
        return null;
    }
    return SlaLedgerDialog.show(actor);
}

/** GM scene-control entry: pick a character, then open its ledger. */
export async function pickLedgerCharacter() {
    if (!game.user.isGM) {
        notify.warn('SLA.Ledger.GmOnly');
        return null;
    }
    const chars = game.actors.filter((a) => a.type === 'character');
    if (!chars.length) return null;
    const options = chars.map((a) => `<option value="${a.id}">${foundry.utils.escapeHTML(a.name)}</option>`).join('');
    const id = await DialogV2.prompt({
        window: { title: t('SLA.Ledger.Title'), icon: 'fa-solid fa-coins' },
        content: `<label>${t('SLA.Ledger.Character')} <select name="actorId">${options}</select></label>`,
        ok: { label: t('SLA.Ledger.Open'), callback: (event, button) => button.form.elements.actorId.value },
        rejectClose: false
    });
    return id ? openLedger(game.actors.get(id)) : null;
}

/** Small pop-up to convert between unis and credits (10 unis = 1 credit). */
export async function openConvertDialog(actor) {
    const result = await DialogV2.prompt({
        window: { title: t('SLA.Ledger.ConvertTitle'), icon: 'fa-solid fa-right-left' },
        content: `<p>${t('SLA.Ledger.ConvertHint')}</p>
            <div class="form-group"><label>${t('SLA.Ledger.ConvertFrom')}
                <select name="from"><option value="unis">${t('SLA.Ledger.Currency.unis')} → ${t('SLA.Ledger.Currency.credits')}</option>
                <option value="credits">${t('SLA.Ledger.Currency.credits')} → ${t('SLA.Ledger.Currency.unis')}</option></select></label></div>
            <div class="form-group"><label>${t('SLA.Ledger.Amount')} <input type="number" name="amount" min="0" step="any" value="0" /></label></div>`,
        ok: {
            label: t('SLA.Ledger.Convert'),
            callback: (event, button) => ({
                from: button.form.elements.from.value,
                amount: Number(button.form.elements.amount.value)
            })
        },
        rejectClose: false
    });
    if (result && result.amount > 0) await convertCurrency(actor, result);
}

export class SlaLedgerDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    /** @type {Map<string, SlaLedgerDialog>} */
    static #open = new Map();

    static PARTS = {
        body: {
            template: 'systems/sla-industries/templates/dialogs/ledger-dialog.hbs',
            scrollable: ['.xp-dialog-body']
        }
    };

    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
        super.DEFAULT_OPTIONS,
        {
            tag: 'div',
            classes: ['sla-dialog-window', 'dialog', 'xp-dialog-window', 'flavor-resource', 'sla-ledger-dialog'],
            window: { title: 'SLA.Ledger.Title', icon: 'fa-solid fa-coins', resizable: true },
            position: { width: 680, height: 'auto' },
            actions: {
                addEntry: SlaLedgerDialog.#addEntry,
                logPurchase: SlaLedgerDialog.#logPurchase,
                convert: SlaLedgerDialog.#convert,
                editRow: SlaLedgerDialog.#editRow,
                saveRow: SlaLedgerDialog.#saveRow,
                cancelRow: SlaLedgerDialog.#cancelRow,
                deleteRow: SlaLedgerDialog.#deleteRow,
                undoRow: SlaLedgerDialog.#undoRow,
                toggleAutoPay: SlaLedgerDialog.#toggleAutoPay,
                close: SlaLedgerDialog.#close
            }
        },
        { inplace: false }
    );

    #actor;
    #editId = null;
    #filter = null;
    #hook = null;

    constructor(actor, options = {}) {
        super({ id: `sla-ledger-${actor.id}`, ...options });
        this.#actor = actor;
    }

    static show(actor) {
        let app = SlaLedgerDialog.#open.get(actor.id);
        if (!app) {
            app = new SlaLedgerDialog(actor);
            SlaLedgerDialog.#open.set(actor.id, app);
        }
        app.render({ force: true });
        return app;
    }

    get title() {
        return `${t('SLA.Ledger.Title')}: ${this.#actor.name}`;
    }

    get #isGM() {
        return game.user.isGM;
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const actor = this.#actor;
        const isGM = this.#isGM;
        // Players track purchases by default; the GM sees the whole ledger.
        const filterType = this.#filter ?? (isGM ? '' : 'purchase');
        const rows = filterEntries(actor.system.moneyLedger ?? [], { type: filterType }).map((e) => ({
            ...e,
            dateFormatted: new Date(e.timestamp).toLocaleDateString(),
            typeLabel: t(`SLA.Ledger.Type.${e.type}`),
            categoryLabel: MONEY_CATEGORIES.includes(e.category) ? t(`SLA.Ledger.Category.${e.category}`) : e.category,
            creditEquivalent: creditEquivalent(e.amount, e.currency),
            positive: e.amount > 0,
            negative: e.amount < 0,
            canReverse: canReverse(e),
            editing: e.id === this.#editId,
            amountLocked: e.type === 'reversal' || Boolean(e.reversedBy),
            isUnis: e.currency === 'unis'
        }));
        const categories = MONEY_CATEGORIES.map((id) => ({ id, label: t(`SLA.Ledger.Category.${id}`) }));
        return Object.assign(context, {
            isGM,
            finance: actor.system.finance,
            autoPay: isAutoPayOn(),
            debtCleared: hasDebtCleared(actor),
            rows,
            categories,
            createTypes: GM_CREATE_TYPES.map((id) => ({ id, label: t(`SLA.Ledger.Type.${id}`) })),
            filterTypes: MONEY_LEDGER_TYPES.map((id) => ({
                id,
                label: t(`SLA.Ledger.Type.${id}`),
                selected: id === filterType
            })),
            spending: spendingByCategory(actor.system.moneyLedger).map((s) => ({
                label: t(`SLA.Ledger.Category.${s.category}`),
                total: s.total
            })),
            hasSpending: (actor.system.moneyLedger ?? []).some((e) => e.type === 'purchase' && !e.reversedBy)
        });
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        this.element.querySelector('[name="ledgerFilter"]')?.addEventListener('change', (ev) => {
            this.#filter = ev.currentTarget.value;
            this.render();
        });
        if (!this.#hook) {
            this.#hook = Hooks.on('updateActor', (actor) => {
                if (actor.id === this.#actor.id && this.rendered) this.render();
            });
        }
    }

    async _onClose(options) {
        if (this.#hook) Hooks.off('updateActor', this.#hook);
        this.#hook = null;
        SlaLedgerDialog.#open.delete(this.#actor.id);
        return super._onClose?.(options);
    }

    #field(name, scope = this.element) {
        return scope.querySelector(`[name="${name}"]`)?.value ?? '';
    }

    static async #addEntry() {
        const type = this.#field('newType');
        const data = {
            amount: Number(this.#field('newAmount')),
            currency: this.#field('newCurrency'),
            description: this.#field('newDescription'),
            category: this.#field('newCategory')
        };
        if (!Number.isFinite(data.amount) || data.amount === 0) return;
        if (type === 'earning') await addEarning(this.#actor, data);
        else if (type === 'adjustment') await adjust(this.#actor, data);
        else if (type === 'purchase') await logPurchase(this.#actor, { ...data, amount: Math.abs(data.amount) });
        else if (type === 'debt-payment') await payDebt(this.#actor, data);
    }

    static async #logPurchase() {
        const amount = Number(this.#field('purchaseAmount'));
        if (!(amount > 0)) return;
        await logPurchase(this.#actor, {
            amount,
            currency: this.#field('purchaseCurrency'),
            category: this.#field('purchaseCategory'),
            description: this.#field('purchaseNote')
        });
    }

    static async #convert() {
        await openConvertDialog(this.#actor);
    }

    static #editRow(event, target) {
        this.#editId = target.dataset.entryId;
        this.render();
    }

    static #cancelRow() {
        this.#editId = null;
        this.render();
    }

    static async #saveRow(event, target) {
        const row = target.closest('tr');
        const id = target.dataset.entryId;
        const original = (this.#actor.system.moneyLedger ?? []).find((e) => e.id === id);
        const patch = {
            description: this.#field('editDescription', row),
            category: this.#field('editCategory', row)
        };
        if (row.querySelector('[name="editAmount"]')) {
            patch.amount = Number(this.#field('editAmount', row));
            patch.currency = this.#field('editCurrency', row);
        }
        if (original && patch.amount !== undefined && !Number.isFinite(patch.amount)) return;
        this.#editId = null;
        await updateEntry(this.#actor, id, patch);
        this.render();
    }

    static async #deleteRow(event, target) {
        const ok = await DialogV2.confirm({
            window: { title: t('SLA.Ledger.DeleteTitle'), icon: 'fa-solid fa-trash' },
            content: `<p>${t('SLA.Ledger.DeleteConfirm')}</p>`,
            rejectClose: false
        });
        if (ok) await removeEntry(this.#actor, target.dataset.entryId);
    }

    static async #undoRow(event, target) {
        await reverseEntry(this.#actor, target.dataset.entryId);
    }

    static async #toggleAutoPay() {
        await setAutoPay(!isAutoPayOn());
        this.render();
    }

    static #close() {
        this.close();
    }
}
