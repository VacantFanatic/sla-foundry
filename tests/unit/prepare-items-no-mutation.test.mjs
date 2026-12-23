import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

let prepareItems;

before(async () => {
    globalThis.CONFIG ??= { SLA: {} };
    globalThis.game ??= { i18n: { localize: (key) => key } };
    ({ prepareItems } = await import('../../module/helpers/items.mjs'));
});

/** A stand-in for an Item document: plain own fields, the same as the Foundry schema fields. */
function itemDoc(fields) {
    return { _id: fields.name, id: fields.name, uuid: `Item.${fields.name}`, img: '', flags: {}, ...fields };
}

describe('prepareItems', () => {
    it('does not add derived fields to the Item objects it was given', () => {
        const pistol = itemDoc({ name: 'Pistol', type: 'weapon', system: { skill: 'Pistol', damage: '3', ammo: 0 } });
        const magazine = itemDoc({ name: 'Mag', type: 'magazine', system: {} });
        const ebb = itemDoc({
            name: 'Heal',
            type: 'ebbFormula',
            system: { discipline: 'Healing', ebbTarget: 'self', ebbEffect: 'heal' }
        });
        const discipline = itemDoc({ name: 'Healing', type: 'discipline', system: { rank: 1 } });
        const inputs = [pistol, magazine, ebb, discipline];
        const before = inputs.map((i) => JSON.stringify(i));

        prepareItems(inputs, {}, {});

        inputs.forEach((input, idx) => {
            assert.equal(JSON.stringify(input), before[idx], `${input.name} was changed during prepare`);
            assert.equal('resolvedDamage' in input, false);
            assert.equal('isReloadable' in input, false);
            assert.equal('formulas' in input, false);
            assert.equal('ebbTargetLabel' in input, false);
        });
    });

    it('still returns the derived fields the templates read, on the returned rows', () => {
        const pistol = itemDoc({ name: 'Pistol', type: 'weapon', system: { skill: 'Pistol', damage: '3', ammo: 0 } });
        const ebb = itemDoc({
            name: 'Heal',
            type: 'ebbFormula',
            system: { discipline: 'Healing', ebbTarget: 'self', ebbEffect: 'heal' }
        });
        const discipline = itemDoc({ name: 'Healing', type: 'discipline', system: { rank: 1 } });

        const out = prepareItems([pistol, ebb, discipline], {}, {});

        const row = out.weapons.find((w) => w.name === 'Pistol');
        assert.ok(row, 'weapon row is returned');
        assert.equal(row.isReloadable, true);
        assert.equal(row.id, 'Pistol');
        assert.equal(row.uuid, 'Item.Pistol');
        assert.equal(row.img, 'icons/svg/item-bag.svg');
        assert.equal(row.resolvedDamage, 3);

        const disc = out.disciplines.find((d) => d.name === 'Healing');
        assert.ok(disc, 'discipline row is returned');
        assert.equal(disc.formulas.length, 1);
        assert.equal(disc.formulas[0].name, 'Heal');
        assert.equal(disc.formulas[0].ebbTargetLabel, 'SLA.EbbTarget.self');
    });
});
