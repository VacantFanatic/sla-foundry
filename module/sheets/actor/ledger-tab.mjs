/**
 * Character sheet Ledger tab: context for the template and the form handlers (log purchase, convert, filter).
 * The tab is only rendered for the actor's owners (which includes the GM).
 */
import { hasDebtCleared, isAutoPayOn, logPurchase, convertCurrency } from '../../apps/money-ledger.mjs';
import { ledgerRows } from '../../apps/gm-ledger.mjs';
import { MONEY_CATEGORIES, MONEY_LEDGER_TYPES } from '../../helpers/money-ledger-pure.mjs';

const t = (k) => game.i18n.localize(k);

/** @returns {object|null} Template context, or null when this user may not see the ledger. */
export function prepareLedgerContext(sheet) {
    const actor = sheet.actor;
    if (actor.type !== 'character' || !actor.isOwner) return null;
    const filterType = sheet.ledgerFilter ?? '';
    return {
        finance: actor.system.finance,
        autoPay: isAutoPayOn(),
        debtCleared: hasDebtCleared(actor),
        filterType,
        rows: ledgerRows(actor, { type: filterType }),
        categories: MONEY_CATEGORIES.map((id) => ({ id, label: t(`SLA.Ledger.Category.${id}`) })),
        types: MONEY_LEDGER_TYPES.map((id) => ({ id, label: t(`SLA.Ledger.Type.${id}`), selected: id === filterType }))
    };
}

/** Wire the Ledger tab controls. Called from the sheet's `_onRender`. */
export function bindLedgerTab(sheet, root, signal) {
    const tab = root.querySelector('.sla-ledger-tab');
    if (!tab) return;
    const val = (name) => tab.querySelector(`[name="${name}"]`)?.value ?? '';
    tab.querySelector('[name="ledgerFilter"]')?.addEventListener(
        'change',
        (ev) => {
            sheet.ledgerFilter = ev.currentTarget.value;
            sheet.render();
        },
        { signal }
    );
    tab.querySelector('[data-ledger-action="purchase"]')?.addEventListener(
        'click',
        async () => {
            const amount = Number(val('amount'));
            if (!(amount > 0)) return;
            await logPurchase(sheet.actor, {
                amount,
                currency: val('currency'),
                category: val('category'),
                description: val('description')
            });
        },
        { signal }
    );
    tab.querySelector('[data-ledger-action="convert"]')?.addEventListener(
        'click',
        async () => {
            const amount = Number(val('convertAmount'));
            if (!(amount > 0)) return;
            await convertCurrency(sheet.actor, { from: val('convertFrom'), amount });
        },
        { signal }
    );
}
