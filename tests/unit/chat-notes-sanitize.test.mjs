import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildDifficultyNotes } from '../../module/helpers/chat/pure.mjs';
import { sanitizeChatHtml, strong, tone } from '../../module/helpers/chat/text.mjs';

describe('sanitizeChatHtml', () => {
    it('keeps the emphasis, coloured spans and line breaks the chat helpers write', () => {
        const html = `${strong('Rof', 'warning')} kept ${tone('ok', 'info')}<br/>${strong('plain')}`;
        assert.equal(sanitizeChatHtml(html), html);
    });

    it('escapes a tag that is not one of the helpers', () => {
        const out = sanitizeChatHtml('Note <img src=x onerror="alert(1)"> here');
        assert.equal(out, 'Note &lt;img src=x onerror="alert(1)"&gt; here');
        assert.doesNotMatch(out, /<img/);
    });

    it('escapes a helper tag that carries an extra attribute', () => {
        const out = sanitizeChatHtml('<strong onmouseover="x()">Hi</strong>');
        assert.doesNotMatch(out, /<strong onmouseover/);
        assert.match(out, /&lt;strong onmouseover="x\(\)"&gt;Hi</);
    });

    it('leaves plain text and existing entities alone', () => {
        assert.equal(sanitizeChatHtml('Fast &amp; loud'), 'Fast &amp; loud');
        assert.equal(sanitizeChatHtml(undefined), '');
    });
});

describe('buildDifficultyNotes with a player-edited note', () => {
    it('does not carry a script tag from the stored flags into the new notes', () => {
        const out = buildDifficultyNotes('<img src=x onerror="alert(1)"> Burst', 10, 12);
        assert.doesNotMatch(out, /<img/);
        assert.match(out, /Burst \(TN 10 → 12\)$/);
    });
});
