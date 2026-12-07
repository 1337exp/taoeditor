// @vitest-environment jsdom
import { DOMParser as PMParser } from 'prosemirror-model';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { PROFILES, toPlainText, type Doc, type Profile } from '../../src/core';
import { createSchema, nodeToDoc, type EditorHandle } from '../../src/editor';
import { mount, press, type } from './helpers';

const text = (value: string) => ({ type: 'text', text: value });
const para = (...content: unknown[]) => (content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' });
const rule = { type: 'horizontalRule' };
const doc = (...content: unknown[]): Doc => ({ v: 1, content }) as Doc;

/** The top-level blocks as short words: the text of a paragraph, `—` for a divider, `h:`, `ul:` for the rest. */
const shape = (ed: EditorHandle): string[] =>
    ed.getDoc().content.map((n) => (n.type === 'horizontalRule' ? '—' : n.type === 'paragraph' ? toPlainText({ v: 1, content: [n] }) : `${n.type}:${toPlainText({ v: 1, content: [n] })}`));

/** Which top-level block the caret is in, and where in it. */
const caret = (ed: EditorHandle): [number, number] => {
    const { $from } = ed.view.state.selection;
    return [$from.index(0), $from.parentOffset];
};

const at = (ed: EditorHandle, from: number, to = from): void => {
    ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, from, to)));
};

const article = (...content: unknown[]): EditorHandle => mount({ profile: 'article', doc: doc(...content) });

describe('insertRule: the button', () => {
    it('an empty paragraph becomes the divider, the caret goes to a new line after it', () => {
        const ed = article(para());
        expect(ed.insertRule()).toBe(true);
        expect(shape(ed)).toEqual(['—', '']);
        expect(caret(ed)).toEqual([1, 0]);
    });

    it('at the end of a paragraph it goes after it; a paragraph that follows takes the caret, no new one is made', () => {
        const ed = article(para(text('ab')), para(text('cd')));
        at(ed, 3);
        ed.insertRule();
        expect(shape(ed)).toEqual(['ab', '—', 'cd']);
        expect(caret(ed)).toEqual([2, 0]);
    });

    it('at the start it goes before it; in the middle the paragraph is split', () => {
        const a = article(para(text('ab')));
        at(a, 1);
        a.insertRule();
        expect(shape(a)).toEqual(['—', 'ab']);
        expect(caret(a)).toEqual([1, 0]);
        const b = article(para(text('ab')));
        at(b, 2);
        b.insertRule();
        expect(shape(b)).toEqual(['a', '—', 'b']);
        expect(caret(b)).toEqual([2, 0]);
    });

    it('a selection is replaced', () => {
        const ed = article(para(text('abc')));
        at(ed, 2, 3);
        ed.insertRule();
        expect(shape(ed)).toEqual(['a', '—', 'c']);
    });

    it('from a heading or a list it goes after that block, whole; before a list the caret gets a line of its own', () => {
        const ed = article({ type: 'heading', attrs: { level: 2 }, content: [text('Title')] }, { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('i'))] }] });
        at(ed, 3);
        ed.insertRule();
        expect(shape(ed)).toEqual(['heading:Title', '—', '', 'bulletList:i']);
        expect(caret(ed)).toEqual([2, 0]);
        at(ed, ed.view.state.doc.content.size - 3);
        ed.insertRule();
        expect(shape(ed)).toEqual(['heading:Title', '—', '', 'bulletList:i', '—', '']);
    });

    it('a profile without it: false, nothing changes', () => {
        const ed = mount({ profile: 'comment', doc: doc(para(text('a'))) });
        expect(ed.insertRule()).toBe(false);
        expect(shape(ed)).toEqual(['a']);
    });

    it('one step of Undo takes it away', () => {
        const ed = article(para(text('ab')));
        at(ed, 2);
        ed.insertRule();
        ed.undo();
        expect(shape(ed)).toEqual(['ab']);
    });
});

describe('typing is never converted', () => {
    it('a line of `* * *` and Enter stays text, as everything typed does (the divider comes from the button)', () => {
        for (const sign of ['***', '* * *', '---', '___', '⁂']) {
            const ed = article(para());
            type(ed, sign);
            press(ed, 'Enter');
            expect(shape(ed), sign).toEqual([sign, '']);
        }
    });
});

describe('the divider as a block', () => {
    it('Backspace at the start of the line after it takes it away, the text stays', () => {
        const ed = article(para(text('a')), rule, para(text('b')));
        at(ed, 5);
        expect(press(ed, 'Backspace')).toBe(true);
        expect(shape(ed)).toEqual(['a', 'b']);
    });

    it('a click chooses it whole, and Delete takes it away', () => {
        const ed = article(para(text('a')), rule, para(text('b')));
        ed.view.dispatch(ed.view.state.tr.setSelection(NodeSelection.create(ed.view.state.doc, 3)));
        expect(ed.view.dom.querySelector('hr.ProseMirror-selectednode')).not.toBeNull();
        press(ed, 'Delete');
        expect(shape(ed)).toEqual(['a', 'b']);
    });

    it('pasted <hr> is a divider in an article and nothing in a comment', () => {
        const paste = (profile: Profile) => {
            const dom = new window.DOMParser().parseFromString('<p>a</p><hr><p>b</p>', 'text/html').body;
            return nodeToDoc(PMParser.fromSchema(createSchema(profile)).parse(dom), profile).doc;
        };
        expect(paste(PROFILES.article)).toEqual(doc(para(text('a')), rule, para(text('b'))));
        expect(paste(PROFILES.comment)).toEqual(doc(para(text('a')), para(text('b'))));
    });

    it('is drawn as <hr>', () => {
        const ed = article(para(text('a')), rule, para(text('b')));
        expect(ed.view.dom.querySelector('hr')).not.toBeNull();
    });
});
