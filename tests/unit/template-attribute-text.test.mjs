/**
 * Text that a screen reader or a tooltip shows (aria-label, title, placeholder, alt, data-label) must come from the
 * language file. A static English word in one of these attributes is never translated.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const templatesDir = join(new URL('../../', import.meta.url).pathname, 'templates');

test('no template carries hard-coded English in aria-label, title, placeholder, alt or data-label', () => {
    const offenders = [];
    for (const file of readdirSync(templatesDir, { recursive: true }).filter((f) => f.endsWith('.hbs'))) {
        const src = readFileSync(join(templatesDir, file), 'utf8');
        for (const m of src.matchAll(/\s(aria-label|title|placeholder|data-label|alt)="([^"]*)"/g)) {
            if (!m[2].includes('{{') && /[A-Za-z]{3,}/.test(m[2])) offenders.push(`${file}: ${m[1]}="${m[2]}"`);
        }
    }
    assert.deepEqual(offenders, []);
});
