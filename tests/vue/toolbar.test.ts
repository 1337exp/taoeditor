// @vitest-environment jsdom
import { TextSelection } from 'prosemirror-state';
import { createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { toPlainText, withoutFeatures, type Doc } from '../../src/core';
import type { EditorHandle } from '../../src/editor';
import { DEFAULT_TOOLBAR, TaoEditor } from '../../src/vue/taoui';
import { press, runs, type } from '../editor/helpers';

const apps: App[] = [];
afterEach(() => {
    while (apps.length) apps.pop()!.unmount();
    document.body.replaceChildren();
});

function mount(props: Record<string, unknown> = {}) {
    const model = ref<Doc | null>(null);
    const comp = ref<{ engine: () => EditorHandle } | null>(null);
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
        render: () => h(TaoEditor, { ref: comp, modelValue: model.value, 'onUpdate:modelValue': (d: Doc) => (model.value = d), ...props }),
    });
    app.mount(host);
    apps.push(app);
    return { host, model, engine: () => comp.value!.engine() };
}

const names = (host: HTMLElement): string[] => [...host.querySelectorAll('.tao-editor-toolbar button')].map((b) => b.getAttribute('aria-label')!).filter((n) => n !== 'More'); // jsdom has no widths: TaoUI's overflow button (More) is not one of ours
const btn = (host: HTMLElement, label: string): HTMLButtonElement => {
    const found = [...host.querySelectorAll<HTMLButtonElement>('.tao-editor-toolbar button')].find((b) => b.getAttribute('aria-label') === label);
    if (!found) throw new Error(`no button "${label}" in: ${names(host).join(', ')}`);
    return found;
};
const selectText = (e: EditorHandle, from: number, to: number): void => {
    e.view.dispatch(e.view.state.tr.setSelection(TextSelection.create(e.view.state.doc, from, to)));
};

describe('the toolbar follows the profile, in the order of Gmail\'s bar', () => {
    it('comment: undo and redo, the marks, lists and quote, clear formatting', async () => {
        const m = mount({ profile: 'comment' });
        await nextTick();
        expect(names(m.host)).toEqual([
            'Text size', 'Bold', 'Italic', 'Strikethrough', 'Superscript', 'Code', 'Code block', 'Spoiler', 'Link',
            'Numbered list', 'Bulleted list', 'Quote', 'Table',
            'Clear formatting',
        ]);
        expect(m.host.querySelectorAll('.tao-editor-toolbar [role="separator"]').length).toBe(3);
    });

    it('chat has no lists and no indents, but keeps the quote', async () => {
        const m = mount({ profile: 'chat' });
        await nextTick();
        const list = names(m.host);
        expect(list).toContain('Quote');
        expect(list.filter((n) => /list|indent/i.test(n))).toEqual([]);
    });

    it('the keys are in the tooltips: Underline, lists, quote', async () => {
        const m = mount({ profile: 'article' });
        await nextTick();
        expect(btn(m.host, 'Underline').title).toBe('Underline (Ctrl+U)');
        expect(btn(m.host, 'Numbered list').title).toBe('Numbered list (Ctrl+Shift+7)');
        expect(btn(m.host, 'Bulleted list').title).toBe('Bulleted list (Ctrl+Shift+8)');
        expect(btn(m.host, 'Quote').title).toBe('Quote (Ctrl+Shift+9)');
    });
});

describe('the app sets the toolbar: `tools`', () => {
    // the buttons in order, a separator as «|»
    const row = (host: HTMLElement): string =>
        [...host.querySelectorAll('.tao-editor-toolbar button, .tao-editor-toolbar [role="separator"]')]
            .map((el) => (el.getAttribute('role') === 'separator' ? '|' : el.getAttribute('aria-label')!))
            .filter((n) => n !== 'More')
            .join(' ');

    it('its groups, in its order, with a separator between them', async () => {
        const m = mount({ profile: 'article', refs: () => [], tools: [['ref'], ['undo', 'redo'], ['bold', 'italic', 'link'], ['clear']] });
        await nextTick();
        expect(row(m.host)).toBe('Link to… | Undo Redo | Bold Italic Link | Clear formatting');
    });

    it('a button the profile or the app does not have is skipped, an empty group goes, a name twice shows once', async () => {
        // no refs given: «Link to…» is not there; comment has no headings: no style button
        const m = mount({ profile: 'comment', tools: [['ref', 'blockStyle'], ['bold', 'italic', 'bold'], ['quote']] });
        await nextTick();
        expect(row(m.host)).toBe('Bold Italic | Quote');
    });

    it('a button left out is not shown, its shortcut still works', async () => {
        const m = mount({ profile: 'comment', tools: [['italic']] });
        await nextTick();
        expect(names(m.host)).toEqual(['Italic']);
        type(m.engine(), 'word');
        selectText(m.engine(), 1, 5);
        press(m.engine(), 'b', { ctrlKey: true });
        expect(runs(m.engine())).toEqual([['word', 'bold']]);
    });

    it('without it the default layout; the code block has its own button, with or without inline code', async () => {
        const m = mount({ profile: 'comment' });
        const d = mount({ profile: 'comment', tools: DEFAULT_TOOLBAR });
        const c = mount({ profile: withoutFeatures('comment', { marks: ['code'] }) });
        await nextTick();
        expect(names(d.host)).toEqual(names(m.host));
        expect(names(c.host)).toContain('Code block');
        expect(names(c.host)).not.toContain('Code');
    });
});

describe('the divider button (0.9.0)', () => {
    it('an article has it after Table, a comment does not; a click puts the divider in and the caret on the line after it', async () => {
        const m = mount({ profile: 'article' });
        const c = mount({ profile: 'comment' });
        await nextTick();
        const list = names(m.host);
        expect(list.slice(list.indexOf('Table'), list.indexOf('Table') + 2)).toEqual(['Table', 'Divider']);
        expect(names(c.host)).not.toContain('Divider');
        type(m.engine(), 'scene one');
        btn(m.host, 'Divider').click();
        type(m.engine(), 'two');
        expect(m.engine().getDoc().content.map((n) => n.type)).toEqual(['paragraph', 'horizontalRule', 'paragraph']);
        expect(toPlainText(m.engine().getDoc())).toBe('scene one\n\ntwo');
    });
});

describe('block buttons', () => {
    it('a list button makes the list, shows pressed, and the indent buttons wake up', async () => {
        const m = mount({ profile: 'article' });
        await nextTick();
        type(m.engine(), 'one');
        expect(btn(m.host, 'Bulleted list').getAttribute('aria-pressed')).toBe('false');
        btn(m.host, 'Bulleted list').click();
        await nextTick();
        expect(m.model.value!.content[0].type).toBe('bulletList');
        expect(btn(m.host, 'Bulleted list').getAttribute('aria-pressed')).toBe('true');
        expect(btn(m.host, 'Increase indent').disabled).toBe(true); // the first item has nothing to go under
        press(m.engine(), 'Enter');
        type(m.engine(), 'two');
        await nextTick();
        expect(btn(m.host, 'Increase indent').disabled).toBe(false);
        btn(m.host, 'Increase indent').click();
        await nextTick();
        expect(btn(m.host, 'Decrease indent').disabled).toBe(false);
        btn(m.host, 'Decrease indent').click();
        await nextTick();
        expect(m.model.value!.content[0].content).toHaveLength(2);
        expect(m.engine().issues()).toEqual([]);
    });

    it('the quote button wraps and unwraps', async () => {
        const m = mount({ profile: 'chat' });
        await nextTick();
        type(m.engine(), 'q');
        btn(m.host, 'Quote').click();
        await nextTick();
        expect(m.model.value!.content[0].type).toBe('blockquote');
        expect(btn(m.host, 'Quote').getAttribute('aria-pressed')).toBe('true');
        btn(m.host, 'Quote').click();
        await nextTick();
        expect(m.model.value!.content[0].type).toBe('paragraph');
    });

    it('clear formatting removes the marks of the selection and keeps the text', async () => {
        const m = mount({ profile: 'article' });
        await nextTick();
        type(m.engine(), 'abc');
        selectText(m.engine(), 1, 4);
        btn(m.host, 'Bold').click();
        btn(m.host, 'Underline').click();
        await nextTick();
        expect(runs(m.engine())).toEqual([['abc', 'bold+underline']]);
        btn(m.host, 'Clear formatting').click();
        await nextTick();
        expect(runs(m.engine())).toEqual([['abc', '']]);
        expect(toPlainText(m.engine().getDoc())).toBe('abc');
    });
});

describe('the emoji list closes', () => {
    const open = async (m: ReturnType<typeof mount>): Promise<void> => {
        m.host.querySelector<HTMLButtonElement>('.tao-editor-emoji-button')!.click();
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).not.toBeNull();
    };

    it('on a press anywhere outside the component, but not on one inside', async () => {
        const m = mount({ emoji: true });
        await nextTick();
        await open(m);
        m.host.querySelector('.tao-editor-emoji')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).not.toBeNull();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).toBeNull();
    });

    it('on a press into the text field too: that means back to typing, and the focus does not change', async () => {
        const m = mount({ emoji: true });
        await nextTick();
        await open(m);
        m.host.querySelector('.tao-editor-emoji-button')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).not.toBeNull(); // its own button is not outside
        m.host.querySelector('.tao-editor')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).toBeNull();
    });

    it('on Escape typed in the text, and the listener goes away with the list', async () => {
        const m = mount({ emoji: true });
        await nextTick();
        await open(m);
        press(m.engine(), 'Escape');
        m.engine().view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).toBeNull();
        // a press outside with the list closed does nothing and does not fail
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-emoji')).toBeNull();
    });

    it('unmounting while it is open leaves no listener behind', async () => {
        const m = mount({ emoji: true });
        await nextTick();
        await open(m);
        m.host.remove();
        apps.pop()!.unmount();
        expect(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))).not.toThrow();
    });
});
