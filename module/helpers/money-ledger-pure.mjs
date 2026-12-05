/**
 * Money ledger logic (pure: no Foundry runtime needed).
 *
 * Amounts are signed in the entry's own currency: positive adds to that balance, negative subtracts.
 * `debt-payment` lines also reduce `finance.debt` by their absolute amount.
 */

export const UNIS_PER_CREDIT = 10;
export const DEFAULT_DEBT_PERCENT_PER_RANK = 10;

export const CURRENCIES = Object.freeze(['credits', 'unis']);
export const MONEY_LEDGER_TYPES = Object.freeze([
    'earning',
    'purchase',
    'debt-payment',
    'adjustment',
    'reversal',
    'convert'
]);
export const MONEY_CATEGORIES = Object.freeze(['skills', 'gear', 'lifestyle', 'lad', 'other']);

/** Round to 2 decimals so 10% of 75 stays tidy. */
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);

/** @param {string} c */
export function normalizeCurrency(c) {
    return c === 'unis' ? 'unis' : 'credits';
}

/** Credit equivalent of an amount (unis divided by 10). */
export function creditEquivalent(amount, currency) {
    return normalizeCurrency(currency) === 'unis' ? round2(num(amount) / UNIS_PER_CREDIT) : round2(num(amount));
}

/** Parse the Debt trait rank (a String on the item) to a whole number >= 0. */
export function parseDebtRank(rank) {
    const n = Number.parseInt(String(rank ?? '').trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Repayment fraction for a Debt rank: rank 1 = 10%, 2 = 20%, 3 = 30% with the default percentage. */
export function debtRepaymentRate(rank, percentPerRank = DEFAULT_DEBT_PERCENT_PER_RANK) {
    const pct = Number.isFinite(Number(percentPerRank)) ? Math.max(0, Number(percentPerRank)) : 0;
    return (parseDebtRank(rank) * pct) / 100;
}

/** Leading plain number of a free-text reward ("75c" -> 75, "1000c upwards" -> 1000); 0 when not numeric. */
export function parseRewardText(text) {
    const m = String(text ?? '')
        .trim()
        .match(/^(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : 0;
}

function entry(ctx, fields) {
    return {
        id: ctx?.id?.() ?? '',
        timestamp: ctx?.now ?? 0,
        type: fields.type,
        currency: normalizeCurrency(fields.currency),
        amount: round2(fields.amount),
        category: fields.category ?? '',
        description: fields.description ?? '',
        sourceUuid: fields.sourceUuid ?? '',
        balanceAfter: 0,
        reversedBy: ''
    };
}

/**
 * Lines for an earning. Credits earnings are subject to Debt repayment when auto-pay is on and the character has
 * the Debt trait; unis earnings are cash and are deposited in full.
 * @returns {object[]}
 */
export function planEarning({
    amount,
    currency = 'credits',
    description = '',
    sourceUuid = '',
    category = '',
    debtRank = 0,
    debt = 0,
    autoPay = true,
    percentPerRank = DEFAULT_DEBT_PERCENT_PER_RANK,
    ctx
}) {
    const cur = normalizeCurrency(currency);
    const gross = round2(Math.max(0, num(amount)));
    if (gross <= 0) return [];
    const lines = [entry(ctx, { type: 'earning', currency: cur, amount: gross, category, description, sourceUuid })];
    if (cur === 'credits' && autoPay) {
        const owed = Math.max(0, num(debt));
        const due = round2(gross * debtRepaymentRate(debtRank, percentPerRank));
        const repay = Math.min(due, owed);
        if (repay > 0) {
            lines.push(
                entry(ctx, {
                    type: 'debt-payment',
                    currency: 'credits',
                    amount: -repay,
                    category: 'debt',
                    description,
                    sourceUuid
                })
            );
        }
    }
    return lines;
}

/** A manual "pay debt" line (reduces credits and debt, capped at both). */
export function planDebtPayment({ amount, credits = 0, debt = 0, description = '', ctx }) {
    const pay = round2(Math.min(Math.max(0, num(amount)), Math.max(0, num(debt)), Math.max(0, num(credits))));
    if (pay <= 0) return [];
    return [entry(ctx, { type: 'debt-payment', currency: 'credits', amount: -pay, category: 'debt', description })];
}

/** Convert between currencies at 10 unis = 1 credit. `amount` is in the source currency. */
export function planConvert({ from = 'unis', amount, description = '', ctx }) {
    const src = normalizeCurrency(from);
    const out = round2(Math.max(0, num(amount)));
    if (out <= 0) return [];
    const dst = src === 'unis' ? 'credits' : 'unis';
    const inAmt = src === 'unis' ? round2(out / UNIS_PER_CREDIT) : round2(out * UNIS_PER_CREDIT);
    return [
        entry(ctx, { type: 'convert', currency: src, amount: -out, description }),
        entry(ctx, { type: 'convert', currency: dst, amount: inAmt, description })
    ];
}

/**
 * Pay a priced cost. Uses the matching currency first; a shortfall is taken from the other currency at 10 unis =
 * 1 credit, rounded up to the next whole credit, with the conversion as its own lines.
 * @returns {{ok: boolean, entries: object[], reason?: string}}
 */
export function planPurchase({
    cost,
    currency = 'credits',
    credits = 0,
    unis = 0,
    category = 'gear',
    description = '',
    sourceUuid = '',
    ctx
}) {
    const cur = normalizeCurrency(currency);
    const price = round2(Math.max(0, num(cost)));
    if (price <= 0) return { ok: true, entries: [] };
    const have = cur === 'credits' ? num(credits) : num(unis);
    const other = cur === 'credits' ? num(unis) : num(credits);
    const entries = [];
    let shortfall = round2(Math.max(0, price - have));
    if (shortfall > 0) {
        // Shortfall in `cur`; convert enough of the other currency to cover it.
        let sourceNeeded; // in the other currency
        let gained; // in `cur`
        if (cur === 'unis') {
            const creditsToConvert = Math.ceil(shortfall / UNIS_PER_CREDIT);
            sourceNeeded = creditsToConvert;
            gained = creditsToConvert * UNIS_PER_CREDIT;
        } else {
            const unisToConvert = Math.ceil(shortfall) * UNIS_PER_CREDIT;
            sourceNeeded = unisToConvert;
            gained = unisToConvert / UNIS_PER_CREDIT;
        }
        if (sourceNeeded > other) return { ok: false, entries: [], reason: 'insufficient' };
        const otherCur = cur === 'credits' ? 'unis' : 'credits';
        entries.push(
            entry(ctx, {
                type: 'convert',
                currency: otherCur,
                amount: -sourceNeeded,
                description: 'Automatic conversion'
            }),
            entry(ctx, { type: 'convert', currency: cur, amount: gained, description: 'Automatic conversion' })
        );
    }
    entries.push(entry(ctx, { type: 'purchase', currency: cur, amount: -price, category, description, sourceUuid }));
    return { ok: true, entries };
}

/** A reversal line that undoes `original` (opposite amount, same currency). */
export function planReversal(original, ctx) {
    if (!original || original.type === 'reversal' || original.reversedBy) return null;
    const line = entry(ctx, {
        type: 'reversal',
        currency: original.currency,
        amount: -num(original.amount),
        category: original.category,
        description: `Reversal: ${original.description ?? ''}`.trim(),
        sourceUuid: original.id ?? ''
    });
    return line;
}

/**
 * Apply entries to balances in order, filling `balanceAfter`. `debt-payment` entries (and their reversals)
 * move `debt` too. Balances never go below 0 (matching the schema minimum).
 * @returns {{credits: number, unis: number, debt: number, entries: object[]}}
 */
export function applyEntries({ credits = 0, unis = 0, debt = 0 }, entries) {
    const bal = { credits: num(credits), unis: num(unis) };
    let owed = num(debt);
    const out = entries.map((e) => {
        const cur = normalizeCurrency(e.currency);
        bal[cur] = Math.max(0, round2(bal[cur] + num(e.amount)));
        // A debt-payment (amount < 0) lowers debt; reversing it (amount > 0, category kept as 'debt') raises it back.
        if (e.type === 'debt-payment' || (e.type === 'reversal' && e.category === 'debt')) {
            owed = Math.max(0, round2(owed + num(e.amount)));
        }
        return { ...e, balanceAfter: bal[cur] };
    });
    return { credits: bal.credits, unis: bal.unis, debt: owed, entries: out };
}

/**
 * Ledger line for a balance change made outside the ledger (Item Piles, a macro): a drop is a purchase, a
 * rise an adjustment (never an earning, so it cannot trigger debt repayment).
 */
export function entryForExternalChange({ currency, before, after, description = '', ctx }) {
    const delta = round2(num(after) - num(before));
    if (delta === 0) return null;
    return entry(ctx, {
        type: delta < 0 ? 'purchase' : 'adjustment',
        currency,
        amount: delta,
        category: delta < 0 ? 'gear' : '',
        description
    });
}

/** Filter history by type and/or currency; newest first. */
export function filterEntries(entries, { type = '', currency = '' } = {}) {
    return [...(entries ?? [])]
        .filter((e) => (!type || e.type === type) && (!currency || e.currency === currency))
        .sort((a, b) => num(b.timestamp) - num(a.timestamp));
}

/**
 * Append `lines` to a ledger and compute the new balances in one step. Reversal lines mark the entry they undo
 * (`sourceUuid` holds the original entry id) with `reversedBy`.
 * @param {{credits?: number, unis?: number, debt?: number, ledger?: object[]}} state
 * @param {object[]} lines
 * @returns {{credits: number, unis: number, debt: number, ledger: object[]}}
 */
export function commitLines(state, lines) {
    const applied = applyEntries(state, lines);
    const marks = new Map(
        applied.entries.filter((e) => e.type === 'reversal' && e.sourceUuid).map((e) => [e.sourceUuid, e.id])
    );
    const existing = (state.ledger ?? []).map((e) => (marks.has(e.id) ? { ...e, reversedBy: marks.get(e.id) } : e));
    return {
        credits: applied.credits,
        unis: applied.unis,
        debt: applied.debt,
        ledger: [...existing, ...applied.entries]
    };
}

/** Whether a ledger line may be reversed: not a reversal itself and not already reversed. */
export function canReverse(e) {
    return Boolean(e) && e.type !== 'reversal' && !e.reversedBy;
}

/** The Debt trait is still on the character but nothing is owed: show a "remove the trait" message (never auto-removed). */
export function isDebtCleared({ debtRank = 0, debt = 0 }) {
    return parseDebtRank(debtRank) > 0 && num(debt) <= 0;
}

const isDebtLine = (e) => e.type === 'debt-payment' || (e.type === 'reversal' && e.category === 'debt');

/**
 * Re-derive balances after the ledger was edited by hand. Balances may have started above zero before the ledger
 * existed, so this applies the *difference* between the old and new ledger to the current balances (the opening
 * balance stays implicit), then rebuilds every `balanceAfter` from it.
 * @returns {{credits: number, unis: number, debt: number, ledger: object[]}}
 */
export function recomputeLedger({ credits = 0, unis = 0, debt = 0 }, oldLedger, newLedger) {
    const sums = (list) => {
        const s = { credits: 0, unis: 0, debt: 0 };
        for (const e of list) {
            s[normalizeCurrency(e.currency)] += num(e.amount);
            if (isDebtLine(e)) s.debt += num(e.amount);
        }
        return s;
    };
    const before = sums(oldLedger);
    const after = sums(newLedger);
    const next = {
        credits: Math.max(0, round2(num(credits) + after.credits - before.credits)),
        unis: Math.max(0, round2(num(unis) + after.unis - before.unis)),
        debt: Math.max(0, round2(num(debt) + after.debt - before.debt))
    };
    const running = {
        credits: round2(num(credits) - before.credits),
        unis: round2(num(unis) - before.unis)
    };
    const ledger = newLedger.map((e) => {
        const cur = normalizeCurrency(e.currency);
        running[cur] = round2(running[cur] + num(e.amount));
        return { ...e, balanceAfter: Math.max(0, running[cur]) };
    });
    return { ...next, ledger };
}

/**
 * Delete a line. Its reversal goes with it (a reversal without its original would double-count), and deleting a
 * reversal frees the original to be undone again.
 */
export function deleteEntry(state, id) {
    const old = state.ledger ?? [];
    const target = old.find((e) => e.id === id);
    if (!target) return null;
    const drop = new Set([id]);
    if (target.reversedBy) drop.add(target.reversedBy);
    const next = old
        .filter((e) => !drop.has(e.id))
        .map((e) => (target.type === 'reversal' && e.id === target.sourceUuid ? { ...e, reversedBy: '' } : e));
    return recomputeLedger(state, old, next);
}

/** Fields a GM may edit by hand. Amounts of undone or reversal lines are locked (the pair must stay equal). */
export function editEntry(state, id, patch) {
    const old = state.ledger ?? [];
    const target = old.find((e) => e.id === id);
    if (!target) return null;
    const amountLocked = target.type === 'reversal' || Boolean(target.reversedBy);
    const next = old.map((e) => {
        if (e.id !== id) return e;
        const edited = { ...e };
        if (patch.description !== undefined) edited.description = String(patch.description);
        if (patch.category !== undefined) edited.category = String(patch.category);
        if (!amountLocked) {
            if (patch.currency !== undefined) edited.currency = normalizeCurrency(patch.currency);
            if (patch.amount !== undefined && Number.isFinite(Number(patch.amount))) {
                edited.amount = round2(Number(patch.amount));
            }
        }
        return edited;
    });
    return recomputeLedger(state, old, next);
}

/** Spending per category, in credit equivalents (unis count a tenth), for the player's "where did it go" view. */
export function spendingByCategory(entries) {
    const totals = new Map();
    for (const e of entries ?? []) {
        if (e.type !== 'purchase' || e.reversedBy) continue;
        const cat = MONEY_CATEGORIES.includes(e.category) ? e.category : 'other';
        totals.set(cat, round2((totals.get(cat) ?? 0) + creditEquivalent(Math.abs(num(e.amount)), e.currency)));
    }
    return MONEY_CATEGORIES.filter((c) => totals.has(c)).map((category) => ({ category, total: totals.get(category) }));
}

/**
 * Characters offered in the BPN payout dialog: every character, sorted by name, with the ones that belong to a
 * player (owner permission or assigned as a user's character) pre-selected. Listing only owned characters left the
 * GM with nobody to pay in worlds where players are assigned a character but hold no explicit owner permission.
 * @param {{id: string, name: string, hasPlayerOwner?: boolean, isAssigned?: boolean}[]} characters
 */
export function payoutCandidates(characters) {
    return [...(characters ?? [])]
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .map((c) => ({ id: c.id, name: c.name, selected: Boolean(c.hasPlayerOwner || c.isAssigned) }));
}

/** What a BPN pays: its numeric reward, or the number printed in the card's reward text while that is still unset. */
export function effectiveReward(system) {
    const set = Number(system?.reward);
    return Number.isFinite(set) && set > 0 ? set : parseRewardText(system?.creditsReward);
}
