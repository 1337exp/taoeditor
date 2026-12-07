// @vitest-environment jsdom
import { TextSelection } from 'prosemirror-state';
import { createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toPlainText, type Doc } from '../../src/core';
import type { EditorHandle } from '../../src/editor';
import { TaoEditorView } from '../../src/vue';
import { TaoEditor, type RefInfo, type RefItem } from '../../src/vue/taoui';
import { press, type } from '../editor/helpers';

// 0.7.0: refs in TaoEditor: «Link» for the selection, `@` that puts in a name with a ref, the tooltip, `ref-open`.
// 0.7.0: метки в TaoEditor: «Связать» у выделения, `@` вставляет имя с меткой, подсказка, `ref-open`.

const apps: App[] = [];
afterEach(() => {
    while (apps.length) apps.pop()!.unmount();
    document.body.replaceChildren();
});

const flush = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
        await Promise.resolve();
        await nextTick();
    }
};

const BOOK: RefItem[] = [
    { id: 'k1', label: 'Kaidena', hint: 'character', icon: 'tao-globe' },
    { id: 'p1', label: 'Old Harbour', hint: 'place' },
    { id: 'k2', label: 'Kaiden', hint: 'character' },
];
const search = (q: string): RefItem[] => BOOK.filter((b) => b.label.toLowerCase().includes(q.toLowerCase()));
const info = (id: string): RefInfo | undefined => {
    const found = BOOK.find((b) => b.id === id);
    return found ? { label: found.label, hint: found.hint } : undefined;
};

function mount(props: Record<string, unknown> = {}, doc: Doc | null = null) {
    const model = ref<Doc | null>(doc);
    const opened: string[] = [];
    const comp = ref<{ engine: () => EditorHandle } | null>(null);
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
        render: () =>
            h(TaoEditor, {
                ref: comp,
                modelValue: model.value,
                'onUpdate:modelValue': (d: Doc) => (model.value = d),
                profile: 'article',
                ...props,
            }),
    });
    app.mount(host);
    apps.push(app);
    return { host, model, opened, engine: () => comp.value!.engine() };
}

const para = (...content: unknown[]): Doc => ({ v: 1, content: [{ type: 'paragraph', content }] as Doc['content'] });
const kaiden: Doc = para({ type: 'text', text: 'Meet ' }, { type: 'text', text: 'Kaiden', marks: [{ type: 'ref', attrs: { id: 'k2' } }] }, { type: 'text', text: '.' });
const linkButton = (host: HTMLElement): HTMLButtonElement | undefined =>
    [...host.querySelectorAll<HTMLButtonElement>('.tao-editor-toolbar button')].find((b) => b.getAttribute('aria-label') === 'Link to…');
const select = (e: EditorHandle, from: number, to = from): void => e.view.dispatch(e.view.state.tr.setSelection(TextSelection.create(e.view.state.doc, from, to)));
const popup = (host: HTMLElement): HTMLElement | null => host.querySelector('.tao-editor-refs');
const listed = (host: HTMLElement): string[] => [...host.querySelectorAll('.tao-editor-refs [role="option"] .tao-editor-suggest-label')].map((e) => e.textContent!);
const refsOf = (doc: Doc | null): (string | undefined)[] => (doc?.content[0].content ?? []).map((n) => n.marks?.find((m) => m.type === 'ref')?.attrs?.id as string | undefined);

describe('«Link» in the toolbar', () => {
    it('is there only with the refs prop and a profile that has refs', async () => {
        const none = mount();
        const comment = mount({ profile: 'comment', refs: search });
        const article = mount({ refs: search });
        await nextTick();
        expect(linkButton(none.host)).toBeUndefined();
        expect(linkButton(comment.host)).toBeUndefined();
        expect(linkButton(article.host)).toBeDefined();
        expect(linkButton(article.host)!.getAttribute('aria-keyshortcuts')).toBe('Ctrl+Shift+L');
    });

    it('is off with a caret outside a ref: there is nothing to link', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'Meet the old man.' }));
        await nextTick();
        expect(linkButton(m.host)!.disabled).toBe(true);
        select(m.engine(), 6, 17);
        await nextTick();
        expect(linkButton(m.host)!.disabled).toBe(false);
    });

    it('searches for the selected words; Enter puts the ref on them, the text stays, v-model has it', async () => {
        const m = mount({ refs: vi.fn(search) }, para({ type: 'text', text: 'Meet kaid now' }));
        await nextTick();
        select(m.engine(), 6, 10);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        const input = popup(m.host)!.querySelector('input')!;
        expect(input.value).toBe('kaid');
        expect(listed(m.host)).toEqual(['Kaidena', 'Kaiden']);
        expect(document.activeElement).toBe(input);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await flush();
        expect(popup(m.host)).toBeNull();
        expect(toPlainText(m.model.value!)).toBe('Meet kaid now');
        expect(refsOf(m.model.value)).toEqual([undefined, 'k2', undefined]);
    });

    it('is placed again when something scrolls (here the component moved, the button did not)', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'Meet kaid now' }));
        await nextTick();
        select(m.engine(), 6, 10);
        await nextTick();
        const button = linkButton(m.host)!;
        const box = m.host.querySelector<HTMLElement>('.tao-editor-root')!;
        const rect = (top: number, height: number) => () => ({ top, bottom: top + height, left: 0, right: 40, width: 40, height, x: 0, y: top, toJSON: () => ({}) });
        Object.defineProperty(button, 'getBoundingClientRect', { configurable: true, value: rect(10, 20) });
        Object.defineProperty(box, 'getBoundingClientRect', { configurable: true, value: rect(0, 500) });
        button.click();
        await flush();
        expect(popup(m.host)!.style.top).toBe('34px');
        // the page scrolled down by 100: the component went up, the toolbar stuck at the top of the screen
        Object.defineProperty(box, 'getBoundingClientRect', { configurable: true, value: rect(-100, 500) });
        window.dispatchEvent(new Event('scroll'));
        await flush();
        expect(popup(m.host)!.style.top).toBe('134px');
    });

    it('sticky: it lives in the sticky bar with the toolbar, so the browser moves them together (no lag on a fast scroll)', async () => {
        const m = mount({ refs: search, sticky: true }, para({ type: 'text', text: 'Meet kaid now' }));
        await nextTick();
        select(m.engine(), 6, 10);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        const bar = popup(m.host)!.parentElement!;
        expect(bar.classList.contains('tao-editor-bar')).toBe(true);
        expect(bar.parentElement!.classList.contains('tao-editor-root')).toBe(true);
        expect(bar.querySelector('.tao-editor-toolbar')).not.toBeNull();
        // the tooltip of a ref and the text stay outside the bar
        expect(bar.querySelector('.tao-editor-host')).toBeNull();
    });

    it('the head: the name on its own line, the actions in a row under it', async () => {
        const m = mount({ refs: search, refInfo: info, 'onRef-open': () => undefined }, kaiden);
        await nextTick();
        select(m.engine(), 8);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        const head = popup(m.host)!.querySelector('.tao-editor-refs-current')!;
        expect(head.querySelector(':scope > .tao-editor-refs-name')!.textContent).toBe('Kaiden');
        expect([...head.querySelectorAll(':scope > .tao-editor-refs-actions > button')].map((b) => b.textContent)).toEqual(['Open', 'Unlink']);
    });

    it('when any row has a picture, every row has the slot for one (empty where there is none); with no pictures, no slots', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'Meet kaid now' }));
        await nextTick();
        select(m.engine(), 6, 10);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        const rows = [...popup(m.host)!.querySelectorAll('[role="option"]')];
        expect(rows.length).toBe(2);
        expect(rows.map((r) => r.firstElementChild!.className)).toEqual(['tao-editor-suggest-pic', 'tao-editor-suggest-pic']);
        expect(rows.map((r) => r.firstElementChild!.childElementCount)).toEqual([1, 0]);

        const plain = mount({ refs: (q: string) => search(q).map(({ icon: _, ...rest }) => rest) }, para({ type: 'text', text: 'Meet kaid now' }));
        await nextTick();
        select(plain.engine(), 6, 10);
        await nextTick();
        linkButton(plain.host)!.click();
        await flush();
        expect(popup(plain.host)!.querySelectorAll('[role="option"]').length).toBe(2);
        expect(popup(plain.host)!.querySelectorAll('.tao-editor-suggest-pic').length).toBe(0);
    });

    it('typing in the search asks again; a click on an item chooses it; nothing found is said', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'the harbour' }));
        await nextTick();
        select(m.engine(), 5, 12);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        expect(listed(m.host)).toEqual(['Old Harbour']);
        const input = popup(m.host)!.querySelector('input')!;
        input.value = 'zzz';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        expect(listed(m.host)).toEqual([]);
        expect(popup(m.host)!.querySelector('.tao-editor-refs-empty')!.textContent).toBe('Nothing found');
        input.value = 'old';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        popup(m.host)!.querySelector<HTMLElement>('[role="option"]')!.click();
        await flush();
        expect(refsOf(m.model.value)).toEqual([undefined, 'p1']);
    });

    it('Ctrl/Cmd+Shift+L opens it from the text, by the place of the key; Escape closes it', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'Kaiden' }));
        await nextTick();
        select(m.engine(), 1, 7);
        m.engine().view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Д', code: 'KeyL', ctrlKey: true, metaKey: true, shiftKey: true, bubbles: true, cancelable: true }));
        await flush();
        expect(popup(m.host)).not.toBeNull();
        popup(m.host)!.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await flush();
        expect(popup(m.host)).toBeNull();
    });

    it('the key also works from an event with no code (a tool sends the letter): «L», or «l» with Shift; not without Shift or Ctrl', async () => {
        const m = mount({ refs: search }, para({ type: 'text', text: 'Kaiden' }));
        await nextTick();
        select(m.engine(), 1, 7);
        const send = async (init: KeyboardEventInit): Promise<boolean> => {
            m.engine().view.dom.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
            await flush();
            const open = popup(m.host) !== null;
            if (open) popup(m.host)!.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            select(m.engine(), 1, 7);
            await flush();
            return open;
        };
        expect(await send({ key: 'L', ctrlKey: true, metaKey: true })).toBe(true);
        expect(await send({ key: 'l', ctrlKey: true, metaKey: true, shiftKey: true })).toBe(true);
        expect(await send({ key: 'l', ctrlKey: true, metaKey: true })).toBe(false);
        expect(await send({ key: 'L', shiftKey: true })).toBe(false);
    });

    it('with the caret in a ref: its name now, Unlink takes the whole ref off', async () => {
        const m = mount({ refs: search, refInfo: info }, kaiden);
        await nextTick();
        select(m.engine(), 8);
        await nextTick();
        expect(linkButton(m.host)!.getAttribute('aria-pressed')).toBe('true');
        linkButton(m.host)!.click();
        await flush();
        expect(popup(m.host)!.querySelector('.tao-editor-refs-name')!.textContent).toBe('Kaiden');
        const unlink = [...popup(m.host)!.querySelectorAll('button')].find((b) => b.textContent === 'Unlink')!;
        unlink.click();
        await flush();
        expect(refsOf(m.model.value)).toEqual([undefined]);
        expect(toPlainText(m.model.value!)).toBe('Meet Kaiden.');
    });

    it('a ref to something gone says so', async () => {
        const m = mount({ refs: search, refInfo: () => ({ label: 'Kaiden', missing: true }) }, kaiden);
        await nextTick();
        select(m.engine(), 8);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        const name = popup(m.host)!.querySelector('.tao-editor-refs-name')!;
        expect(name.textContent).toBe('Not found');
        expect(name.classList.contains('tao-editor-refs-name--missing')).toBe(true);
    });
});

describe('@ with refs', () => {
    it('without mentions, @ lists what refs point at and puts in the name as text with a ref', async () => {
        const m = mount({ refs: search });
        await nextTick();
        type(m.engine(), 'Meet @kai');
        await flush();
        const list = m.host.querySelector('.tao-editor-suggest')!;
        expect(list.getAttribute('aria-label')).toBe('Links');
        expect([...list.querySelectorAll('.tao-editor-suggest-label')].map((e) => e.textContent)).toEqual(['Kaidena', 'Kaiden']);
        expect(list.querySelector('.tao-editor-suggest-pic')).not.toBeNull(); // the icon of the first
        press(m.engine(), 'Enter');
        await flush();
        expect(m.model.value!.content[0].content).toEqual([
            { type: 'text', text: 'Meet ' },
            { type: 'text', text: 'Kaidena', marks: [{ type: 'ref', attrs: { id: 'k1' } }] },
            { type: 'text', text: ' ' },
        ]);
    });

    it('with mentions as well, @ is for people', async () => {
        const m = mount({ refs: search, mentions: () => [{ id: 'u1', label: 'Ann' }] });
        await nextTick();
        type(m.engine(), '@a');
        await flush();
        press(m.engine(), 'Enter');
        await flush();
        expect(m.model.value!.content[0].content![0]).toEqual({ type: 'mention', attrs: { id: 'u1', label: 'Ann' } });
    });

    it('the parent replaces the text (a draft thrown away): the list goes, and Enter does not write into the new text', async () => {
        const m = mount({ refs: search });
        await nextTick();
        type(m.engine(), 'Meet @kai');
        await flush();
        expect(m.host.querySelector('.tao-editor-suggest')).not.toBeNull();
        m.model.value = kaiden;
        await flush();
        expect(m.host.querySelector('.tao-editor-suggest')).toBeNull();
        press(m.engine(), 'Enter');
        await flush();
        expect(toPlainText(m.model.value!)).not.toContain('Kaidena');
    });

    it('the popup of «Link to…» goes too when the parent replaces the text', async () => {
        const m = mount({ refs: search }, kaiden);
        await nextTick();
        select(m.engine(), 7, 9);
        await nextTick();
        linkButton(m.host)!.click();
        await flush();
        expect(popup(m.host)).not.toBeNull();
        m.model.value = para({ type: 'text', text: 'Another text.' });
        await flush();
        expect(popup(m.host)).toBeNull();
    });
});

describe('opening a ref, and the tooltip', () => {
    const mountOpen = (props: Record<string, unknown> = {}) => {
        const opened: string[] = [];
        const m = mount({ refInfo: info, 'onRef-open': (id: string) => opened.push(id), ...props }, kaiden);
        return { ...m, opened };
    };
    const span = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>('.tao-editor .tao-ref')!;
    const tipOf = (host: HTMLElement): HTMLElement | null => host.querySelector('.tao-editor-ref-tip');
    // the pointer rests on the ref long enough (fake timers)
    const hover = async (host: HTMLElement, init: MouseEventInit = {}): Promise<void> => {
        span(host).dispatchEvent(new MouseEvent('mouseover', { bubbles: true, ...init }));
        vi.advanceTimersByTime(300);
        await nextTick();
    };

    it('a click puts the caret; Ctrl/Cmd+click opens', async () => {
        const m = mountOpen();
        await nextTick();
        span(m.host).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        expect(m.opened).toEqual([]);
        span(m.host).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
        span(m.host).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }));
        expect(m.opened).toEqual(['k2', 'k2']);
    });

    it('the pointer over a ref shows what it is and «Open»; leaving hides it', async () => {
        vi.useFakeTimers();
        try {
            const m = mountOpen();
            await nextTick();
            // a pointer passing over the word shows nothing; resting on it does
            span(m.host).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
            vi.advanceTimersByTime(250);
            await nextTick();
            expect(tipOf(m.host)).toBeNull();
            vi.advanceTimersByTime(50);
            await nextTick();
            const tip = tipOf(m.host)!;
            expect(tip.querySelector('.tao-editor-ref-tip-name')!.textContent).toBe('Kaiden');
            expect(tip.querySelector('.tao-editor-ref-tip-hint')!.textContent).toBe('character');
            // the name has its own line; the kind and «Open» share the row under it
            const row = tip.querySelector('.tao-editor-ref-tip-row')!;
            expect([...tip.children].map((c) => c.className)).toEqual(['tao-editor-ref-tip-name', 'tao-editor-ref-tip-row']);
            expect([...row.children].map((c) => c.textContent)).toEqual(['character', 'Open']);
            [...tip.querySelectorAll('button')].find((b) => b.textContent === 'Open')!.click();
            expect(m.opened).toEqual(['k2']);
            // a scroll takes the ref from under the pointer: the tooltip goes at once
            window.dispatchEvent(new Event('scroll'));
            await nextTick();
            expect(m.host.querySelector('.tao-editor-ref-tip')).toBeNull();
            await hover(m.host);
            expect(m.host.querySelector('.tao-editor-ref-tip')).not.toBeNull();
            span(m.host).dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
            vi.advanceTimersByTime(300);
            await nextTick();
            expect(m.host.querySelector('.tao-editor-ref-tip')).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it('a ref to something gone: «Not found» and no «Open»', async () => {
        vi.useFakeTimers();
        try {
            const m = mountOpen({ refInfo: () => undefined });
            await nextTick();
            await hover(m.host);
            const tip = tipOf(m.host)!;
            expect(tip.classList.contains('tao-editor-ref-tip--missing')).toBe(true);
            expect(tip.textContent).toBe('Not found');
        } finally {
            vi.useRealTimers();
        }
    });

    it('keeps quiet while the text is worked on: a popup open, a selection, typing, a drag', async () => {
        vi.useFakeTimers();
        try {
            const m = mountOpen({ refs: search });
            await nextTick();
            // the caret in the ref, «Link to…» open: hovering the same word adds no second card
            select(m.engine(), 8);
            await nextTick();
            linkButton(m.host)!.click();
            await flush();
            expect(popup(m.host)).not.toBeNull();
            await hover(m.host);
            expect(tipOf(m.host)).toBeNull();
            popup(m.host)!.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            await hover(m.host);
            expect(tipOf(m.host)).not.toBeNull();
            // a selection: the tooltip goes at once, and does not come while it lasts
            select(m.engine(), 2, 4);
            await nextTick();
            expect(tipOf(m.host)).toBeNull();
            await hover(m.host);
            expect(tipOf(m.host)).toBeNull();
            select(m.engine(), 2);
            await nextTick();
            await hover(m.host);
            expect(tipOf(m.host)).not.toBeNull();
            // a modifier alone keeps it (Ctrl/Cmd+click); a key that types takes it away
            m.engine().view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control', bubbles: true }));
            await nextTick();
            expect(tipOf(m.host)).not.toBeNull();
            m.engine().view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
            await nextTick();
            expect(tipOf(m.host)).toBeNull();
            // a held button: a selection being dragged over the word
            await hover(m.host, { buttons: 1 });
            expect(tipOf(m.host)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it('no tooltip when the app neither describes refs nor opens them', async () => {
        const m = mount({}, kaiden);
        await nextTick();
        span(m.host).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        await nextTick();
        expect(m.host.querySelector('.tao-editor-ref-tip')).toBeNull();
    });

    it('showRefs false hides the dotted line (a class on the root)', async () => {
        const shown = mount({}, kaiden);
        const hidden = mount({ showRefs: false }, kaiden);
        await nextTick();
        expect(shown.host.querySelector('.tao-editor-root')!.classList.contains('tao-refs-hidden')).toBe(false);
        expect(hidden.host.querySelector('.tao-editor-root')!.classList.contains('tao-refs-hidden')).toBe(true);
    });
});

describe('TaoEditorView and refs', () => {
    const view = (props: Record<string, unknown>): HTMLElement => {
        const host = document.createElement('div');
        document.body.append(host);
        const app = createApp({ render: () => h(TaoEditorView, { doc: kaiden, ...props }) });
        app.mount(host);
        apps.push(app);
        return host.querySelector<HTMLElement>('.tao-ref')!;
    };

    it('a ref is plain text with its id unless the app listens', () => {
        const el = view({});
        expect(el.textContent).toBe('Kaiden');
        expect(el.getAttribute('data-ref')).toBe('k2');
        expect(el.hasAttribute('role')).toBe(false);
    });

    it('with a listener it is a button: click, Enter and Space give its id', () => {
        const heard: string[] = [];
        const el = view({ 'onRef-open': (id: string) => heard.push(id) });
        expect(el.getAttribute('role')).toBe('button');
        expect(el.getAttribute('tabindex')).toBe('0');
        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
        expect(heard).toEqual(['k2', 'k2', 'k2']);
    });
});
