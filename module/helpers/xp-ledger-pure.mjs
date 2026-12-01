/**
 * XP ledger display helpers (pure: no Foundry runtime needed).
 */

/** Ledger entry types the XP dialog writes or the GM adjustment form records. */
export const XP_LEDGER_TYPES = Object.freeze(['stat', 'skill', 'discipline', 'add', 'remove']);

/**
 * The text shown for a ledger entry's type: the localized label when there is one, else the raw type (an entry
 * written by an older version or a macro still shows something).
 * @param {string} type
 * @param {(key: string) => string} localize Returns the key itself when there is no translation.
 * @returns {string}
 */
export function xpLedgerTypeLabel(type, localize) {
    const key = `SLA.XPDialog.Type.${type}`;
    const label = localize(key);
    return label && label !== key ? label : String(type ?? '');
}
