/**
 * Money ledger API (Foundry glue over `helpers/money-ledger-pure.mjs`). The ledger is the only writer of
 * `system.finance.credits/unis/debt` for characters: every change appends `system.moneyLedger` lines in the same
 * update. Exposed on `game.sla` (see `.docs/api/ledger.md`).
 */
import { DEFAULT_SCL, advanceScl, normalizeScl } from '../helpers/scl-pure.mjs';
import { SCL_OPTION, isSclManual } from './scl.mjs';
import {
    DEFAULT_DEBT_PERCENT_PER_RANK,
    canReverse,
    commitLines,
    deleteEntry,
    editEntry,
    effectiveReward,
    entryForExternalChange,
    isDebtCleared,
    parseDebtRank,
    planConvert,
    planDebtPayment,
    planEarning,
    planPurchase,
    planReversal
} from '../helpers/money-ledger-pure.mjs';
import { notify } from '../helpers/notify.mjs';

const SOCKET_EVENT = 'system.sla-industries';
const SOCKET_ACTION = 'ledgerPlayerAction';
/** Update option that marks a write as coming from the ledger itself. */
export const LEDGER_OPTION = 'slaLedger';
/** Actions a player may relay for an actor they own. Reversals, earnings and adjustments are GM-only. */
const PLAYER_ACTIONS = new Set(['purchase', 'convert']);

const ctx = () => ({ now: Date.now(), id: () => foundry.utils.randomID() });

export const isAutoPayOn = () => game.settings.get('sla-industries', 'moneyDebtAutoPay') !== false;
const percentPerRank = () =>
    Number(game.settings.get('sla-industries', 'moneyDebtPercentPerRank') ?? DEFAULT_DEBT_PERCENT_PER_RANK);

/** True when the Debt trait is on the character but nothing is owed (the trait is removed by hand). */
export function hasDebtCleared(actor) {
    return isDebtCleared({ debtRank: getDebtRank(actor), debt: actor.system.finance?.debt ?? 0 });
}

/** Rank of the actor's Debt trait (0 when absent). */
export function getDebtRank(actor) {
    const trait = actor.items.find((i) => i.type === 'trait' && i.name.trim().toLowerCase() === 'debt');
    return parseDebtRank(trait?.system?.rank);
}

function stateOf(actor) {
    const f = actor.system.finance ?? {};
    return {
        credits: f.credits ?? 0,
        unis: f.unis ?? 0,
        debt: f.debt ?? 0,
        ledger: foundry.utils.deepClone(actor.system.moneyLedger ?? [])
    };
}

/** Update data that applies `lines` to the actor's balances and ledger. */
function ledgerUpdateData(actor, lines) {
    const next = commitLines(stateOf(actor), lines);
    return {
        'system.finance.credits': next.credits,
        'system.finance.unis': next.unis,
        'system.finance.debt': next.debt,
        'system.moneyLedger': next.ledger
    };
}

/** Append lines and write balances + ledger in one update. */
async function commit(actor, lines) {
    if (!lines.length) return null;
    const wasCleared = hasDebtCleared(actor);
    await actor.update(ledgerUpdateData(actor, lines), { [LEDGER_OPTION]: true });
    // Tell the table the moment the last of the debt is repaid; the trait itself is removed by hand.
    if (!wasCleared && hasDebtCleared(actor)) await announceDebtCleared(actor);
    return lines;
}

/**
 * Fields to merge into a caller's own `actor.update` so a credit spend (e.g. XP purchases) is ledgered in the same
 * write. The caller must pass `{ slaLedger: true }` as the update option. Returns `{}` when there is nothing to spend.
 */
export function buildCreditSpendUpdate(actor, { amount, category = 'skills', description = '' }) {
    const st = stateOf(actor);
    const plan = planPurchase({
        cost: amount,
        currency: 'credits',
        credits: st.credits,
        unis: 0,
        category,
        description,
        ctx: ctx()
    });
    return plan.ok && plan.entries.length ? ledgerUpdateData(actor, plan.entries) : {};
}

async function announceDebtCleared(actor) {
    const gmIds = game.users.filter((u) => u.isGM).map((u) => u.id);
    const owners = game.users.filter((u) => actor.testUserPermission(u, 'OWNER')).map((u) => u.id);
    await ChatMessage.create({
        whisper: [...new Set([...gmIds, ...owners])],
        content: `<p>${game.i18n.format('SLA.Ledger.DebtClearedChat', { name: foundry.utils.escapeHTML(actor.name) })}</p>`
    });
}

const requireGM = () => {
    if (game.user.isGM) return true;
    notify.warn('SLA.Ledger.GmOnly');
    return false;
};

/** Record an earning (GM only). Credits earnings repay Debt when auto-pay is on. */
export async function addEarning(
    actor,
    { amount, currency = 'credits', description = '', category = '', sourceUuid = '' }
) {
    if (!requireGM()) return null;
    const st = stateOf(actor);
    const lines = planEarning({
        amount,
        currency,
        description,
        category,
        sourceUuid,
        debtRank: getDebtRank(actor),
        debt: st.debt,
        autoPay: isAutoPayOn(),
        percentPerRank: percentPerRank(),
        ctx: ctx()
    });
    return commit(actor, lines);
}

/** A manual debt payment from credits (GM, or the owner via relay is not allowed). */
export async function payDebt(actor, { amount, description = '' }) {
    if (!requireGM()) return null;
    const st = stateOf(actor);
    return commit(actor, planDebtPayment({ amount, credits: st.credits, debt: st.debt, description, ctx: ctx() }));
}

/** GM-only signed adjustment of one balance. */
export async function adjust(actor, { amount, currency = 'credits', description = '' }) {
    if (!requireGM()) return null;
    const a = Number(amount);
    if (!Number.isFinite(a) || a === 0) return null;
    return commit(actor, [
        {
            ...planEarning({ amount: 1, currency, ctx: ctx() })[0],
            type: 'adjustment',
            amount: a,
            description,
            category: ''
        }
    ]);
}

async function purchaseNow(actor, { amount, currency, category, description, sourceUuid }) {
    const st = stateOf(actor);
    const plan = planPurchase({
        cost: amount,
        currency,
        credits: st.credits,
        unis: st.unis,
        category,
        description,
        sourceUuid,
        ctx: ctx()
    });
    if (!plan.ok) {
        notify.warn('SLA.Ledger.Insufficient');
        return null;
    }
    return commit(actor, plan.entries);
}

async function convertNow(actor, { from, amount }) {
    return commit(actor, planConvert({ from, amount, ctx: ctx() }));
}

/**
 * Log a purchase. The GM or the actor's owner may call it; a player's request is relayed to the active GM, who
 * re-checks ownership. Returns the lines written, or null when relayed/blocked.
 */
export async function logPurchase(actor, data) {
    return playerOrGm(actor, 'purchase', data, purchaseNow);
}

/** Convert between unis and credits at 10:1 (GM or owner). */
export async function convertCurrency(actor, data) {
    return playerOrGm(actor, 'convert', data, convertNow);
}

async function playerOrGm(actor, kind, data, fn) {
    if (game.user.isGM) return fn(actor, data);
    if (!actor.isOwner) {
        notify.warn('SLA.Ledger.NotOwner');
        return null;
    }
    if (!game.users.activeGM) {
        notify.warn('SLA.Ledger.NoGm');
        return null;
    }
    game.socket.emit(SOCKET_EVENT, { action: SOCKET_ACTION, kind, actorUuid: actor.uuid, data });
    return null;
}

/** Undo a line by appending a reversal (GM only). The original stays in the audit trail. */
export async function reverseEntry(actor, entryId) {
    if (!requireGM()) return null;
    const original = (actor.system.moneyLedger ?? []).find((e) => e.id === entryId);
    if (!canReverse(original)) {
        notify.warn('SLA.Ledger.CannotReverse');
        return null;
    }
    return commit(actor, [planReversal(original, ctx())]);
}

/** GM: edit a line's note, category, and (unless undone) amount or currency. Balances follow the change. */
export async function updateEntry(actor, entryId, patch) {
    if (!requireGM()) return null;
    const next = editEntry(stateOf(actor), entryId, patch);
    if (!next) return null;
    await writeState(actor, next);
    return next.ledger.find((e) => e.id === entryId);
}

/** GM: delete a line outright (its reversal goes with it). Prefer `reverseEntry` to keep the audit trail. */
export async function removeEntry(actor, entryId) {
    if (!requireGM()) return null;
    const next = deleteEntry(stateOf(actor), entryId);
    if (!next) return null;
    await writeState(actor, next);
    return true;
}

async function writeState(actor, next) {
    const wasCleared = hasDebtCleared(actor);
    await actor.update(
        {
            'system.finance.credits': next.credits,
            'system.finance.unis': next.unis,
            'system.finance.debt': next.debt,
            'system.moneyLedger': next.ledger
        },
        { [LEDGER_OPTION]: true }
    );
    if (!wasCleared && hasDebtCleared(actor)) await announceDebtCleared(actor);
}

/**
 * Mark a BPN completed and pay each selected character (GM only).
 * @param {Item} bpn
 * @param {{actor: Actor}[]} payees Everyone selected is paid the same `bpn.system.reward`.
 */
export async function completeBpn(bpn, payees) {
    if (!requireGM()) return null;
    const currency = bpn.system.payoutCurrency === 'unis' ? 'unis' : 'credits';
    const award = isSclManual() ? 0 : Number(bpn.system.sclAward) || 0;
    for (const { actor } of payees) {
        const before = actor.system.bio?.scl;
        const after = award > 0 ? advanceScl(before, award) : null;
        await addEarning(actor, {
            amount: effectiveReward(bpn.system),
            currency,
            description: after ? `${bpn.name} (SCL ${normalizeScl(before) ?? DEFAULT_SCL} → ${after})` : bpn.name,
            category: 'bpn',
            sourceUuid: bpn.uuid
        });
        if (after) await actor.update({ 'system.bio.scl': after }, { [SCL_OPTION]: true });
    }
    await bpn.update({ 'system.completed': true });
    return true;
}

export async function setAutoPay(value) {
    if (!requireGM()) return;
    await game.settings.set('sla-industries', 'moneyDebtAutoPay', Boolean(value));
}

/** Active-GM side of the player relay: only purchase/convert, and only for an actor the sender owns. */
async function handleSocket(data, senderId) {
    if (data?.action !== SOCKET_ACTION || !game.user.isActiveGM) return;
    if (!PLAYER_ACTIONS.has(data.kind) || typeof data.actorUuid !== 'string') return;
    try {
        const doc = await fromUuid(data.actorUuid);
        const actor = doc?.documentName === 'Token' ? doc.actor : doc;
        const sender = game.users.get(senderId);
        if (actor?.documentName !== 'Actor' || actor.type !== 'character' || !sender) return;
        if (!actor.testUserPermission(sender, 'OWNER')) return;
        const d = data.data ?? {};
        if (data.kind === 'purchase') {
            await purchaseNow(actor, {
                amount: Number(d.amount),
                currency: d.currency === 'unis' ? 'unis' : 'credits',
                category: String(d.category ?? 'other'),
                description: String(d.description ?? '').slice(0, 200),
                sourceUuid: ''
            });
        } else {
            await convertNow(actor, { from: d.from === 'credits' ? 'credits' : 'unis', amount: Number(d.amount) });
        }
    } catch (err) {
        console.error('SLA | Failed to apply relayed ledger action', err);
    }
}

/** Register the socket relay and the guard that keeps out-of-ledger balance changes (Item Piles, macros) audited. */
export function registerMoneyLedger() {
    game.socket.on(SOCKET_EVENT, handleSocket);
    Hooks.on('preUpdateActor', (actor, changes, options) => {
        if (options?.[LEDGER_OPTION] || actor.type !== 'character') return;
        if (foundry.utils.hasProperty(changes, 'system.moneyLedger')) return;
        const lines = [];
        for (const currency of ['credits', 'unis']) {
            const key = `system.finance.${currency}`;
            if (!foundry.utils.hasProperty(changes, key)) continue;
            const line = entryForExternalChange({
                currency,
                before: actor.system.finance?.[currency] ?? 0,
                after: foundry.utils.getProperty(changes, key),
                description: options?.slaLedgerNote ?? game.i18n.localize('SLA.Ledger.External'),
                ctx: ctx()
            });
            if (line) lines.push(line);
        }
        if (!lines.length) return;
        const next = commitLines(stateOf(actor), lines);
        foundry.utils.setProperty(changes, 'system.moneyLedger', next.ledger);
    });
}
