/**
 * Luck dialog and XP dialog text is translated. The Luck flavour text is stored on chat cards, so it must come from
 * the language files, and French must have every Luck key rather than falling back to English.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));
const fr = JSON.parse(readFileSync(join(root, 'lang/fr.json'), 'utf8'));

describe('Luck and XP dialog text is translated', () => {
    test('every Luck key in English also exists in French', () => {
        const luckKeys = Object.keys(en).filter((k) => k.includes('Luck'));
        const missing = luckKeys.filter((k) => !(k in fr));
        assert.deepEqual(missing, [], `French is missing: ${missing.join(', ')}`);
    });

    test('the flavour text and the XP rank label are language keys, not English literals in code', () => {
        for (const key of [
            'SLA.LuckDialog.Flavor.RerolledSd',
            'SLA.LuckDialog.Flavor.AddedModifier',
            'SLA.LuckDialog.Flavor.RerolledSkillDice',
            'SLA.XPDialog.IncreaseToRank'
        ]) {
            assert.ok(key in en, `${key} in en.json`);
            assert.ok(key in fr, `${key} in fr.json`);
        }
        const luckSrc = readFileSync(join(root, 'module/apps/luck-dialog.mjs'), 'utf8');
        assert.equal(/\(Luck\)`|\(Luck\)'/.test(luckSrc), false, 'no literal "(Luck)" flavour in luck-dialog.mjs');
        const xpSrc = readFileSync(join(root, 'module/apps/xp-dialog.mjs'), 'utf8');
        assert.equal(xpSrc.includes('Increase to Rank'), false, 'no literal rank label in xp-dialog.mjs');
    });
});
