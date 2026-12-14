/**
 * Damage rules for a chat card rebuilt after a Luck reroll.
 *
 * Only attack cards (weapon, explosive and Ebb rolls, flagged `isWeapon` or `isEbb`) may show
 * damage. A plain skill check, including a combat skill such as Pistol rolled
 * outside an attack, never gains damage from its Margin of Success.
 *
 * @param {object} flags - The message's `flags.sla` data.
 * @param {number} mosDamageBonus - Damage bonus from the Margin of Success.
 * @returns {{ baseDmg: string, totalMod: number, formula: string }}
 */
export function resolveRerollDamage(flags, mosDamageBonus) {
    const isAttack = flags?.isWeapon === true || flags?.isEbb === true;
    if (!isAttack) return { baseDmg: '0', totalMod: 0, formula: '0' };

    const baseDmg = flags.damageBase || '0';
    const totalMod = (flags.damageMod || 0) + (mosDamageBonus || 0);

    let formula = baseDmg;
    if (totalMod !== 0) {
        if (baseDmg === '0' || baseDmg === '') formula = String(totalMod);
        else formula = `${baseDmg} ${totalMod > 0 ? '+' : ''} ${totalMod}`;
    }
    return { baseDmg, totalMod, formula };
}
