/**
 * Chat card templates must be styled by src/scss/components/_chat.scss (token-driven classes),
 * never by inline `style=` attributes or hex colours passed in from JS. Inline styles defeat
 * theming and contrast fixes, and were the cause of the unstyled/inconsistent chat cards.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const chatDir = join(root, 'templates/chat');
const templates = readdirSync(chatDir).filter((f) => f.endsWith('.hbs'));
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

test('chat templates exist', () => {
    assert.ok(templates.includes('chat-weapon-rolls.hbs'));
    assert.ok(templates.includes('chat-damage.hbs'));
});

for (const file of templates) {
    const src = readFileSync(join(chatDir, file), 'utf8');

    test(`${file} has no inline style attributes`, () => {
        assert.doesNotMatch(src, /\sstyle\s*=/i);
    });

    test(`${file} has no hard-coded visible text`, () => {
        const html = src.replace(/\{\{!--[\s\S]*?--\}\}/g, '').replace(/\{\{\{?[\s\S]*?\}?\}\}/g, '');
        const text = [...html.matchAll(/>([^<>]+)</g)]
            .map((m) =>
                m[1]
                    .replace(/&[a-z]+;/gi, ' ')
                    .replace(/[—:()+=-]/g, ' ')
                    .trim()
            )
            .filter((value) => /[A-Za-z]{2,}/.test(value));
        assert.deepEqual(text, []);
    });

    test(`${file} has no hard-coded hex colours`, () => {
        assert.doesNotMatch(src, /(?<![&\w])#[0-9a-fA-F]{3,8}\b/);
    });

    test(`${file} only references localization keys that exist in en.json`, () => {
        const keys = [...src.matchAll(/localize\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
        for (const key of keys) {
            assert.ok(key in en, `${file} references missing key ${key}`);
        }
    });

    test(`${file} buttons declare type="button"`, () => {
        const buttons = [...src.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
        for (const tag of buttons) {
            assert.match(tag, /type=["']button["']/, `${file}: ${tag.slice(0, 60)}`);
        }
    });
}

test('every damage button on the weapon card carries data-min', () => {
    const src = readFileSync(join(chatDir, 'chat-weapon-rolls.hbs'), 'utf8');
    const buttons = [
        ...src.matchAll(/<button\b[^>]*class="(?:damage-roll|chat-btn-damage|chat-btn-wound)[^"]*"[\s\S]*?>/g)
    ].map((m) => m[0]);
    assert.equal(buttons.length, 3);
    for (const tag of buttons) {
        assert.match(tag, /data-min="\{\{minDamage\}\}"/, tag.slice(0, 80));
    }
});
