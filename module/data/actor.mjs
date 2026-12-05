/**
 * Core stats: `value` is the sheet base (what the player edits). Active Effects should target `bonus`
 * (mode Add, e.g. -2) so temporary modifiers do not overwrite or appear to change the base input.
 */
function slaCoreStat(fields) {
    return new fields.SchemaField({
        value: new fields.NumberField({ initial: 1, integer: true }),
        bonus: new fields.NumberField({ initial: 0, integer: true })
    });
}

export class SlaCharacterData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            // Hands available for wielding weapons (issue #485); the equip hand limit uses it.
            hands: new fields.NumberField({ initial: 2, min: 0, max: 8, integer: true }),
            biography: new fields.HTMLField(),
            appearance: new fields.HTMLField(),
            notes: new fields.HTMLField(),
            bio: new fields.SchemaField({
                species: new fields.StringField(),
                package: new fields.StringField(),
                squad: new fields.StringField(),
                scl: new fields.StringField(),
                ladAccount: new fields.BooleanField()
            }),
            finance: new fields.SchemaField({
                credits: new fields.NumberField({ initial: 0, min: 0 }),
                unis: new fields.NumberField({ initial: 0, min: 0 }),
                lad: new fields.NumberField({ initial: 0, min: 0 }),
                debt: new fields.NumberField({ initial: 0, min: 0 })
            }),
            ratings: new fields.SchemaField({
                body: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true })
                }),
                brains: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true })
                }),
                bravado: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true })
                })
            }),
            stats: new fields.SchemaField({
                str: slaCoreStat(fields),
                dex: slaCoreStat(fields),
                know: slaCoreStat(fields),
                conc: slaCoreStat(fields),
                cha: slaCoreStat(fields),
                cool: slaCoreStat(fields),
                init: new fields.SchemaField({ value: new fields.NumberField({ initial: 0, integer: true }) }),
                luck: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true }),
                    max: new fields.NumberField({ initial: 0, integer: true })
                }),
                flux: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true }),
                    max: new fields.NumberField({ initial: 0, integer: true })
                })
            }),
            // Persistent modifier applied to every roll (skill, stat, weapon, explosive, Ebb). Active Effects
            // should target `bonus` (mode Add) so a standing penalty/bonus doesn't require re-entering it per roll.
            rollModifier: new fields.SchemaField({
                bonus: new fields.NumberField({ initial: 0, integer: true })
            }),
            move: new fields.SchemaField({
                closing: new fields.NumberField({ initial: 0, min: 0 }),
                rushing: new fields.NumberField({ initial: 0, min: 0 })
            }),
            // `max` is fully derived (species base + STR total) each render; Active Effects
            // should target `bonus` (mode Add, e.g. a flat +5 HP trait) so a standing bonus
            // survives the recompute instead of being overwritten by it.
            hp: new fields.SchemaField({
                value: new fields.NumberField({ initial: 10, integer: true }),
                max: new fields.NumberField({ initial: 10, integer: true }),
                bonus: new fields.NumberField({ initial: 0, integer: true })
            }),
            xp: new fields.SchemaField({
                value: new fields.NumberField({ initial: 0, min: 0, integer: true })
            }),
            xpLedger: new fields.ArrayField(
                new fields.SchemaField({
                    timestamp: new fields.NumberField({ initial: 0 }),
                    type: new fields.StringField(), // "add", "remove", "stat", "skill", "discipline"
                    description: new fields.StringField(),
                    xpChange: new fields.NumberField({ initial: 0 }), // positive for add/spend, negative for removal
                    creditChange: new fields.NumberField({ initial: 0 }), // positive for add/spend, negative for removal
                    details: new fields.ObjectField({ required: false }) // Additional context (stat name, skill name, etc.)
                }),
                { initial: [] }
            ),
            moneyLedger: new fields.ArrayField(
                new fields.SchemaField({
                    id: new fields.StringField(),
                    timestamp: new fields.NumberField({ initial: 0 }),
                    type: new fields.StringField(), // earning, purchase, debt-payment, adjustment, reversal, convert
                    currency: new fields.StringField({ initial: 'credits' }), // credits | unis
                    amount: new fields.NumberField({ initial: 0 }), // signed, in `currency`
                    category: new fields.StringField(),
                    description: new fields.StringField(),
                    sourceUuid: new fields.StringField(),
                    balanceAfter: new fields.NumberField({ initial: 0 }),
                    reversedBy: new fields.StringField()
                }),
                { initial: [] }
            ),
            encumbrance: new fields.SchemaField({
                value: new fields.NumberField({ initial: 0, min: 0 }),
                max: new fields.NumberField({ initial: 10, min: 0 })
            }),
            wounds: new fields.SchemaField({
                head: new fields.BooleanField({ initial: false }),
                lArm: new fields.BooleanField({ initial: false }),
                rArm: new fields.BooleanField({ initial: false }),
                torso: new fields.BooleanField({ initial: false }),
                lLeg: new fields.BooleanField({ initial: false }),
                rLeg: new fields.BooleanField({ initial: false }),
                conditions: new fields.StringField(),
                penalty: new fields.NumberField({ initial: 0 }),
                damageReduction: new fields.NumberField({ initial: 0 })
            }),
            conditions: new fields.SchemaField({
                bleeding: new fields.BooleanField({ initial: false }),
                burning: new fields.BooleanField({ initial: false }),
                prone: new fields.BooleanField({ initial: false }),
                stunned: new fields.BooleanField({ initial: false }),
                immobile: new fields.BooleanField({ initial: false }),
                critical: new fields.BooleanField({ initial: false }),
                dead: new fields.BooleanField({ initial: false })
            }),
            armor: new fields.SchemaField({
                pv: new fields.NumberField({ initial: 0 }),
                resist: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: false }),
                    max: new fields.NumberField({ initial: 0, integer: false })
                })
            })
        };
    }
}

export class SlaNPCData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            // Vendor / loot piles (Item Piles) keep their money here; NPCs have no ledger.
            finance: new fields.SchemaField({
                credits: new fields.NumberField({ initial: 0, min: 0 }),
                unis: new fields.NumberField({ initial: 0, min: 0 })
            }),
            biography: new fields.HTMLField(),
            notes: new fields.HTMLField(),
            bio: new fields.SchemaField({
                species: new fields.StringField(),
                scl: new fields.StringField()
            }),
            stats: new fields.SchemaField({
                str: slaCoreStat(fields),
                dex: slaCoreStat(fields),
                know: slaCoreStat(fields),
                conc: slaCoreStat(fields),
                cha: slaCoreStat(fields),
                cool: slaCoreStat(fields),
                init: new fields.SchemaField({ value: new fields.NumberField({ initial: 0, integer: true }) }),
                luck: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true }),
                    max: new fields.NumberField({ initial: 0, integer: true })
                }),
                flux: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true }),
                    max: new fields.NumberField({ initial: 0, integer: true })
                })
            }),
            // Lets a GM grant a specific NPC/Threat Ebb-style powers (discipline/formula items, the Ebb
            // tab) without an Ebonite species check, and rename the FLUX resource per-actor for reskins
            // (e.g. Shi'an "Flow") — see resolveEbbResourceLabel (module/helpers/ebb-resource-label.mjs).
            ebb: new fields.SchemaField({
                enabled: new fields.BooleanField({ initial: false }),
                resourceLabel: new fields.StringField({ initial: '' })
            }),
            // Persistent modifier applied to every roll (skill, stat, weapon, explosive, Ebb). Active Effects
            // should target `bonus` (mode Add) so a standing penalty/bonus doesn't require re-entering it per roll.
            rollModifier: new fields.SchemaField({
                bonus: new fields.NumberField({ initial: 0, integer: true })
            }),
            // `max` is GM-authored and preserved as-is (see resolveDerivedHpMax); Active Effects
            // should target `bonus` (mode Add) to add a standing bonus on top of it.
            hp: new fields.SchemaField({
                value: new fields.NumberField({ initial: 10, integer: true }),
                max: new fields.NumberField({ initial: 10, integer: true }),
                bonus: new fields.NumberField({ initial: 0, integer: true })
            }),
            wounds: new fields.SchemaField({
                head: new fields.BooleanField({ initial: false }),
                lArm: new fields.BooleanField({ initial: false }),
                rArm: new fields.BooleanField({ initial: false }),
                torso: new fields.BooleanField({ initial: false }),
                lLeg: new fields.BooleanField({ initial: false }),
                rLeg: new fields.BooleanField({ initial: false }),
                penalty: new fields.NumberField({ initial: 0 }),
                damageReduction: new fields.NumberField({ initial: 0 })
            }),
            conditions: new fields.SchemaField({
                bleeding: new fields.BooleanField({ initial: false }),
                burning: new fields.BooleanField({ initial: false }),
                prone: new fields.BooleanField({ initial: false }),
                stunned: new fields.BooleanField({ initial: false }),
                immobile: new fields.BooleanField({ initial: false }),
                critical: new fields.BooleanField({ initial: false }),
                dead: new fields.BooleanField({ initial: false })
            }),
            armor: new fields.SchemaField({
                pv: new fields.NumberField({ initial: 0 }),
                resist: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: false }),
                    max: new fields.NumberField({ initial: 0, integer: false })
                })
            }),
            move: new fields.SchemaField({
                closing: new fields.NumberField({ initial: 0, min: 0 }),
                rushing: new fields.NumberField({ initial: 0, min: 0 })
            })
        };
    }
}

export class SlaVehicleData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            biography: new fields.HTMLField(),
            appearance: new fields.HTMLField(),
            notes: new fields.HTMLField(),
            skill: new fields.StringField({ initial: '' }),
            dimensions: new fields.SchemaField({
                length: new fields.StringField({ initial: '' }),
                width: new fields.StringField({ initial: '' }),
                height: new fields.StringField({ initial: '' })
            }),
            capacity: new fields.StringField({ initial: '' }),
            mountedWeaponsIgnoreSkillReq: new fields.BooleanField({ initial: true }),
            providesCombatCover: new fields.BooleanField({ initial: true }),
            hp: new fields.SchemaField({
                value: new fields.NumberField({ initial: 10, integer: true }),
                max: new fields.NumberField({ initial: 10, integer: true })
            }),
            armor: new fields.SchemaField({
                pv: new fields.NumberField({ initial: 0 }),
                resist: new fields.SchemaField({
                    value: new fields.NumberField({ initial: 0, integer: true }),
                    max: new fields.NumberField({ initial: 0, integer: true })
                })
            }),
            move: new fields.SchemaField({
                value: new fields.NumberField({ initial: 0, min: 0, integer: true })
            })
        };
    }
}
