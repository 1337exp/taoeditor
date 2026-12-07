import { describe, expect, it } from 'vitest';
import { PROFILES, docToMarkdown, markdownToDoc, normalizeDoc, toHtml, toPlainText, type Doc } from '../../src/core';

// The divider (0.9.0): a break of scene in a book, `<hr>` in HTML, `* * *` in Markdown. Before it there was no node and a
// `* * *` written by the agent was lost on the way in.
// Разделитель (0.9.0): смена сцены в книге, `<hr>` в HTML, `* * *` в Markdown. До него узла не было, и `* * *` от агента
// терялся при чтении.

const text = (value: string) => ({ type: 'text', text: value });
const para = (...content: unknown[]) => (content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' });
const rule = { type: 'horizontalRule' };
const doc = (...content: unknown[]): Doc => ({ v: 1, content }) as Doc;

describe('the divider in the model', () => {
    it('an article has it, a comment and a chat do not', () => {
        expect(PROFILES.article.nodes).toContain('horizontalRule');
        expect(PROFILES.comment.nodes).not.toContain('horizontalRule');
        expect(PROFILES.chat.nodes).not.toContain('horizontalRule');
    });

    it('is kept between blocks as a bare node: attributes and content are cleaned off', () => {
        const { doc: out } = normalizeDoc(doc(para(text('a')), { type: 'horizontalRule', attrs: { x: 1 }, content: [text('junk')] }, para(text('b'))), PROFILES.article);
        expect(out).toEqual(doc(para(text('a')), rule, para(text('b'))));
    });

    it('only between the blocks of the document: inside a quote or a list it goes', () => {
        const quote = { type: 'blockquote', content: [para(text('q')), rule] };
        const list = { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('i')), rule] }] };
        const { doc: out, issues } = normalizeDoc(doc(quote, list), PROFILES.article);
        expect(JSON.stringify(out)).not.toContain('horizontalRule');
        expect(issues.filter((i) => i.code === 'disallowed-node')).toHaveLength(2);
    });

    it('a profile without it drops it and keeps the blocks around it', () => {
        const { doc: out, issues } = normalizeDoc(doc(para(text('a')), rule, para(text('b'))), PROFILES.comment);
        expect(out).toEqual(doc(para(text('a')), para(text('b'))));
        expect(issues.map((i) => i.code)).toEqual(['disallowed-node']);
    });

    it('is an empty line in plain text: the scenes stay apart and the stars are not words', () => {
        expect(toPlainText(doc(para(text('a')), rule, para(text('b'))))).toBe('a\n\nb');
    });

    it('is <hr> in HTML', () => {
        expect(toHtml(doc(para(text('a')), rule, para(text('b'))), PROFILES.article)).toBe('<p>a</p><hr><p>b</p>');
    });
});

describe('the divider in Markdown', () => {
    it('is written as `* * *` and read back as the same document', () => {
        const d = doc(para(text('a')), rule, para(text('b')));
        expect(docToMarkdown(d)).toBe('a\n\n* * *\n\nb');
        expect(markdownToDoc('a\n\n* * *\n\nb')).toEqual(d);
    });

    it('every form of a thematic break is one: `---`, `***`, `___`, `- - -`', () => {
        expect(markdownToDoc('a\n\n---\n\nb')).toEqual(doc(para(text('a')), rule, para(text('b'))));
        expect(markdownToDoc('***\n___\n- - -')).toEqual(doc(rule, rule, rule));
    });

    it('a profile without it drops it, and the blocks stay apart (as before 0.9.0)', () => {
        expect(markdownToDoc('a\n\n---\n\nb', PROFILES.comment)).toEqual(doc(para(text('a')), para(text('b'))));
    });

    it('a paragraph that only looks like one stays a paragraph through Markdown', () => {
        for (const line of ['* * *', '***', '---', '___', '- - -', '⁂']) {
            const d = doc(para(text(line)));
            expect(markdownToDoc(docToMarkdown(d)), line).toEqual(d);
        }
    });
});
