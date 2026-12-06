import { CARRY_STATES, resolveCarryState } from '../documents/derived/carry-state.mjs';
import { TRAIT_TYPES, normalizeTraitType } from '../documents/derived/trait-points.mjs';

/**
 * Owned / Carried / Equipped; `equipped` below is kept in step with it (see carry-state.mjs). It has no stored
 * default on purpose: a document saved before the field existed keeps deriving it from `equipped` (see
 * `prepareBaseData`), which an initial value would overwrite with "carried".
 */
const carryStateField = () =>
    new foundry.data.fields.StringField({
        required: false,
        nullable: false,
        initial: undefined,
        choices: [...CARRY_STATES],
        blank: false
    });

export class SlaItemData extends foundry.abstract.TypeDataModel {
    prepareBaseData() {
        super.prepareBaseData();
        this.carryState = resolveCarryState(this);
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            weight: new fields.NumberField({ initial: 0, min: 0 }),
            price: new fields.NumberField({ initial: 0, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            carryState: carryStateField(),
            equipped: new fields.BooleanField({ initial: false }),
            typeNote: new fields.StringField({ initial: '' }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaExplosiveData extends foundry.abstract.TypeDataModel {
    prepareBaseData() {
        super.prepareBaseData();
        this.carryState = resolveCarryState(this);
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            damage: new fields.StringField({ initial: '1d10' }),
            minDamage: new fields.StringField({ initial: '0' }),
            ad: new fields.NumberField({ initial: 0 }),
            blastRadiusInner: new fields.NumberField({ initial: 0 }),
            blastRadiusOuter: new fields.NumberField({ initial: 5 }),
            skill: new fields.StringField({ initial: 'Throw' }),
            weight: new fields.NumberField({ initial: 1, min: 0 }),
            price: new fields.NumberField({ initial: 15, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            carryState: carryStateField(),
            equipped: new fields.BooleanField({ initial: false }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaMagazineData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            weight: new fields.NumberField({ initial: 0.5, min: 0 }),
            price: new fields.NumberField({ initial: 10, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            ammoType: new fields.StringField({ initial: 'standard' }),
            // Optional override for odd-size clips; 0 = use the linked weapon's clip size (maxAmmo)
            ammoCapacity: new fields.NumberField({ initial: 0, min: 0, integer: true }),
            linkedWeapon: new fields.StringField(),
            description: new fields.HTMLField()
        };
    }
}

export class SlaSkillData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            rank: new fields.StringField({ initial: '0' }),
            stat: new fields.StringField({ initial: 'dex' }),
            xpCost: new fields.NumberField({ initial: 0, min: 0 }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaTraitData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            rank: new fields.StringField({ initial: '0' }),
            type: new fields.StringField({ initial: 'advantage', choices: TRAIT_TYPES }),
            // Gain (Disadvantage) or Cost (Advantage) per rank; total = points x rank
            points: new fields.NumberField({ initial: 0, min: 0 }),
            xpCost: new fields.NumberField({ initial: 0 }),
            description: new fields.HTMLField()
        };
    }

    /** Free-text legacy types become advantage/disadvantage in memory (persisted by the v7 migration). */
    static migrateData(source) {
        if ('type' in source) source.type = normalizeTraitType(source.type);
        return super.migrateData(source);
    }
}

export class SlaWeaponData extends foundry.abstract.TypeDataModel {
    prepareBaseData() {
        super.prepareBaseData();
        this.carryState = resolveCarryState(this);
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            damage: new fields.StringField({ initial: '1d10' }),
            minDamage: new fields.StringField({ initial: '0' }),
            ad: new fields.NumberField({ initial: 0 }),
            attackType: new fields.StringField({ initial: 'melee' }),
            firingModes: new fields.SchemaField({
                single: new fields.SchemaField({
                    label: new fields.StringField({ initial: 'Single' }),
                    active: new fields.BooleanField({ initial: true }),
                    rounds: new fields.NumberField({ initial: 1 }),
                    recoil: new fields.NumberField({ initial: 0 })
                }),
                burst: new fields.SchemaField({
                    label: new fields.StringField({ initial: 'Burst' }),
                    active: new fields.BooleanField({ initial: false }),
                    rounds: new fields.NumberField({ initial: 3 }),
                    recoil: new fields.NumberField({ initial: 0 })
                }),
                auto: new fields.SchemaField({
                    label: new fields.StringField({ initial: 'Full-Auto' }),
                    active: new fields.BooleanField({ initial: false }),
                    rounds: new fields.NumberField({ initial: 10 }),
                    recoil: new fields.NumberField({ initial: 0 })
                }),
                suppressive: new fields.SchemaField({
                    label: new fields.StringField({ initial: 'Suppressive' }),
                    active: new fields.BooleanField({ initial: false }),
                    rounds: new fields.NumberField({ initial: 20 }),
                    recoil: new fields.NumberField({ initial: 0 })
                })
            }),
            range: new fields.StringField({ initial: '10m' }),
            maxAmmo: new fields.NumberField({ initial: 10, integer: true }),
            ammo: new fields.NumberField({ initial: 10, integer: true }),
            // Size of the clip currently loaded (set by Reload); 0 = use maxAmmo, the weapon's own clip size
            loadedCapacity: new fields.NumberField({ initial: 0, min: 0, integer: true }),
            skill: new fields.StringField(),
            weight: new fields.NumberField({ initial: 1, min: 0 }),
            price: new fields.NumberField({ initial: 100, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            carryState: carryStateField(),
            equipped: new fields.BooleanField({ initial: false }),
            // Hands needed to wield it: 1 (one-handed) or 2 (two-handed). Natural weapons use none.
            hands: new fields.NumberField({ initial: 1, min: 1, max: 2, integer: true }),
            natural: new fields.BooleanField({ initial: false }),
            powersuitAttack: new fields.BooleanField({ initial: false }),
            attackPenalty: new fields.NumberField({ initial: 0 }),
            adFromStrMinus: new fields.NumberField({ initial: 0, min: 0 }),
            description: new fields.HTMLField(),
            ammoType: new fields.StringField()
        };
    }
}

export class SlaArmorData extends foundry.abstract.TypeDataModel {
    prepareBaseData() {
        super.prepareBaseData();
        this.carryState = resolveCarryState(this);
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            pv: new fields.NumberField({ initial: 0 }),
            resistance: new fields.SchemaField({
                value: new fields.NumberField({ initial: 10 }),
                max: new fields.NumberField({ initial: 10 })
            }),
            weight: new fields.NumberField({ initial: 2, min: 0 }),
            price: new fields.NumberField({ initial: 200, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            carryState: carryStateField(),
            equipped: new fields.BooleanField({ initial: false }),
            description: new fields.HTMLField(),
            powered: new fields.BooleanField({ initial: false }),
            powersuit: new fields.BooleanField({ initial: false }),
            dexCap: new fields.NumberField({ initial: 0, min: 0 }),
            initBonus: new fields.NumberField({ initial: 0 }),
            mods: new fields.SchemaField({
                str: new fields.NumberField({ initial: 0 }),
                dex: new fields.NumberField({ initial: 0 }),
                move: new fields.SchemaField({
                    closing: new fields.NumberField({ initial: 0 }),
                    rushing: new fields.NumberField({ initial: 0 })
                })
            }),
            isShield: new fields.BooleanField({ initial: false }),
            pvMelee: new fields.NumberField({ initial: 0, min: 0 }),
            pvRanged: new fields.NumberField({ initial: 0, min: 0 })
        };
    }
}

export class SlaEbbFormulaData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            cost: new fields.NumberField({ initial: 1, min: 0 }),
            formulaRating: new fields.NumberField({ initial: 7 }),
            discipline: new fields.StringField(),
            description: new fields.HTMLField(),
            formulaShape: new fields.StringField({ initial: 'ranged' }),
            damage: new fields.StringField(),
            minDamage: new fields.StringField(),
            ad: new fields.NumberField({ initial: 0 }),
            rof: new fields.StringField(),
            recoil: new fields.StringField(),
            range: new fields.StringField(),
            blastRadiusInner: new fields.NumberField({ initial: 0 }),
            blastRadiusOuter: new fields.NumberField({ initial: 5 }),
            ebbTarget: new fields.StringField({ initial: 'enemy' }),
            ebbEffect: new fields.StringField({ initial: 'damage' }),
            /** Heal formulas only: `and` = heal + clear wounds together; `or` = heal roll vs wound button. */
            ebbHealWoundMode: new fields.StringField({ initial: 'and' }),
            removeWounds: new fields.NumberField({ initial: 0, min: 0, max: 6, integer: true })
        };
    }
}

export class SlaDisciplineData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            rank: new fields.StringField({ initial: '0' }),
            cost: new fields.NumberField({ initial: 0, min: 0 }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaDrugData extends foundry.abstract.TypeDataModel {
    prepareBaseData() {
        super.prepareBaseData();
        this.carryState = resolveCarryState(this);
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            price: new fields.NumberField({ initial: 50, min: 0 }),
            priceCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            weight: new fields.NumberField({ initial: 0.1, min: 0 }),
            quantity: new fields.NumberField({ initial: 1, min: 0, integer: true }),
            carryState: carryStateField(),
            equipped: new fields.BooleanField({ initial: false }),
            active: new fields.BooleanField({ initial: false }),
            addiction: new fields.NumberField({ initial: 10 }),
            addictionDose: new fields.StringField(),
            detoxEffects: new fields.StringField(),
            duration: new fields.StringField(),
            healHp: new fields.NumberField({ initial: 0, min: 0, integer: true }),
            healWounds: new fields.NumberField({ initial: 0, min: 0, max: 6, integer: true }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaToxicantData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            infectionRating: new fields.NumberField({ initial: 10, min: 0, integer: true }),
            vector: new fields.StringField(),
            progression: new fields.StringField(),
            treatment: new fields.StringField(),
            treatmentRating: new fields.NumberField({ initial: 10, min: 0, integer: true }),
            description: new fields.HTMLField()
        };
    }
}

export class SlaSpeciesData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            hp: new fields.NumberField({ initial: 10 }),
            luck: new fields.SchemaField({
                initial: new fields.NumberField({ initial: 0 }),
                max: new fields.NumberField({ initial: 0 })
            }),
            flux: new fields.SchemaField({
                initial: new fields.NumberField({ initial: 0 }),
                max: new fields.NumberField({ initial: 0 })
            }),
            move: new fields.SchemaField({
                closing: new fields.NumberField({ initial: 0 }),
                rushing: new fields.NumberField({ initial: 0 })
            }),
            stats: new fields.SchemaField({
                str: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                }),
                dex: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                }),
                know: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                }),
                conc: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                }),
                cha: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                }),
                cool: new fields.SchemaField({
                    min: new fields.NumberField({ initial: 1 }),
                    max: new fields.NumberField({ initial: 10 })
                })
            }),
            skills: new fields.ArrayField(
                new fields.SchemaField({
                    name: new fields.StringField({ required: true }),
                    rank: new fields.StringField({ initial: '1' }),
                    img: new fields.StringField(),
                    stat: new fields.StringField({ initial: 'dex' })
                })
            ),
            description: new fields.HTMLField()
        };
    }
}

export class SlaPackageData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            requirements: new fields.SchemaField({
                str: new fields.NumberField({ initial: 0 }),
                dex: new fields.NumberField({ initial: 0 }),
                know: new fields.NumberField({ initial: 0 }),
                conc: new fields.NumberField({ initial: 0 }),
                cha: new fields.NumberField({ initial: 0 }),
                cool: new fields.NumberField({ initial: 0 })
            }),
            skills: new fields.ArrayField(
                new fields.SchemaField({
                    name: new fields.StringField({ required: true }),
                    rank: new fields.StringField({ initial: '1' }),
                    img: new fields.StringField()
                })
            ),
            description: new fields.HTMLField()
        };
    }
}

export class SlaBlueprintNewsData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            authorisation: new fields.StringField({ initial: '' }),
            trainingPackage: new fields.StringField({ initial: '' }),
            colourCode: new fields.StringField({
                initial: '',
                blank: true,
                choices: {
                    blue: 'SLA.ItemSheet.BlueprintNews.Colour.Blue',
                    white: 'SLA.ItemSheet.BlueprintNews.Colour.White',
                    yellow: 'SLA.ItemSheet.BlueprintNews.Colour.Yellow',
                    green: 'SLA.ItemSheet.BlueprintNews.Colour.Green',
                    red: 'SLA.ItemSheet.BlueprintNews.Colour.Red',
                    grey: 'SLA.ItemSheet.BlueprintNews.Colour.Grey',
                    jade: 'SLA.ItemSheet.BlueprintNews.Colour.Jade',
                    orange: 'SLA.ItemSheet.BlueprintNews.Colour.Orange',
                    black: 'SLA.ItemSheet.BlueprintNews.Colour.Black',
                    silver: 'SLA.ItemSheet.BlueprintNews.Colour.Silver',
                    platinum: 'SLA.ItemSheet.BlueprintNews.Colour.Platinum'
                }
            }),
            stationAnalysis: new fields.BooleanField({ initial: false }),
            thirdEyeNews: new fields.BooleanField({ initial: false }),
            creditsReward: new fields.StringField({ initial: '' }),
            reward: new fields.NumberField({ initial: 0, min: 0 }),
            payoutCurrency: new fields.StringField({ initial: 'credits', choices: ['credits', 'unis'] }),
            completed: new fields.BooleanField({ initial: false }),
            sclIncrease: new fields.StringField({ initial: '' }),
            // SCL awarded on payout, in tenths (2 = SCL 0.2). Seeded from `sclIncrease` by migration.
            sclAward: new fields.NumberField({ initial: 0, min: 0, integer: true }),
            rating: new fields.NumberField({ initial: 0, integer: true }),
            description: new fields.HTMLField()
        };
    }
}
