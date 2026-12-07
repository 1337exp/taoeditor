import { describe, expect, it } from 'vitest';
import { PROFILES, docToMarkdown, markdownToDoc, normalizeDoc, toHtml, toPlainText, withoutFeatures, type Doc } from '../../src/core';

// 0.7.0: the `ref` mark. Any text that names something of the app (a character, a place) carries its id; the text stays as written.
// 0.7.0: метка `ref`. Любой текст, который называет что-то из приложения, несёт его id; текст остаётся как написан.

const para = (...content: unknown[]): Doc => ({ v: 1, content: [{ type: 'paragraph', content }] as Doc['content'] });
const ref = (text: string, id: unknown, more: unknown[] = []) => ({ type: 'text', text, marks: [{ type: 'ref', attrs: { id } }, ...more] });

describe('the ref mark in the core', () => {
    it('an article keeps it with its id; the text is untouched', () => {
        const { doc, issues } = normalizeDoc(para(ref('Kaidena', '6c3ng7cz')), PROFILES.article);
        expect(issues).toEqual([]);
        expect(doc.content[0].content).toEqual([{ type: 'text', text: 'Kaidena', marks: [{ type: 'ref', attrs: { id: '6c3ng7cz' } }] }]);
    });

    it('a bad id means no mark: the text stays, the issue is named', () => {
        for (const id of ['', 'a b', 'x'.repeat(65), '<script>', 42, null, undefined]) {
            const { doc, issues } = normalizeDoc(para(ref('old man', id)), PROFILES.article);
            expect(doc.content[0].content).toEqual([{ type: 'text', text: 'old man' }]);
            expect(issues.map((i) => i.code)).toContain('bad-attr');
        }
    });

    it('the id has the form of a mention id: letters, digits and _.:- up to 64', () => {
        const { doc } = normalizeDoc(para(ref('x', 'book:place.1_a-b'), ref('y', 'x'.repeat(64))), PROFILES.article);
        expect(doc.content[0].content!.map((n) => n.marks?.[0]?.attrs?.id)).toEqual(['book:place.1_a-b', 'x'.repeat(64)]);
    });

    it('never with a link: of the two the link stays in a stored document', () => {
        const { doc } = normalizeDoc(para(ref('Kaiden', 'k1', [{ type: 'link', attrs: { href: 'https://example.com' } }])), PROFILES.article);
        expect(doc.content[0].content![0].marks).toEqual([{ type: 'link', attrs: { href: 'https://example.com/' } }]);
    });

    it('stays with the other marks, outside them, in the canonical order', () => {
        const { doc } = normalizeDoc(para({ type: 'text', text: 'K', marks: [{ type: 'bold' }, { type: 'ref', attrs: { id: 'k1' } }] }), PROFILES.article);
        expect(doc.content[0].content![0].marks).toEqual([{ type: 'ref', attrs: { id: 'k1' } }, { type: 'bold' }]);
    });

    it('is for articles: a comment and a chat drop it and keep the text; a profile can take it away', () => {
        expect(PROFILES.article.marks).toContain('ref');
        expect(PROFILES.comment.marks).not.toContain('ref');
        expect(PROFILES.chat.marks).not.toContain('ref');
        for (const profile of [PROFILES.comment, PROFILES.chat, withoutFeatures('article', { marks: ['ref'] })]) {
            const { doc } = normalizeDoc(para(ref('Kaiden', 'k1')), profile);
            expect(doc.content[0].content).toEqual([{ type: 'text', text: 'Kaiden' }]);
        }
    });

    it('renders as a span with the id and no link; plain text is just the text', () => {
        const doc = para({ type: 'text', text: 'Meet ' }, ref('Kaiden', 'k1'), { type: 'text', text: '.' });
        expect(toHtml(doc, PROFILES.article)).toBe('<p>Meet <span class="tao-ref" data-ref="k1">Kaiden</span>.</p>');
        expect(toPlainText(doc)).toBe('Meet Kaiden.');
    });

    it('a bad id in a document never reaches the HTML', () => {
        expect(toHtml(para(ref('x', '"><img src=x onerror=alert(1)>')), PROFILES.article)).toBe('<p>x</p>');
    });
});

describe('the ref mark in Markdown', () => {
    it('`[text](ref:id)` reads as a ref and is written back the same way', () => {
        const doc = markdownToDoc('Meet [Kaidena](ref:6c3ng7cz) and **[the old man](ref:p.2)**.');
        expect(doc.content[0].content).toEqual([
            { type: 'text', text: 'Meet ' },
            { type: 'text', text: 'Kaidena', marks: [{ type: 'ref', attrs: { id: '6c3ng7cz' } }] },
            { type: 'text', text: ' and ' },
            { type: 'text', text: 'the old man', marks: [{ type: 'ref', attrs: { id: 'p.2' } }, { type: 'bold' }] },
            { type: 'text', text: '.' },
        ]);
        // the ref is outside the bold, as in the stored order
        expect(docToMarkdown(doc)).toBe('Meet [Kaidena](ref:6c3ng7cz) and [**the old man**](ref:p.2).');
        expect(markdownToDoc(docToMarkdown(doc))).toEqual(doc);
    });

    it('a bad id leaves the text without a mark; a profile without refs too', () => {
        expect(markdownToDoc('[Kaiden](ref:a b)').content[0].content).toEqual([{ type: 'text', text: '[Kaiden](ref:a b)' }]);
        expect(markdownToDoc('[Kaiden](ref:<bad>)').content[0].content).toEqual([{ type: 'text', text: 'Kaiden' }]);
        expect(markdownToDoc('[Kaiden](ref:k1)', PROFILES.comment).content[0].content).toEqual([{ type: 'text', text: 'Kaiden' }]);
    });

    it('a picture is never a ref; an ordinary link is still a link', () => {
        expect(markdownToDoc('![Kaiden](ref:k1)').content[0].content).toEqual([{ type: 'text', text: 'Kaiden' }]);
        expect(markdownToDoc('[site](https://example.com)').content[0].content![0].marks).toEqual([{ type: 'link', attrs: { href: 'https://example.com/' } }]);
    });
});
