/**
 * GM money ledger window: add earnings, adjust balances, pay debt, convert currency and undo lines on any character.
 * Opened from the GM scene-control button (same pattern as the game clock).
 */
import {
    addEarning,
    adjust,
    convertCurrency,
    hasDebtCleared,
    isAutoPayOn,
    payDebt,
    reverseEntry,
    setAutoPay
} from './money-ledger.mjs';
import { MONEY_LEDGER_TYPES, canReverse, creditEquivalent, filterEntries } from '../helpers/money-ledger-pure.mjs';
import { notify } from '../helpers/notify.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/** Rows for the history table, newest first, with the label and credit equivalent resolved. */
export function ledgerRows(actor, filter = {}) {
    return filterEntries(actor?.system?.moneyLedger ?? [], filter).map((e) => ({
        ...e,
        date: new Date(e.timestamp).toLocaleString(),
        typeLabel: game.i18n.localize(`SLA.Ledger.Type.${e.type}`),
        creditEquivalent: creditEquivalent(e.amount, e.currency),
        positive: e.amount > 0,
        canReverse: canReverse(e)
    }));
}

export function openGmLedger() {
    if (!game.user?.isGM) {
        notify.warn('SLA.Ledger.GmOnly');
        return null;
    }
    return SlaGmLedger.show();
}

export class SlaGmLedger extends HandlebarsApplicationMixin(ApplicationV2) {
    /** @type {SlaGmLedger | null} */
    static #instance = null;

    static PARTS = { body: { template: 'systems/sla-industries/templates/dialogs/gm-ledger.hbs' } };

    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
        super.DEFAULT_OPTIONS,
        {
            id: 'sla-gm-ledger',
            tag: 'div',
            classes: ['sla-dialog-window', 'dialog', 'flavor-resource', 'sla-gm-ledger'],
            window: { title: 'SLA.Ledger.Title', icon: 'fa-solid fa-coins', resizable: true },
            position: { width: 640, height: 'auto' },
            actions: {
                addEarning: SlaGmLedger.#earning,
                adjust: SlaGmLedger.#adjust,
                payDebt: SlaGmLedger.#payDebt,
                convert: SlaGmLedger.#convert,
                reverse: SlaGmLedger.#reverse,
                toggleAutoPay: SlaGmLedger.#toggleAutoPay
            }
        },
        { inplace: false }
    );

    #actorId = null;
    #hook = null;

    static show() {
        SlaGmLedger.#instance ??= new SlaGmLedger();
        SlaGmLedger.#instance.render({ force: true });
        return SlaGmLedger.#instance;
    }

    get actor() {
        return game.actors.get(this.#actorId) ?? null;
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const characters = game.actors.filter((a) => a.type === 'character');
        if (!this.actor || this.actor.type !== 'character') this.#actorId = characters[0]?.id ?? null;
        const actor = this.actor;
        return Object.assign(context, {
            characters: characters.map((a) => ({ id: a.id, name: a.name, selected: a.id === this.#actorId })),
            hasActor: Boolean(actor),
            finance: actor?.system.finance ?? {},
            autoPay: isAutoPayOn(),
            debtCleared: actor ? hasDebtCleared(actor) : false,
            rows: ledgerRows(actor),
            types: MONEY_LEDGER_TYPES
        });
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        this.element.querySelector('[name="actorId"]')?.addEventListener('change', (ev) => {
            this.#actorId = ev.currentTarget.value;
            this.render();
        });
        if (!this.#hook) this.#hook = Hooks.on('updateActor', () => this.rendered && this.render());
    }

    async _onClose(options) {
        if (this.#hook) Hooks.off('updateActor', this.#hook);
        this.#hook = null;
        SlaGmLedger.#instance = null;
        return super._onClose?.(options);
    }

    #field(name) {
        return this.element.querySelector(`[name="${name}"]`)?.value ?? '';
    }

    static async #earning() {
        await addEarning(this.actor, {
            amount: Number(this.#field('amount')),
            currency: this.#field('currency'),
            description: this.#field('description')
        });
    }

    static async #adjust() {
        await adjust(this.actor, {
            amount: Number(this.#field('amount')),
            currency: this.#field('currency'),
            description: this.#field('description')
        });
    }

    static async #payDebt() {
        await payDebt(this.actor, { amount: Number(this.#field('amount')), description: this.#field('description') });
    }

    static async #convert() {
        await convertCurrency(this.actor, { from: this.#field('currency'), amount: Number(this.#field('amount')) });
    }

    static async #reverse(event, target) {
        await reverseEntry(this.actor, target.dataset.entryId);
    }

    static async #toggleAutoPay() {
        await setAutoPay(!isAutoPayOn());
        this.render();
    }
}
