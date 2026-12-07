// @vitest-environment jsdom
import { DOMParser as PMParser } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import type { Doc } from '../../src/core';
import type { EditorHandle, MentionTrigger } from '../../src/editor';
import { mount, runs, type } from './helpers';

// 0.7.0: the `ref` mark in the editor. / Метка `ref` в редакторе.

const doc = (...content: unknown[]): Doc => ({ v: 1, content: [{ type: 'paragraph', content }] as Doc['content'] });
const select = (ed: EditorHandle, from: number, to = from): void => {
    ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, from, to)));
};
const ids = (ed: EditorHandle): (string | undefined)[] =>
    (ed.getDoc().content[0].content ?? []).map((n) => n.marks?.find((m) => m.type === 'ref')?.attrs?.id as string | undefined);

describe('setRef and refAt', () => {
    it('sets a ref on the selected text, which stays as it was', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Meet the old man.' }) });
        select(ed, 6, 17); // "the old man"
        expect(ed.setRef('p2')).toBe(true);
        expect(runs(ed)).toEqual([['Meet ', ''], ['the old man', 'ref'], ['.', '']]);
        expect(ids(ed)).toEqual([undefined, 'p2', undefined]);
        expect(ed.refAt()).toEqual({ id: 'p2', from: 6, to: 17 });
    });

    it('leaves the spaces at the edges of the selection out (a double click takes the space after a word); spaces alone are nothing', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Meet  Mira  now' }) });
        select(ed, 5, 13); // "  Mira  "
        expect(ed.setRef('c1')).toBe(true);
        expect(runs(ed)).toEqual([['Meet  ', ''], ['Mira', 'ref'], ['  now', '']]);
        select(ed, 11, 13);
        expect(ed.setRef('c1')).toBe(false);
    });

    it('a caret inside a ref, or right at its edge, finds the whole of it; elsewhere nothing', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'a ' }, { type: 'text', text: 'Kaiden', marks: [{ type: 'ref', attrs: { id: 'k1' } }] }, { type: 'text', text: ' b' }) });
        for (const at of [3, 5, 9]) {
            select(ed, at);
            expect(ed.refAt()).toEqual({ id: 'k1', from: 3, to: 9 });
        }
        select(ed, 2);
        expect(ed.refAt()).toBeNull();
        select(ed, 11);
        expect(ed.refAt()).toBeNull();
    });

    it('a caret in a ref: null takes off the whole ref, another id changes all of it', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'a ' }, { type: 'text', text: 'Kaiden', marks: [{ type: 'ref', attrs: { id: 'k1' } }, { type: 'bold' }] }, { type: 'text', text: 'x', marks: [{ type: 'ref', attrs: { id: 'k1' } }] }) });
        select(ed, 5);
        expect(ed.setRef('k2')).toBe(true);
        expect(ids(ed)).toEqual([undefined, 'k2', 'k2']);
        expect(ed.setRef(null)).toBe(true);
        expect(runs(ed)).toEqual([['a ', ''], ['Kaiden', 'bold'], ['x', '']]);
    });

    it('refuses a bad id, a caret outside a ref, and a profile without refs', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Kaiden' }) });
        select(ed, 1, 7);
        expect(ed.setRef('a b')).toBe(false);
        expect(ed.setRef('')).toBe(false);
        select(ed, 3);
        expect(ed.setRef('k1')).toBe(false);
        expect(runs(ed)).toEqual([['Kaiden', '']]);
        const comment = mount({ profile: 'comment', doc: doc({ type: 'text', text: 'Kaiden' }) });
        select(comment, 1, 7);
        expect(comment.setRef('k1')).toBe(false);
        expect(comment.refAt()).toBeNull();
    });

    it('does not stretch: what is typed right after a ref is plain text', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Kaiden', marks: [{ type: 'ref', attrs: { id: 'k1' } }] }) });
        select(ed, 7);
        type(ed, 'a');
        expect(runs(ed)).toEqual([['Kaiden', 'ref'], ['a', '']]);
    });

    it('a ref and a link replace each other: the one set last stays', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Kaiden' }) });
        select(ed, 1, 7);
        ed.setLink('https://example.com');
        ed.setRef('k1');
        expect(runs(ed)).toEqual([['Kaiden', 'ref']]);
        ed.setLink('https://example.com');
        expect(runs(ed)).toEqual([['Kaiden', 'link']]);
    });

    it('clearing the formatting keeps the ref, like the link', () => {
        const ed = mount({ profile: 'article', doc: doc({ type: 'text', text: 'Kaiden', marks: [{ type: 'ref', attrs: { id: 'k1' } }, { type: 'bold' }] }) });
        select(ed, 1, 7);
        ed.clearFormatting();
        expect(runs(ed)).toEqual([['Kaiden', 'ref']]);
    });

    it('pasted markup keeps a ref only with a good id', () => {
        const ed = mount({ profile: 'article' });
        const html = document.createElement('div');
        html.append(Object.assign(document.createElement('span'), { textContent: 'Kaiden' }), ' ', Object.assign(document.createElement('span'), { textContent: 'Mara' }));
        (html.children[0] as HTMLElement).dataset.ref = 'k1';
        (html.children[1] as HTMLElement).dataset.ref = 'bad id';
        const slice = PMParser.fromSchema(ed.schema).parseSlice(html);
        ed.view.dispatch(ed.view.state.tr.replaceSelection(slice));
        expect(runs(ed)).toEqual([['Kaiden', 'ref'], [' Mara', '']]);
        expect(ed.issues()).toEqual([]); // the engine's own tree has no bad mark either
    });
});

describe('@ that puts in refs', () => {
    const setup = (profile = 'article') => {
        const triggers: (MentionTrigger | null)[] = [];
        const ed = mount({ profile: profile as 'article', mentions: { onTrigger: (t) => triggers.push(t), onKey: () => false, as: 'ref' } });
        return { ed, last: () => triggers[triggers.length - 1] ?? null };
    };

    it('the trigger works where a ref can be, the chosen name comes in as text with a ref and a plain space', () => {
        const { ed, last } = setup();
        type(ed, 'Meet @kai');
        expect(last()).toEqual({ query: 'kai', from: 6, to: 10 });
        expect(ed.insertRef(last()!, { id: 'k1', label: 'Kaidena' })).toBe(true);
        expect(runs(ed)).toEqual([['Meet ', ''], ['Kaidena', 'ref'], [' ', '']]);
        type(ed, 'smiled');
        expect(runs(ed)).toEqual([['Meet ', ''], ['Kaidena', 'ref'], [' smiled', '']]);
    });

    it('the name keeps the marks at the @', () => {
        const { ed, last } = setup();
        ed.toggleMark('bold');
        type(ed, '@k');
        ed.insertRef(last()!, { id: 'k1', label: 'Kaiden' });
        expect(runs(ed)).toEqual([['Kaiden', 'ref+bold'], [' ', 'bold']]);
    });

    it('refuses a bad id or an empty name; no trigger in a profile without refs', () => {
        const { ed, last } = setup();
        type(ed, '@k');
        expect(ed.insertRef(last()!, { id: 'a b', label: 'Kaiden' })).toBe(false);
        expect(ed.insertRef(last()!, { id: 'k1', label: '  ' })).toBe(false);
        expect(runs(ed)).toEqual([['@k', '']]);
        const comment = setup('comment');
        type(comment.ed, '@k');
        expect(comment.last()).toBeNull();
    });
});
