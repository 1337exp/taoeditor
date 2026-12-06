// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, h, nextTick, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { TaoEditor } from '../../src/vue/taoui';

const apps: App[] = [];
afterEach(() => {
    while (apps.length) apps.pop()!.unmount();
    document.body.replaceChildren();
});

function mount(props: Record<string, unknown>): HTMLElement {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(TaoEditor, props) });
    app.mount(host);
    apps.push(app);
    return host.querySelector<HTMLElement>('.tao-editor-root')!;
}

describe('a long text: maxHeight and sticky', () => {
    it('maxHeight sets --te-max-height on the component: a number is px, a string is a CSS length, nothing leaves it alone', async () => {
        const a = mount({ maxHeight: 240 });
        const b = mount({ maxHeight: '60vh' });
        const c = mount({});
        await nextTick();
        expect(a.style.getPropertyValue('--te-max-height')).toBe('240px');
        expect(b.style.getPropertyValue('--te-max-height')).toBe('60vh');
        expect(c.style.getPropertyValue('--te-max-height')).toBe('');
    });

    it('sticky marks the root for the toolbar rule; it is not for the floating toolbar, and off by default', async () => {
        const sticky = mount({ sticky: true });
        const floating = mount({ sticky: true, floating: true });
        const plain = mount({});
        await nextTick();
        expect(sticky.classList.contains('tao-editor-root--sticky')).toBe(true);
        expect(floating.classList.contains('tao-editor-root--sticky')).toBe(false);
        expect(plain.classList.contains('tao-editor-root--sticky')).toBe(false);
    });
});

describe('fill: the editor takes the height of its container', () => {
    // app-storyteller 2026-12-06: the app wrote four rules of its own for a side pane, and the toolbar still took half of it
    const css = readFileSync(join(__dirname, '../../src/styles/editor.css'), 'utf8');
    const rule = (selector: string): string => css.match(new RegExp(`${selector.replace(/[.>]/g, (c) => `\\${c}`)} \\{[^}]*\\}`))?.[0] ?? '';

    it('marks the root, is off by default, and turns sticky off', async () => {
        const fill = mount({ fill: true });
        const both = mount({ fill: true, sticky: true });
        const plain = mount({});
        await nextTick();
        expect(fill.classList.contains('tao-editor-root--fill')).toBe(true);
        expect(both.classList.contains('tao-editor-root--sticky')).toBe(false);
        expect(plain.classList.contains('tao-editor-root--fill')).toBe(false);
    });

    it('the root grows and may shrink, the host is a column, the field takes the rest and drops maxHeight', () => {
        const root = rule('.tao-editor-root--fill');
        const host = rule('.tao-editor-root--fill > .tao-editor-host');
        const field = rule('.tao-editor-root--fill > .tao-editor-host > .tao-editor');
        expect(root).toMatch(/flex: 1 1 0;/);
        expect(root).toMatch(/height: 100%;/);
        expect(root).toMatch(/min-height: 0;/);
        expect(host).toMatch(/display: flex;/);
        expect(host).toMatch(/flex-direction: column;/);
        expect(host).toMatch(/flex: 1 1 0;/);
        expect(host).toMatch(/min-height: 0;/);
        expect(field).toMatch(/flex: 1 1 0;/);
        expect(field).toMatch(/max-height: none;/);
    });
});

describe('the height in rows', () => {
    it('minRows and maxRows become heights counted in lines; maxHeight wins; nonsense is ignored', async () => {
        const rows = mount({ minRows: 3, maxRows: 8 });
        const both = mount({ maxRows: 8, maxHeight: 100 });
        const bad = mount({ minRows: 0, maxRows: Number.NaN });
        await nextTick();
        expect(rows.style.getPropertyValue('--te-min-height')).toBe('calc(3 * 1lh + 1em + 2px)');
        expect(rows.style.getPropertyValue('--te-max-height')).toBe('calc(8 * 1lh + 1em + 2px)');
        expect(both.style.getPropertyValue('--te-max-height')).toBe('100px');
        expect(bad.style.getPropertyValue('--te-min-height')).toBe('');
        expect(bad.style.getPropertyValue('--te-max-height')).toBe('');
    });
});
