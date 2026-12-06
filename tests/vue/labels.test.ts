// @vitest-environment jsdom
import { localeEn, localeRu, provideTaoLocale, setTaoLocale } from '@1337exp/taoui';
import { createApp, defineComponent, h, nextTick, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { TaoEditor, labelsEn, labelsRu } from '../../src/vue/taoui';
import { labelsFor } from '../../src/vue/taoui/labels';
import '../editor/helpers'; // jsdom has no layout: the helpers stub the rectangles the engine asks for

// The editor speaks the language of TaoUI by itself (0.5.0): the app chooses the language once, for the kit, and
// passes `labels` only for a language that does not ship or for a word of its own.
// Редактор сам говорит на языке TaoUI (0.5.0): приложение выбирает язык один раз, для набора, а `labels` передаёт
// только для языка, которого нет в пакете, или для своего слова.

const apps: App[] = [];
afterEach(() => {
    while (apps.length) apps.pop()!.unmount();
    document.body.replaceChildren();
    setTaoLocale(localeEn);
});

function mount(render: () => ReturnType<typeof h>): HTMLElement {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render });
    app.mount(host);
    apps.push(app);
    return host;
}

const toolbarNames = (host: HTMLElement): string[] => [...host.querySelectorAll('[role="toolbar"]')].map((el) => el.getAttribute('aria-label')!);
const hasButton = (host: HTMLElement, label: string): boolean =>
    [...host.querySelectorAll('.tao-editor-toolbar button')].some((b) => b.getAttribute('aria-label') === label);

describe('the texts that ship', () => {
    it('English and Russian have the same keys, and no text is empty', () => {
        expect(Object.keys(labelsRu).sort()).toEqual(Object.keys(labelsEn).sort());
        for (const set of [labelsEn, labelsRu]) {
            expect(Object.values(set).filter((text) => typeof text !== 'string' || text.trim() === '')).toEqual([]);
        }
    });

    it('Russian is not English with a few words: every text but the link placeholder is translated', () => {
        const same = Object.keys(labelsEn).filter((key) => labelsEn[key as keyof typeof labelsEn] === labelsRu[key as keyof typeof labelsRu]);
        expect(same).toEqual(['linkPlaceholder']);
    });

    it('a language tag picks them: ru and ru-* are Russian, anything else English', () => {
        expect(labelsFor('ru')).toBe(labelsRu);
        expect(labelsFor('ru-RU')).toBe(labelsRu);
        expect(labelsFor('RU-ru')).toBe(labelsRu);
        for (const code of ['en-US', 'en', 'de-DE', 'uk-UA', 'rus', 'run', '']) expect(labelsFor(code)).toBe(labelsEn);
    });

    it('cannot be changed by an app by mistake', () => {
        expect(Object.isFrozen(labelsEn)).toBe(true);
        expect(Object.isFrozen(labelsRu)).toBe(true);
    });
});

describe('TaoEditor follows the language of TaoUI', () => {
    it('English by default', async () => {
        const host = mount(() => h(TaoEditor, { modelValue: null }));
        await nextTick();
        expect(toolbarNames(host)).toEqual(['Formatting']);
        expect(hasButton(host, 'Bold')).toBe(true);
    });

    it('Russian when the kit is Russian, and it switches with the kit on a mounted editor', async () => {
        setTaoLocale(localeRu);
        const host = mount(() => h(TaoEditor, { modelValue: null }));
        await nextTick();
        expect(toolbarNames(host)).toEqual(['Форматирование']);
        expect(hasButton(host, 'Полужирный')).toBe(true);
        setTaoLocale(localeEn);
        await nextTick();
        expect(toolbarNames(host)).toEqual(['Formatting']);
    });

    it('a language given to a block (provideTaoLocale, createKitPrefs on the server) wins over the global one', async () => {
        const Ru = defineComponent({
            setup(_, { slots }) {
                provideTaoLocale(localeRu);
                return () => h('div', slots.default?.());
            },
        });
        const host = mount(() => h('div', [h(TaoEditor, { modelValue: null }), h(Ru, null, { default: () => h(TaoEditor, { modelValue: null }) })]));
        await nextTick();
        expect(toolbarNames(host)).toEqual(['Formatting', 'Форматирование']);
    });

    it('the labels prop lies on top of the shipped texts: a word of its own, the rest stays in the language of the kit', async () => {
        setTaoLocale(localeRu);
        const host = mount(() => h(TaoEditor, { modelValue: null, labels: { bold: 'Жирный' } }));
        await nextTick();
        expect(hasButton(host, 'Жирный')).toBe(true);
        expect(hasButton(host, 'Курсив')).toBe(true);
        expect(toolbarNames(host)).toEqual(['Форматирование']);
    });
});
