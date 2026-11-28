/**
 * Test support: install a `game.i18n` backed by the real English language file, so code that builds chat text with
 * `t()` (helpers/chat/text.mjs) produces the same English players see, and tests can assert on it.
 *
 * Import it first in a test file: `import './support/i18n.mjs';`. It never replaces a `game.i18n` a test already set.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../../', import.meta.url).pathname;
const en = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

const format = (key, data = {}) =>
    (en[key] ?? key).replace(/\{(\w+)\}/g, (match, name) => (name in data ? String(data[name]) : match));

/** An i18n object backed by the real English strings, for tests that build their own `game` stub. */
export const englishI18n = { localize: (key) => en[key] ?? key, format };

if (!globalThis.game?.i18n) {
    globalThis.game = { ...(globalThis.game ?? {}), i18n: englishI18n };
}
