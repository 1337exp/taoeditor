/**
 * TaoEditor: the editable field for our ecosystem, built from TaoUI components (toolbar, toggle buttons, input),
 * with `v-model` and a `change` event. The document in and out is our stored tree.
 * This is the only place that imports TaoUI; the engine and the viewer know nothing about it.
 *
 *   <TaoEditor v-model="doc" profile="comment" submit="mod-enter" @send="post" />
 *
 * Import the styles once: TaoUI's own, then `content.css`, `editor.css`, `taoui.css` of this package, and the
 * engine's `prosemirror-view/style/prosemirror.css`.
 *
 * TaoEditor — редактируемое поле нашей экосистемы из компонентов TaoUI (панель, кнопки-переключатели, поле), с
 * `v-model` и событием `change`. Документ на входе и выходе — наше хранимое дерево.
 * Единственное место, которое импортирует TaoUI; движок и показ о нём не знают.
 */
import {
    TaoAvatar,
    TaoButton,
    TaoColorInput,
    TaoIcon,
    TaoInput,
    TaoToolbar,
    TaoToolbarGroup,
    TaoToolbarSeparator,
    registerTaoIcons,
    useTaoLocale,
    type TaoSize,
} from '@1337exp/taoui';
import { defineComponent, getCurrentInstance, h, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, shallowRef, watch, type PropType, type VNode } from 'vue';
import { SIZES, emptyDoc, resolveProfile, type Doc, type Profile, type ProfileName } from '../../core';
import { createEditor, type EditorHandle, type MentionTrigger, type SubmitMode, type TableCommand } from '../../editor';
import { DEFAULT_EMOJI } from './emoji';
import { labelsFor, type TaoEditorLabels } from './labels';
import { PALETTE } from './palette';

// Icons in TaoUI's own style (24 grid, strokes). Names must not start with `tao-`.
registerTaoIcons({
    'te-bold': { body: '<path d="M7.5 5h5a3.2 3.2 0 010 6.5h-5zM7.5 11.5h5.8a3.3 3.3 0 010 7H7.5z"/>' },
    'te-italic': { body: '<path d="M10 5h7M7 19h7M14.5 5l-5 14"/>' },
    'te-superscript': { body: '<path d="M4 9l7 8M11 9l-7 8"/><path d="M15 6.5c0-1 .8-1.7 1.9-1.7S19 5.5 19 6.5c0 1.8-4 2.6-4 4.5h4"/>' },
    'te-subscript': { body: '<path d="M4 6l7 8M11 6l-7 8"/><path d="M15 16.5c0-1 .8-1.7 1.9-1.7S19 15.5 19 16.5c0 1.8-4 2.6-4 4.5h4"/>' },
    'te-strike': {
        body: '<path d="M4.5 12h15"/><path d="M16.5 7.5C16 6.4 14.5 5.5 12 5.5c-2.6 0-4.3 1.1-4.3 2.9 0 1.2.9 2 2.6 2.6M8 16.5c.6 1.2 2 2 4.2 2 2.7 0 4.3-1.1 4.3-2.9 0-.6-.2-1.1-.7-1.6"/>',
    },
    'te-emoji': { body: '<circle cx="12" cy="12" r="8.5"/><path d="M8.6 14.2c.8 1.3 2 2 3.4 2s2.6-.7 3.4-2"/><path d="M9.4 9.8h.01M14.6 9.8h.01"/>' },
    'te-underline': { body: '<path d="M7 5v6a5 5 0 0010 0V5"/><path d="M5 20h14"/>' },
    'te-list-ordered': { body: '<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M4.5 5.6l1.2-.7v4M4.2 14.6c.3-.9 2.5-1 2.5.4 0 .8-2.6 1.5-2.6 2.9h2.8"/>' },
    'te-list-bullet': { body: '<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>' },
    'te-indent': { body: '<path d="M4 6.5h16M12 12h8M4 17.5h16"/><path d="M4 9.5l3 2.5-3 2.5"/>' },
    'te-outdent': { body: '<path d="M4 6.5h16M12 12h8M4 17.5h16"/><path d="M7 9.5L4 12l3 2.5"/>' },
    'te-quote': { body: '<path d="M9.5 8.5C7 9 5.5 10.7 5.5 13v3.5H10V13H7.5M18.5 8.5c-2.5.5-4 2.2-4 4.5v3.5H19V13h-2.5"/>' },
    'te-clear': { body: '<path d="M5 5.5h10M10 5.5l-2 13M8 18.5h3"/><path d="M14.5 14l5.5 5.5M20 14l-5.5 5.5"/>' },
    'te-heading': { body: '<path d="M5 6v12M13 6v12M5 12h8"/><path d="M16.5 10l2-1v9"/>' },
    'te-size': { body: '<path d="M3 8V6h10v2M8 6v11M6 17h4M14 11v-1.5h7V11M17.5 9.5V17M16 17h3"/>' },
    'te-align-justify': { body: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>', grid: true },
    'te-color': { body: '<path d="M6.5 15.5L12 4.5l5.5 11M8.4 11.5h7.2"/><path d="M5 20h14"/>' },
    'te-code': { body: '<path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/>' },
    'te-code-block': { body: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M10 9.5L7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5"/>' },
    // two lines of text with a break between them / две строки текста и граница между ними
    'te-divider': { body: '<path d="M4 5.5h16M4 18.5h16"/><path stroke-width="2.8" d="M7 12h.01M12 12h.01M17 12h.01"/>' },
    'te-table': { body: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10 5v14"/>' },
    'te-dots': { body: '<path stroke-width="3.6" d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>' },
    'te-trash': { body: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/>' },
    'te-spoiler': {
        body: '<path d="M4 4l16 16"/><path d="M10.2 6.2A9 9 0 0112 6c4.5 0 7.5 3.6 8.5 6a12.5 12.5 0 01-2.6 3.5M6.5 8C4.9 9.2 3.8 10.8 3.5 12c1 2.4 4 6 8.5 6 1.3 0 2.5-.3 3.5-.8"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
    },
    // a tag: the text names something of the app
    'te-ref': { body: '<path d="M4 12.2V5.5A1.5 1.5 0 015.5 4h6.7l7.3 7.3a1.5 1.5 0 010 2.1l-6.1 6.1a1.5 1.5 0 01-2.1 0z"/><path d="M8.5 8.5h.01"/>' },
    'te-link': {
        body: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    },
});

/** One person in the list shown after `@`. `id` is what is stored, `label` what the text shows. */
export interface MentionItem {
    id: string;
    label: string;
    /** A second line: a login, a role. */
    hint?: string;
}

/**
 * One thing a ref can point at (a character, a place), in the list of «Link» and of `@` when the editor takes refs. `id` is what is
 * stored, `label` what the list shows and `@` puts in. `icon` is a TaoIcon name, `avatar` a picture (one of them is shown).
 * То, на что может указывать метка (персонаж, место): в списке «Связать» и `@`. `id` хранится, `label` виден в списке и
 * вставляется по `@`. `icon` имя TaoIcon, `avatar` картинка (показывается одно из них).
 */
export interface RefItem extends MentionItem {
    icon?: string;
    avatar?: string;
}

/** What the tooltip of a ref says: its name now, or that it is gone (`missing`, or nothing returned). / Что говорит подсказка метки. */
export interface RefInfo {
    label: string;
    hint?: string;
    missing?: boolean;
}

let listCounter = 0;

/** The size picker for a new table: this many columns and rows to point at. */
const GRID_COLUMNS = 8;
const GRID_ROWS = 6;

/** The table menu: what runs, what it is called, and its icon. A gap between the groups. */
const TABLE_MENU: readonly (readonly [TableCommand, keyof TaoEditorLabels, string | undefined])[] = [
    ['addRowBefore', 'tableRowAbove', 'tao-plus'],
    ['addRowAfter', 'tableRowBelow', 'tao-plus'],
    ['deleteRow', 'tableRowDelete', 'te-trash'],
    ['addColumnBefore', 'tableColumnBefore', 'tao-plus'],
    ['addColumnAfter', 'tableColumnAfter', 'tao-plus'],
    ['deleteColumn', 'tableColumnDelete', 'te-trash'],
    ['toggleHeaderRow', 'tableHeaderRow', undefined],
    ['deleteTable', 'tableDelete', 'te-trash'],
];

/** Rows of text as a height: that many lines, plus the padding (1em) and the border (2px) of the field. Nonsense is ignored. */
const rowsHeight = (rows: number): string | undefined => (Number.isFinite(rows) && rows >= 1 ? `calc(${Math.floor(rows)} * 1lh + 1em + 2px)` : undefined);

function sizeStyle(minRows: number | undefined, maxRows: number | undefined, maxHeight: number | string | undefined): Record<string, string> | undefined {
    const style: Record<string, string> = {};
    const min = minRows === undefined ? undefined : rowsHeight(minRows);
    // a custom property holds any text: a number is px, a string is a CSS length (the app's own, not checked)
    const max = maxHeight !== undefined ? (typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight) : maxRows === undefined ? undefined : rowsHeight(maxRows);
    if (min) style['--te-min-height'] = min;
    if (max) style['--te-max-height'] = max;
    return Object.keys(style).length > 0 ? style : undefined;
}

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const key = (letter: string, shift = false, alt = false): string =>
    mac ? `${shift ? '⇧' : ''}${alt ? '⌥' : ''}⌘${letter}` : `${'Ctrl+'}${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${letter}`;

/**
 * A button of the toolbar, named by its key in the labels. / Кнопка панели, названная своим ключом в текстах.
 */
export type ToolName =
    | 'undo'
    | 'redo'
    | 'blockStyle'
    | 'size'
    | 'bold'
    | 'italic'
    | 'underline'
    | 'strike'
    | 'superscript'
    | 'subscript'
    | 'code'
    | 'codeBlock'
    | 'spoiler'
    | 'link'
    | 'ref'
    | 'colors'
    | 'align'
    | 'numbered'
    | 'bulleted'
    | 'outdent'
    | 'indent'
    | 'quote'
    | 'table'
    | 'divider'
    | 'clear';

/**
 * The toolbar: groups of buttons, in order, with a separator between the groups; the first group never folds into «More».
 * A button shows only where the profile has it (and «Link to…» only with `refs`); a button left out is not shown, its shortcut
 * still works. Empty groups go.
 * Панель: группы кнопок по порядку, между группами разделитель; первая группа никогда не уходит в «Ещё». Кнопка видна, только
 * если она есть в профиле («Связать» только с `refs`); не названная кнопка не показывается, её сочетание клавиш работает.
 */
export type ToolbarLayout = readonly (readonly ToolName[])[];

/** The toolbar by default, in the order of Gmail's bar. / Панель по умолчанию, в порядке панели Gmail. */
export const DEFAULT_TOOLBAR: ToolbarLayout = [
    ['undo', 'redo'],
    ['blockStyle', 'size'],
    ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'code', 'codeBlock', 'spoiler', 'link', 'ref', 'colors'],
    ['align', 'numbered', 'bulleted', 'outdent', 'indent', 'quote', 'table', 'divider'],
    ['clear'],
];

const MARK_BUTTONS: readonly { mark: ToolName; icon: string; shortcut?: string }[] = [
    { mark: 'bold', icon: 'te-bold', shortcut: key('B') },
    { mark: 'italic', icon: 'te-italic', shortcut: key('I') },
    { mark: 'underline', icon: 'te-underline', shortcut: key('U') },
    { mark: 'strike', icon: 'te-strike', shortcut: key('X', true) },
    { mark: 'superscript', icon: 'te-superscript', shortcut: key('.') },
    { mark: 'subscript', icon: 'te-subscript', shortcut: key(',') },
    { mark: 'code', icon: 'te-code', shortcut: key('E') },
    { mark: 'spoiler', icon: 'te-spoiler', shortcut: key('P', true) },
];

/** How long the pointer rests on a ref before its tooltip shows (ms). / Сколько курсор стоит на связи до подсказки. */
const TIP_DELAY = 300;

export const TaoEditor = defineComponent({
    name: 'TaoEditor',
    props: {
        /** The document (`v-model`). `null` is an empty one. / Документ (`v-model`). */
        modelValue: { type: Object as PropType<Doc | null>, default: null },
        /** What the document may contain. / Что может содержать документ. */
        /** A ready profile (`chat`, `comment`, `article`) or your own (`withoutFeatures`, `defineProfile`): what the project uses. */
        profile: { type: [String, Object] as PropType<ProfileName | Profile>, default: 'comment' },
        /** What sends: `enter` (chat), `mod-enter` (comment), `none`. / Что отправляет. */
        submit: { type: String as PropType<SubmitMode>, default: 'none' },
        placeholder: { type: String, default: '' },
        /** Accessible name of the text box. / Доступное имя поля. */
        label: { type: String, default: undefined },
        /** Size of the toolbar, the emoji list and the link row: `small` / `medium` / `large`. Without it the size of the ancestors (medium). */
        size: { type: String as PropType<TaoSize>, default: undefined },
        /** A gap between paragraphs (an article) or none (a mail client, a chat). Without it: by profile, `article` only. */
        spaced: { type: Boolean, default: undefined },
        /** Show the formatting toolbar. / Показывать панель форматирования. */
        toolbar: { type: Boolean, default: true },
        /**
         * The toolbar stays at the top of the screen while the page scrolls past a long text (an article), as long as the editor is in view.
         * `--te-sticky-top` is the distance from the top (for a page with its own fixed header). Not for `floating`.
         * Панель остаётся наверху экрана, пока страница прокручивается мимо длинного текста (статья), пока редактор виден.
         * `--te-sticky-top` расстояние от верха (если у страницы своя фиксированная шапка). Не для `floating`.
         */
        sticky: { type: Boolean, default: false },
        /**
         * The text area grows up to this height and then scrolls inside (a number is px, a string is any CSS length). Without it the field
         * grows with the text and the page scrolls. The same as setting `--te-max-height` on the component.
         * Поле растёт до этой высоты, дальше текст прокручивается внутри (число в px, строка любая CSS-длина). Без неё поле
         * растёт вместе с текстом, а прокручивается страница. То же, что `--te-max-height` на компоненте.
         */
        maxHeight: { type: [Number, String] as PropType<number | string>, default: undefined },
        /**
         * The height in lines of text instead of pixels: a chat starts at 1 line and grows to 8, a comment at 3 to 12. Counted with the line
         * height of the text (the `lh` unit: Chrome 109, Firefox 120, Safari 16.4); `maxHeight` wins over `maxRows`.
         * Высота в строках текста, а не в пикселях: чат начинается с 1 строки и растёт до 8, комментарий с 3 до 12. Считается по высоте
         * строки текста (единица `lh`: Chrome 109, Firefox 120, Safari 16.4); `maxHeight` главнее `maxRows`.
         */
        minRows: { type: Number, default: undefined },
        maxRows: { type: Number, default: undefined },
        /**
         * The editor takes the height of its container (a side pane, a page of notes): the toolbar keeps its own height, the field takes
         * the rest and scrolls inside. The container is a flex column (the editor grows in it) or a box with a height. Instead of
         * `sticky`, `maxHeight` and `maxRows`, which it overrides.
         * Редактор занимает высоту контейнера (боковая колонка, страница заметок): панель держит свою высоту, поле берёт остальное и
         * прокручивается внутри. Контейнер это flex-колонка (редактор в ней растёт) или блок с высотой. Вместо `sticky`, `maxHeight`
         * и `maxRows`, их он перекрывает.
         */
        fill: { type: Boolean, default: false },
        /** The toolbar floats over the selection instead of standing above the field. / Панель висит над выделением. */
        floating: { type: Boolean, default: false },
        /**
         * Which buttons the toolbar has and in what groups (`ToolbarLayout`): `[['ref'], ['undo', 'redo'], ['bold', 'italic']]`.
         * The first group never folds into «More». Without it `DEFAULT_TOOLBAR`.
         * Какие кнопки в панели и какими группами: первая группа никогда не уходит в «Ещё». Без него `DEFAULT_TOOLBAR`.
         */
        tools: { type: Array as PropType<ToolbarLayout>, default: undefined },
        /**
         * Looks people up for `@`: gets what was typed after it, returns people (now or as a promise). Without it `@` is
         * just a character. The app decides who may be mentioned and must check the ids it receives.
         * Ищет людей для `@`: получает набранное после неё, возвращает людей (сразу или промисом). Без неё `@` — обычный
         * символ. Кого можно упомянуть, решает приложение; полученные id оно обязано проверять.
         */
        mentions: { type: Function as PropType<(query: string) => MentionItem[] | Promise<MentionItem[]>>, default: undefined },
        /**
         * Looks up what a ref can point at (0.7.0, a profile with the `ref` mark, `article`): gets a query, returns items now or as a
         * promise. With it the toolbar has «Link» (Ctrl/Cmd+Shift+L) for the selected text, and `@` puts in the chosen name as text
         * with a ref, unless `mentions` is set (then `@` is for people). The app must check the ids it receives.
         * Ищет, на что может указывать метка: получает запрос, возвращает варианты сразу или промисом. С ней в панели есть «Связать»
         * для выделенного текста, а `@` вставляет выбранное имя текстом с меткой, если не задан `mentions` (тогда `@` для людей).
         */
        refs: { type: Function as PropType<(query: string) => RefItem[] | Promise<RefItem[]>>, default: undefined },
        /**
         * What a ref is now, for the tooltip on hover and the «Link» list: `{ label, hint?, missing? }`; `missing` or nothing
         * returned says «not found» (the thing was deleted). Without it the tooltip has only the «Open» button (with `@ref-open`).
         * Что сейчас за меткой, для подсказки при наведении: `missing` или пустой ответ дают «не найдено».
         */
        refInfo: { type: Function as PropType<(id: string) => RefInfo | null | undefined>, default: undefined },
        /**
         * Show refs with a quiet dotted line (default). `false` hides it until the pointer is over the text («Show links» in the app).
         * Показывать метки тихим пунктиром (по умолчанию). `false` прячет его, пока над текстом нет указателя.
         */
        showRefs: { type: Boolean, default: true },
        /** A button in the corner of the field with a list of emoji (plain text). / Кнопка эмодзи в углу поля. */
        emoji: { type: Boolean, default: false },
        /** Own emoji for the picker. / Свои эмодзи для выбора. */
        emojiList: { type: Array as PropType<readonly string[]>, default: undefined },
        readonly: { type: Boolean, default: false },
        disabled: { type: Boolean, default: false },
        /**
         * Own texts (any subset), on top of the ones that ship for the language of TaoUI (`labelsRu` for `ru`, else
         * `labelsEn`). / Свои тексты (любая часть) поверх набора языка TaoUI (`labelsRu` для `ru`, иначе `labelsEn`).
         */
        labels: { type: Object as PropType<Partial<TaoEditorLabels>>, default: undefined },
    },
    emits: {
        'update:modelValue': (_doc: Doc) => true,
        change: (_doc: Doc) => true,
        /** Enter (or Ctrl/Cmd+Enter, per `submit`) with a non-empty document. */
        send: (_doc: Doc) => true,
        focus: () => true,
        blur: () => true,
        /** Open what a ref points at: Ctrl/Cmd+click on it, or «Open» in its tooltip or in the «Link» popup. */
        'ref-open': (_id: string) => true,
    },
    setup(props, { emit, expose }) {
        const host = ref<HTMLElement | null>(null);
        const tick = ref(0); // bumps on every editor update: the toolbar reads the state again
        const editor = shallowRef<EditorHandle | null>(null);
        // the language of TaoUI here (a provided one first): it picks the texts that ship with the package
        const locale = useTaoLocale();
        const linkOpen = ref(false);
        const linkHref = ref('');
        const linkError = ref(false);

        // Mentions: the engine says where the caret is in `@query`, the list and its data are ours.
        const listId = `tao-editor-people-${++listCounter}`;
        const trigger = shallowRef<MentionTrigger | null>(null);
        const people = shallowRef<readonly MentionItem[]>([]);
        const chosen = ref(0);
        const suggestAt = ref({ x: 0, y: 0 });
        let lookup = 0; // only the latest answer counts
        const emojiOpen = ref(false);
        const colorsOpen = ref(false);
        const colorsPos = ref<{ left: number; top: number } | null>(null); // where the popup is, measured after it is drawn
        const alignOpen = ref(false);
        const alignPos = ref<{ left: number; top: number } | null>(null);
        const sizeOpen = ref(false);
        const sizePos = ref<{ left: number; top: number } | null>(null);
        const styleOpen = ref(false);
        const stylePos = ref<{ left: number; top: number } | null>(null);
        const tableOpen = ref(false);
        const tablePos = ref<{ left: number; top: number } | null>(null);
        // «Link»: a search over what refs can point at, for the selection or the ref at the caret
        const refsOpen = ref(false);
        const refsPos = ref<{ left: number; top: number } | null>(null);
        const refQuery = ref('');
        const refItems = shallowRef<readonly RefItem[]>([]);
        const refChosen = ref(0);
        const refSearched = ref(false); // an answer came: "nothing found" is said only then
        let refLookup = 0;
        const refsListId = `${listId}-refs`;
        // the tooltip of the ref under the pointer
        const refTip = ref<{ id: string; left: number; top: number } | null>(null);
        let tipTimer: ReturnType<typeof setTimeout> | undefined;
        const instance = getCurrentInstance();
        const listensOpen = (): boolean => !!instance?.vnode.props && ('onRefOpen' in instance.vnode.props || 'onRef-open' in instance.vnode.props);
        // The table menu opens from the toolbar button or from a small button at the corner of the cell with the caret
        // (a long table may be far from the toolbar). The popup is placed under whichever opened it.
        const tableFrom = ref<'toolbar' | 'cell'>('toolbar');
        const cellAnchor = ref<{ left: number; top: number } | null>(null);
        const anchors = new Map<string, HTMLElement>(); // the toolbar button that opened each popup, by its class
        const gridAt = ref({ row: 0, column: 0 }); // the corner of the size picker that is pointed at
        // One popup at a time: opening one closes the others.
        const closeMenus = (): void => {
            emojiOpen.value = false;
            colorsOpen.value = false;
            alignOpen.value = false;
            sizeOpen.value = false;
            styleOpen.value = false;
            tableOpen.value = false;
            refsOpen.value = false;
        };
        const toggleMenu = (which: 'colors' | 'align' | 'size' | 'style' | 'table' | 'refs'): void => {
            const open = { colors: colorsOpen, align: alignOpen, size: sizeOpen, style: styleOpen, table: tableOpen, refs: refsOpen }[which];
            const was = open.value;
            closeMenus();
            open.value = !was;
            gridAt.value = { row: 0, column: 0 };
            const pos = { colors: colorsPos, align: alignPos, size: sizePos, style: stylePos, table: tablePos, refs: refsPos }[which];
            pos.value = null; // measured again after it is drawn
        };

        // The floating panel: where the selection is (relative to this component), and how big the panel is.
        const root = ref<HTMLElement | null>(null);
        const floatEl = ref<HTMLElement | null>(null);
        const focused = ref(false);
        const anchor = ref({ x: 0, top: 0, bottom: 0 });
        const panelSize = ref({ w: 0, h: 0 });
        const place = (): void => {
            const handle = editor.value;
            const box = root.value;
            if (!handle || !box) return;
            const { from, to, empty } = handle.view.state.selection;
            if (empty) return;
            try {
                const a = handle.view.coordsAtPos(from);
                const b = handle.view.coordsAtPos(to);
                const r = box.getBoundingClientRect();
                const oneLine = Math.abs(a.top - b.top) < 2;
                anchor.value = { x: (oneLine ? (a.left + b.left) / 2 : a.left) - r.left, top: a.top - r.top, bottom: b.bottom - r.top };
            } catch {
                // no layout (a test, a hidden element): the panel stays where it was
            }
        };

        const placeCell = (): void => {
            const handle = editor.value;
            const box = root.value;
            if (!handle || !box || !handle.inTable()) {
                cellAnchor.value = null;
                return;
            }
            try {
                const at = handle.view.domAtPos(handle.view.state.selection.from).node;
                const cell = (at instanceof Element ? at : at.parentElement)?.closest('td, th');
                if (!cell) {
                    cellAnchor.value = null;
                    return;
                }
                const c = cell.getBoundingClientRect();
                const r = box.getBoundingClientRect();
                const next = { left: c.right - r.left - 30, top: c.top - r.top + 2 };
                const now = cellAnchor.value;
                // only when it moved: the same place again would draw again for ever
                if (!now || Math.abs(now.left - next.left) > 0.5 || Math.abs(now.top - next.top) > 0.5) cellAnchor.value = next;
            } catch {
                cellAnchor.value = null; // no layout (a test): no button
            }
        };

        // `@` serves people when `mentions` is set, else refs when `refs` is set and the profile has them
        const atRefs = (): boolean => !props.mentions && !!props.refs && (resolveProfile(props.profile).marks as readonly string[]).includes('ref');
        const choose = (item: MentionItem): void => {
            const at = trigger.value;
            const put = { id: item.id, label: item.label };
            if (!at || !(atRefs() ? editor.value?.insertRef(at, put) : editor.value?.insertMention(at, put))) return;
            trigger.value = null;
            people.value = [];
            editor.value?.focus();
        };

        // the list after @ goes under the @
        const placeSuggest = (at: MentionTrigger): void => {
            const handle = editor.value;
            const box = root.value;
            if (!handle || !box) return;
            try {
                const c = handle.view.coordsAtPos(at.from);
                const r = box.getBoundingClientRect();
                const next = { x: c.left - r.left, y: c.bottom - r.top };
                const now = suggestAt.value;
                if (Math.abs(now.x - next.x) > 0.5 || Math.abs(now.y - next.y) > 0.5) suggestAt.value = next;
            } catch {
                // no layout: the list stays where it was
            }
        };
        const onTrigger = (at: MentionTrigger | null): void => {
            trigger.value = at;
            const my = ++lookup;
            if (!at) {
                people.value = [];
                return;
            }
            placeSuggest(at);
            Promise.resolve((props.mentions ?? (atRefs() ? props.refs : undefined))?.(at.query) ?? [])
                .then((list) => {
                    if (my !== lookup) return;
                    people.value = list.slice(0, 8);
                    chosen.value = 0;
                })
                .catch(() => {
                    if (my === lookup) people.value = [];
                });
        };

        const onMentionKey = (event: KeyboardEvent): boolean => {
            const list = people.value;
            if (!trigger.value || list.length === 0) return false;
            if (event.key === 'ArrowDown') chosen.value = (chosen.value + 1) % list.length;
            else if (event.key === 'ArrowUp') chosen.value = (chosen.value + list.length - 1) % list.length;
            else choose(list[chosen.value]); // Enter, Tab
            return true;
        };

        const findRefs = (query: string): void => {
            const my = ++refLookup;
            Promise.resolve(props.refs?.(query) ?? [])
                .then((list) => {
                    if (my !== refLookup) return;
                    refItems.value = list.slice(0, 8);
                    refChosen.value = 0;
                    refSearched.value = true;
                })
                .catch(() => {
                    if (my === refLookup) refItems.value = [];
                });
        };
        const refsInput = ref<HTMLElement | null>(null);
        // Opens the list for the selection (searching for the selected words) or for the ref the caret is in.
        const openRefs = (): void => {
            const handle = editor.value;
            if (!handle || !props.refs) return;
            const { from, to, empty } = handle.view.state.selection;
            const current = handle.refAt();
            if (empty && !current) return;
            const was = refsOpen.value;
            toggleMenu('refs');
            if (was) return;
            const words = empty ? '' : handle.view.state.doc.textBetween(from, to, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);
            refQuery.value = words;
            refItems.value = [];
            refSearched.value = false;
            findRefs(words);
            // after the button gave the focus back to the text: the search field takes it
            void nextTick(() => refsInput.value?.querySelector('input')?.focus());
        };
        const closeRefs = (): void => {
            refsOpen.value = false;
            editor.value?.focus();
        };
        const pickRef = (item: RefItem): void => {
            editor.value?.setRef(item.id);
            closeRefs();
        };

        // The tooltip: shown under a ref the pointer rests on, kept while the pointer goes over to it. It is for reading:
        // it keeps quiet while the text is being worked on (a popup of the editor is open, the list after @ is up, some text
        // is selected) and goes at once when that starts. It waits a moment before it shows, so a pointer passing over the
        // words does not flash cards; from one ref to the next, with a tooltip already up, it moves at once.
        let tipSpan: HTMLElement | null = null;
        const tipBlocked = (): boolean =>
            linkOpen.value ||
            emojiOpen.value ||
            colorsOpen.value ||
            alignOpen.value ||
            sizeOpen.value ||
            styleOpen.value ||
            tableOpen.value ||
            refsOpen.value ||
            !!trigger.value ||
            !(editor.value?.view.state.selection.empty ?? true);
        const dropTip = (): void => {
            clearTimeout(tipTimer);
            tipSpan = null;
            refTip.value = null;
        };
        const showTip = (span: HTMLElement): void => {
            if (!span.getAttribute('data-ref') || tipBlocked()) return;
            clearTimeout(tipTimer);
            if (refTip.value && tipSpan === span) return; // still over the ref it is shown for
            tipTimer = setTimeout(
                () => {
                    const box = root.value;
                    const id = span.getAttribute('data-ref');
                    if (!box || !id || !span.isConnected || tipBlocked()) return;
                    const s = span.getBoundingClientRect();
                    const r = box.getBoundingClientRect();
                    tipSpan = span;
                    refTip.value = { id, left: Math.max(0, s.left - r.left), top: s.bottom - r.top + 4 };
                },
                refTip.value ? 0 : TIP_DELAY,
            );
        };
        const hideTip = (): void => {
            clearTimeout(tipTimer);
            tipTimer = setTimeout(dropTip, 250);
        };
        // the text is being worked on: no tooltip (the selection is read again on every update of the editor)
        watch(
            () => (tick.value, tipBlocked()),
            (blocked) => {
                if (blocked) dropTip();
            },
        );

        const build = (doc: Doc | null | undefined): void => {
            editor.value?.destroy();
            trigger.value = null;
            people.value = [];
            const handle = createEditor(host.value!, {
                profile: props.profile,
                doc: doc ?? undefined,
                submit: props.submit,
                mentions: props.mentions || atRefs() ? { onTrigger, onKey: onMentionKey, as: props.mentions ? 'mention' : 'ref' } : undefined,
                placeholder: props.placeholder,
                label: props.label,
                class: (props.spaced ?? resolveProfile(props.profile).spaced ?? false) ? 'tao-prose' : 'tao-prose tao-compact',
                readOnly: props.readonly || props.disabled,
                onChange: (next) => {
                    emit('update:modelValue', next);
                    emit('change', next);
                },
                onSend: (next) => emit('send', next),
                onUpdate: () => {
                    place();
                    placeCell();
                    tick.value++;
                },
            });
            handle.view.dom.addEventListener('focus', () => emit('focus'));
            handle.view.dom.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') closeMenus();
                // typing: the tooltip goes (a modifier alone keeps it: Ctrl/Cmd is the start of a Ctrl/Cmd+click)
                if (!['Control', 'Meta', 'Shift', 'Alt'].includes(event.key)) dropTip();
                // «Link»: Ctrl/Cmd+Shift+L. By the place of the key (the same on any layout), or by the letter and the key code: an event
                // a tool sends may have no `code`, and its Shift may be only in the capital letter
                const isL = event.code === 'KeyL' || event.key === 'l' || event.key === 'L' || event.keyCode === 76;
                const shifted = event.shiftKey || event.key === 'L';
                if (isL && shifted && !event.altKey && (mac ? event.metaKey : event.ctrlKey) && props.refs && handle.schema.marks.ref) {
                    event.preventDefault();
                    openRefs();
                }
            });
            // a click puts the caret; Ctrl/Cmd+click opens what the ref points at
            handle.view.dom.addEventListener('click', (event) => {
                if (!(event.ctrlKey || event.metaKey)) return;
                const span = (event.target as Element | null)?.closest?.('.tao-ref[data-ref]');
                const id = span?.getAttribute('data-ref');
                if (!id) return;
                event.preventDefault();
                emit('ref-open', id);
            });
            handle.view.dom.addEventListener('mouseover', (event) => {
                // a held button is a selection being dragged: no tooltip on the way
                if ((!props.refInfo && !listensOpen()) || event.buttons) return;
                const span = (event.target as Element | null)?.closest?.('.tao-ref[data-ref]');
                if (span instanceof HTMLElement) showTip(span);
            });
            handle.view.dom.addEventListener('mouseout', (event) => {
                if ((event.target as Element | null)?.closest?.('.tao-ref[data-ref]')) hideTip();
            });
            handle.view.dom.addEventListener('blur', () => emit('blur'));
            editor.value = handle;
            tick.value++;
        };

        onMounted(() => build(props.modelValue));
        // The popups (colours, alignment, size) are overlays: each is placed under its button, or above it when there is no room
        // below, and kept inside the component. Measured after drawing; shown only once measured.
        const menus = [
            { open: () => colorsOpen.value, button: '.tao-editor-colors-button', popup: '.tao-editor-colors', pos: colorsPos },
            { open: () => alignOpen.value, button: '.tao-editor-align-button', popup: '.tao-editor-align', pos: alignPos },
            { open: () => sizeOpen.value, button: '.tao-editor-size-button', popup: '.tao-editor-size', pos: sizePos },
            { open: () => styleOpen.value, button: '.tao-editor-style-button', popup: '.tao-editor-style', pos: stylePos },
            { open: () => tableOpen.value, button: '.tao-editor-table-button', popup: '.tao-editor-table', pos: tablePos },
            { open: () => refsOpen.value, button: '.tao-editor-ref-button', popup: '.tao-editor-refs', pos: refsPos },
        ];
        const placeMenus = (): void => {
            const box = root.value;
            if (!box) return;
            for (const menu of menus) {
                if (!menu.open()) continue;
                const selector = menu.pos === tablePos && tableFrom.value === 'cell' ? '.tao-editor-cell-button' : menu.button;
                const pressed = anchors.get(selector.slice(1));
                const button = pressed?.isConnected ? pressed : box.querySelector<HTMLElement>(selector);
                const popup = box.querySelector<HTMLElement>(menu.popup);
                if (!button || !popup) continue;
                // placed in what holds it: the component, or the sticky bar with the toolbar
                const base = popup.offsetParent instanceof HTMLElement && box.contains(popup.offsetParent) ? popup.offsetParent : box;
                const area = base.getBoundingClientRect();
                const at = button.getBoundingClientRect();
                // a button in the overflow panel of the toolbar: the popup goes below the whole panel, not under the button (the panel is above it)
                const around = button.closest('.tao-toolbar__menu')?.getBoundingClientRect() ?? at;
                const roomBelow = window.innerHeight - around.bottom;
                const above = roomBelow < popup.offsetHeight + 8 && around.top > roomBelow;
                const left = Math.max(0, Math.min(at.left - area.left, area.width - popup.offsetWidth));
                const top = above ? around.top - area.top - popup.offsetHeight - 4 : around.bottom - area.top + 4;
                const now = menu.pos.value;
                // only when it moved: setting the same place again would draw again for ever
                if (!now || Math.abs(now.left - left) > 0.5 || Math.abs(now.top - top) > 0.5) menu.pos.value = { left, top };
            }
        };
        onUpdated(placeMenus);
        // The page or a box around it scrolled, or the window changed: the component moved, but a sticky toolbar did not.
        // The open popup follows its button again, the list after @ its @; the tooltip of a ref goes (the pointer is
        // no longer over it).
        const onScroll = (): void => {
            placeMenus();
            if (trigger.value) placeSuggest(trigger.value);
            if (refTip.value || tipSpan) dropTip();
        };
        onMounted(() => {
            window.addEventListener('scroll', onScroll, { capture: true, passive: true });
            window.addEventListener('resize', onScroll, { passive: true });
        });
        onUpdated(() => {
            const el = floatEl.value;
            if (el && (el.offsetWidth !== panelSize.value.w || el.offsetHeight !== panelSize.value.h)) {
                panelSize.value = { w: el.offsetWidth, h: el.offsetHeight };
            }
        });
        // A press anywhere except the list and its button closes it, the text field included: pressing into the text
        // means "back to typing", and it does not change the focus (it is in the editor already), so the focus cannot tell.
        const closeOnOutside = (event: PointerEvent): void => {
            const target = event.target as Element | null;
            if (!target?.closest?.('.tao-editor-emoji, .tao-editor-emoji-button')) emojiOpen.value = false;
            // the custom colour field opens its own popup in <body>: a press in it is not outside
            if (!target?.closest?.('.tao-editor-colors, .tao-editor-colors-button, .tao-popover__panel')) colorsOpen.value = false;
            if (!target?.closest?.('.tao-editor-align, .tao-editor-align-button')) alignOpen.value = false;
            if (!target?.closest?.('.tao-editor-size, .tao-editor-size-button')) sizeOpen.value = false;
            if (!target?.closest?.('.tao-editor-style, .tao-editor-style-button')) styleOpen.value = false;
            if (!target?.closest?.('.tao-editor-table, .tao-editor-table-button, .tao-editor-cell-button')) tableOpen.value = false;
            if (!target?.closest?.('.tao-editor-refs, .tao-editor-ref-button')) refsOpen.value = false;
        };
        watch(() => emojiOpen.value || colorsOpen.value || alignOpen.value || sizeOpen.value || styleOpen.value || tableOpen.value || refsOpen.value, (open) => {
            if (open) document.addEventListener('pointerdown', closeOnOutside, true);
            else document.removeEventListener('pointerdown', closeOnOutside, true);
        });
        onBeforeUnmount(() => {
            document.removeEventListener('pointerdown', closeOnOutside, true);
            window.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('resize', onScroll);
            clearTimeout(tipTimer);
            editor.value?.destroy();
            editor.value = null;
        });

        // The parent changed the document: replace it, unless it is what the editor already holds (the echo of our own
        // update:modelValue), so typing never loses the caret or the undo history. A popup about the old text (the list
        // after @, «Link to…», a link, colours) goes with it: what it would change is not there any more.
        // Родитель сменил документ: заменить, если это не эхо нашего же update:modelValue. Всплывающее про старый текст
        // уходит вместе с ним: того, что оно поменяло бы, больше нет.
        watch(
            () => props.modelValue,
            (next) => {
                const handle = editor.value;
                if (!handle) return;
                if (JSON.stringify(next ?? emptyDoc()) === JSON.stringify(handle.getDoc())) return;
                handle.setDoc(next ?? emptyDoc());
                closeMenus();
                linkOpen.value = false;
                trigger.value = null;
                people.value = [];
            },
        );
        // These are fixed when the engine is built: rebuild, keeping the document.
        watch(
            () => [props.profile, props.spaced, props.submit, !!props.mentions, !!props.refs, props.placeholder, props.label, props.readonly, props.disabled],
            () => {
                if (editor.value) build(editor.value.getDoc());
            },
        );

        expose({
            focus: () => editor.value?.focus(),
            clear: () => editor.value?.clear(),
            /** The engine handle, for tests and diagnostics. / Ручка движка для тестов и диагностики. */
            engine: () => editor.value,
        });

        // The text box tells assistive technology that a list can open under it and which item is current.
        watch(
            [() => trigger.value !== null && people.value.length > 0, chosen, editor],
            ([open, index, handle]) => {
                const dom = handle?.view.dom;
                if (!dom || !(props.mentions || atRefs())) return;
                dom.setAttribute('aria-haspopup', 'listbox');
                dom.setAttribute('aria-autocomplete', 'list');
                if (open) {
                    dom.setAttribute('aria-controls', listId);
                    dom.setAttribute('aria-activedescendant', `${listId}-${index}`);
                } else {
                    dom.removeAttribute('aria-controls');
                    dom.removeAttribute('aria-activedescendant');
                }
            },
            { flush: 'post' },
        );

        const closeLink = (): void => {
            linkOpen.value = false;
            linkError.value = false;
            linkHref.value = '';
            editor.value?.focus();
        };
        const applyLink = (): void => {
            if (!editor.value?.setLink(linkHref.value)) {
                linkError.value = true;
                return;
            }
            closeLink();
        };

        return () => {
            void tick.value; // the dependency: re-render after every editor update
            const handle = editor.value;
            const text: TaoEditorLabels = { ...labelsFor(locale.value.code), ...props.labels };
            const profile = resolveProfile(props.profile);
            const marks = profile.marks as readonly string[];
            const features = (profile.features ?? []) as readonly string[];
            const locked = props.disabled || props.readonly;
            // Normal size by default (our decision, against the guide's small for tool panels: this field and its emoji are
            // the thing people use, not a side tool). The app can still choose through `size`.
            const toolSize: TaoSize | undefined = props.size;
            // A click must not take the focus (and with it the selection) from the editor.
            const keepFocus = (event: MouseEvent): void => event.preventDefault();
            const hasSelection = handle ? !handle.view.state.selection.empty : false;

            // One kind of tool button: an icon, a name, maybe a key and a pressed state, and what it does.
            const tool = (label: string, icon: string, run: () => void, opts: { shortcut?: string; pressed?: boolean; off?: boolean; class?: string } = {}): VNode => {
                const act = (): void => {
                    run();
                    handle?.focus();
                };
                return h(TaoButton, {
                    icon,
                    variant: 'ghost',
                    // a tool is not the main action: neutral keeps the accent for what is on (TaoUI Guide, the accent budget)
                    tone: 'neutral',
                    size: toolSize,
                    shortcut: opts.shortcut, // TaoButton (5.30+) puts it into the tooltip, "Bold (Ctrl+B)", and aria-keyshortcuts
                    disabled: locked || !!opts.off,
                    'aria-label': label,
                    // not even `title: undefined`: an own key would override the tooltip TaoButton builds from the shortcut
                    ...(opts.shortcut ? {} : { title: label }),
                    ...(opts.class ? { class: opts.class } : {}),
                    onMousedown: (event: MouseEvent) => {
                        keepFocus(event);
                        // the popup is placed under the button that was pressed: it may be in the row or in the panel of the toolbar's overflow
                        if (opts.class) anchors.set(opts.class, event.currentTarget as HTMLElement);
                    },
                    ...(opts.pressed === undefined ? { onClick: act } : { pressed: opts.pressed, 'onUpdate:pressed': act }),
                });
            };

            const nodes = profile.nodes as readonly string[];
            // A row: the picture, the name, the hint. When any row of the list has a picture, every row has the slot for one,
            // of one width (empty where there is none), so the names start in one column.
            const hasPic = (list: readonly RefItem[]): boolean => list.some((item) => !!item.avatar || !!item.icon);
            const itemBody = (item: RefItem, slot: boolean): (VNode | null)[] => [
                slot
                    ? h('span', { class: 'tao-editor-suggest-pic', 'aria-hidden': 'true' }, [
                          item.avatar
                              ? h(TaoAvatar, { src: item.avatar, name: item.label, size: 'small' })
                              : item.icon
                                ? h(TaoIcon, { name: item.icon })
                                : null,
                      ])
                    : null,
                h('span', { class: 'tao-editor-suggest-label' }, item.label),
                item.hint ? h('span', { class: 'tao-editor-suggest-hint' }, item.hint) : null,
            ];
            // Every button the profile has, by its name; the layout (`tools`) says which of them show and in what groups.
            const buttons: Partial<Record<ToolName, VNode>> = {};
            if (features.includes('history')) {
                buttons.undo = tool(text.undo, 'tao-undo', () => handle?.undo(), { off: !(handle?.canUndo() ?? false) });
                buttons.redo = tool(text.redo, 'tao-redo', () => handle?.redo(), { off: !(handle?.canRedo() ?? false) });
            }
            if (nodes.includes('heading')) {
                buttons.blockStyle = tool(text.blockStyle, 'te-heading', () => toggleMenu('style'), { pressed: styleOpen.value, class: 'tao-editor-style-button' });
            }
            if (marks.includes('size')) {
                buttons.size = tool(text.size, 'te-size', () => toggleMenu('size'), { pressed: sizeOpen.value, class: 'tao-editor-size-button' });
            }
            for (const b of MARK_BUTTONS) {
                if (marks.includes(b.mark)) {
                    buttons[b.mark] = tool(text[b.mark], b.icon, () => handle?.toggleMark(b.mark), { shortcut: b.shortcut, pressed: handle?.isMarkActive(b.mark) ?? false });
                }
            }
            if (nodes.includes('codeBlock')) {
                buttons.codeBlock = tool(text.codeBlock, 'te-code-block', () => handle?.toggleCodeBlock(), { pressed: handle?.isBlockActive('codeBlock') ?? false });
            }
            if (marks.includes('link')) {
                buttons.link = tool(text.link, 'te-link', () => {
                    linkOpen.value = !linkOpen.value;
                    linkError.value = false;
                }, { pressed: linkOpen.value || (handle?.isMarkActive('link') ?? false) });
            }
            if (marks.includes('ref') && props.refs) {
                buttons.ref = tool(text.ref, 'te-ref', openRefs, {
                    shortcut: key('L', true),
                    pressed: refsOpen.value || (handle?.refAt() ?? null) !== null,
                    // nothing to link: a caret outside a ref
                    off: !hasSelection && (handle?.refAt() ?? null) === null,
                    class: 'tao-editor-ref-button',
                });
            }
            if (marks.includes('color') || marks.includes('background')) {
                buttons.colors = tool(text.colors, 'te-color', () => {
                    toggleMenu('colors');
                }, { pressed: colorsOpen.value, class: 'tao-editor-colors-button' });
            }
            if (features.includes('align')) {
                const alignIcon = { left: 'tao-align-left', center: 'tao-align-center', right: 'tao-align-right', justify: 'te-align-justify' }[handle?.alignOf() ?? 'left'];
                buttons.align = tool(text.align, alignIcon, () => toggleMenu('align'), { pressed: alignOpen.value, class: 'tao-editor-align-button' });
            }
            if (nodes.includes('orderedList')) {
                buttons.numbered = tool(text.numbered, 'te-list-ordered', () => handle?.toggleList('orderedList'), { shortcut: key('7', true), pressed: handle?.isBlockActive('orderedList') ?? false });
            }
            if (nodes.includes('bulletList')) {
                buttons.bulleted = tool(text.bulleted, 'te-list-bullet', () => handle?.toggleList('bulletList'), { shortcut: key('8', true), pressed: handle?.isBlockActive('bulletList') ?? false });
            }
            if (features.includes('indent')) {
                buttons.outdent = tool(text.outdent, 'te-outdent', () => handle?.outdent(), { off: !(handle?.canOutdent() ?? false) });
                buttons.indent = tool(text.indent, 'te-indent', () => handle?.indent(), { off: !(handle?.canIndent() ?? false) });
            }
            if (nodes.includes('blockquote')) {
                buttons.quote = tool(text.quote, 'te-quote', () => handle?.toggleQuote(), { shortcut: key('9', true), pressed: handle?.isBlockActive('blockquote') ?? false });
            }
            if (nodes.includes('table')) {
                buttons.table = tool(text.table, 'te-table', () => {
                    tableFrom.value = 'toolbar';
                    toggleMenu('table');
                }, { pressed: (tableOpen.value && tableFrom.value === 'toolbar') || (handle?.inTable() ?? false), class: 'tao-editor-table-button' });
            }
            if (nodes.includes('horizontalRule')) buttons.divider = tool(text.divider, 'te-divider', () => handle?.insertRule());
            if (marks.some((m) => m !== 'link')) buttons.clear = tool(text.clear, 'te-clear', () => handle?.clearFormatting());

            const panel: VNode[] = [];
            if (props.toolbar) {
                // a button named twice shows once, where it is named first
                const seen = new Set<ToolName>();
                const groups = (props.tools ?? DEFAULT_TOOLBAR)
                    .map((names) =>
                        names.flatMap((name) => {
                            const button = buttons[name];
                            if (!button || seen.has(name)) return [];
                            seen.add(name);
                            return [button];
                        }),
                    )
                    .filter((g) => g.length > 0);
                panel.push(
                    h(TaoToolbar, { key: 'toolbar', label: text.toolbar, size: toolSize, variant: 'plain', class: 'tao-editor-toolbar', ...(props.floating ? {} : { overflow: true, overflowLabel: text.more }) }, () =>
                        groups.flatMap((group, i) => [...(i > 0 ? [h(TaoToolbarSeparator, { key: `sep-${i}` })] : []), h(TaoToolbarGroup, { key: `group-${i}`, pinned: i === 0 }, () => group)]),
                    ),
                );
            }
            if (props.toolbar && linkOpen.value) {
                panel.push(
                    h(
                        'div',
                        {
                            key: 'link',
                            class: 'tao-editor-link',
                            onKeydown: (event: KeyboardEvent) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    applyLink();
                                } else if (event.key === 'Escape') closeLink();
                            },
                        },
                        [
                            h(TaoInput, {
                                modelValue: linkHref.value,
                                'onUpdate:modelValue': (value: string | number) => {
                                    linkHref.value = String(value);
                                    linkError.value = false;
                                },
                                placeholder: text.linkPlaceholder,
                                size: props.size,
                                'aria-label': text.link,
                                invalid: linkError.value,
                                class: 'tao-editor-link-input',
                            }),
                            h(TaoButton, { size: props.size, onClick: applyLink }, () => text.linkApply),
                            h(
                                TaoButton,
                                {
                                    size: props.size,
                                    variant: 'secondary',
                                    disabled: !(handle?.isMarkActive('link') ?? false),
                                    onClick: () => {
                                        handle?.setLink(null);
                                        closeLink();
                                    },
                                },
                                () => text.linkRemove,
                            ),
                            linkError.value ? h('span', { class: 'tao-editor-link-error', role: 'alert' }, text.linkInvalid) : null,
                        ],
                    ),
                );
            }
            const overlays: VNode[] = [];
            if (props.toolbar && colorsOpen.value && marks.includes('color')) {
                // Arrow keys walk the swatches of a section; only one swatch is a Tab stop, the rest is reached by arrows.
                const swatchKeys = (event: KeyboardEvent): void => {
                    const all = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.tao-editor-swatch')];
                    const at = all.indexOf(event.target as HTMLElement);
                    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 };
                    if (at < 0 || step[event.key] === undefined) return;
                    event.preventDefault();
                    const next = all[Math.max(0, Math.min(all.length - 1, at + step[event.key]))];
                    all.forEach((el) => (el.tabIndex = -1));
                    next.tabIndex = 0;
                    next.focus();
                };
                const section = (kind: 'color' | 'background', title: string): VNode => {
                    const current = handle?.colorOf(kind) ?? null;
                    return h('div', { class: 'tao-editor-colors-section' }, [
                        h('div', { class: 'tao-editor-colors-head' }, [
                            h('span', { class: 'tao-editor-colors-title' }, title),
                            h(
                                TaoButton,
                                {
                                    variant: 'text',
                                    tone: 'neutral',
                                    size: toolSize,
                                    disabled: current === null,
                                    onMousedown: keepFocus,
                                    onClick: () => {
                                        handle?.setColor(kind, null);
                                        handle?.focus();
                                    },
                                },
                                () => text.colorReset,
                            ),
                        ]),
                        h(
                            'div',
                            { class: 'tao-editor-swatches', role: 'group', 'aria-label': title, onKeydown: swatchKeys },
                            PALETTE.map((hex, i) =>
                                h('button', {
                                    key: hex,
                                    type: 'button',
                                    class: ['tao-editor-swatch', { 'tao-editor-swatch--on': hex === current }],
                                    style: { backgroundColor: hex },
                                    title: hex,
                                    'aria-label': `${title} ${hex}`,
                                    'aria-pressed': String(hex === current),
                                    tabindex: i === 0 ? 0 : -1,
                                    onMousedown: keepFocus,
                                    onClick: () => {
                                        handle?.setColor(kind, hex);
                                        handle?.focus();
                                    },
                                }),
                            ),
                        ),
                        h(TaoColorInput, {
                            modelValue: current ?? '',
                            size: toolSize,
                            placeholder: text.colorCustom,
                            chooseLabel: text.colorCustom,
                            'onUpdate:modelValue': (hex: string) => {
                                if (hex) handle?.setColor(kind, hex);
                            },
                        }),
                    ]);
                };
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'colors',
                            class: 'tao-editor-colors',
                            'data-tao-keep-open': '',
                            // not drawn until its place is measured, so it never flashes in the corner
                            style: colorsPos.value ? { left: `${colorsPos.value.left}px`, top: `${colorsPos.value.top}px` } : { left: '0px', top: '0px', visibility: 'hidden' },
                            role: 'group',
                            'aria-label': text.colors,
                            onKeydown: (event: KeyboardEvent) => {
                                if (event.key !== 'Escape') return;
                                colorsOpen.value = false;
                                handle?.focus();
                            },
                        },
                        [...(marks.includes('color') ? [section('color', text.colorText)] : []), ...(marks.includes('background') ? [section('background', text.colorBackground)] : [])],
                    ),
                );
            }
            // `sticky`: the toolbar and the popups of its buttons live in one sticky bar, so the browser moves them together
            // as the page scrolls (placed from a scroll event they would lag a frame behind and shake)
            const stuck = props.sticky && !props.floating && !props.fill && props.toolbar;
            const showFloating = props.floating && props.toolbar && !locked && ((hasSelection && focused.value) || linkOpen.value || colorsOpen.value || alignOpen.value || sizeOpen.value || styleOpen.value || tableOpen.value || refsOpen.value);
            const children: VNode[] = [];
            if (props.floating) {
                if (showFloating) {
                    const { w, h: height } = panelSize.value;
                    const at = anchor.value;
                    let top = at.top - height - 8; // above the selection, or below it when there is no room
                    if (top < 0) top = at.bottom + 8;
                    const left = Math.max(0, Math.min(at.x - w / 2, Math.max(0, (root.value?.clientWidth ?? 0) - w)));
                    children.push(h('div', { key: 'floating', class: 'tao-editor-floating', ref: floatEl, style: { left: `${left}px`, top: `${top}px` } }, panel));
                }
            } else if (!stuck) {
                children.push(...panel);
            }
            // The keys matter: the host holds the engine's DOM, and without them Vue would reuse it for whatever is
            // inserted before it (the link row, the floating panel).
            const placed = (at: { left: number; top: number } | null): Record<string, string> =>
                at ? { left: `${at.left}px`, top: `${at.top}px` } : { left: '0px', top: '0px', visibility: 'hidden' };
            if (props.toolbar && alignOpen.value && features.includes('align')) {
                const choices: [Parameters<NonNullable<typeof handle>['setAlign']>[0], keyof TaoEditorLabels, string][] = [
                    ['left', 'alignLeft', 'tao-align-left'],
                    ['center', 'alignCenter', 'tao-align-center'],
                    ['right', 'alignRight', 'tao-align-right'],
                    ['justify', 'alignJustify', 'te-align-justify'],
                ];
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'align',
                            class: 'tao-editor-menu tao-editor-align',
                            'data-tao-keep-open': '',
                            role: 'group',
                            'aria-label': text.align,
                            style: placed(alignPos.value),
                        },
                        choices.map(([value, label, icon]) =>
                            h(TaoButton, {
                                key: value,
                                icon,
                                variant: 'ghost',
                                tone: 'neutral',
                                size: toolSize,
                                pressed: handle?.alignOf() === value,
                                'aria-label': text[label],
                                title: text[label],
                                onMousedown: keepFocus,
                                'onUpdate:pressed': () => {
                                    handle?.setAlign(value);
                                    alignOpen.value = false;
                                    handle?.focus();
                                },
                            }),
                        ),
                    ),
                );
            }
            if (props.toolbar && sizeOpen.value && marks.includes('size')) {
                const choices: [(typeof SIZES)[number] | null, keyof TaoEditorLabels, string][] = [
                    ['small', 'sizeSmall', '0.8em'],
                    [null, 'sizeNormal', '1em'],
                    ['large', 'sizeLarge', '1.4em'],
                    ['huge', 'sizeHuge', '2em'],
                ];
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'size',
                            class: 'tao-editor-menu tao-editor-size',
                            'data-tao-keep-open': '',
                            role: 'group',
                            'aria-label': text.size,
                            style: placed(sizePos.value),
                        },
                        choices.map(([value, label, fontSize]) =>
                            h(
                                TaoButton,
                                {
                                    key: label,
                                    variant: 'ghost',
                                    tone: 'neutral',
                                    size: toolSize,
                                    pressed: (handle?.sizeOf() ?? null) === value,
                                    style: { fontSize, justifyContent: 'flex-start' },
                                    onMousedown: keepFocus,
                                    'onUpdate:pressed': () => {
                                        handle?.setSize(value);
                                        sizeOpen.value = false;
                                        handle?.focus();
                                    },
                                },
                                () => text[label],
                            ),
                        ),
                    ),
                );
            }
            if (props.toolbar && styleOpen.value && nodes.includes('heading')) {
                const choices: [Parameters<NonNullable<typeof handle>['setBlockStyle']>[0], keyof TaoEditorLabels, Record<string, string>, string | undefined][] = [
                    ['paragraph', 'styleNormal', { fontSize: '1em' }, key('0', false, true)],
                    [1, 'styleHeading1', { fontSize: '1.6em', fontWeight: '700' }, key('1', false, true)],
                    [2, 'styleHeading2', { fontSize: '1.3em', fontWeight: '700' }, key('2', false, true)],
                    [3, 'styleHeading3', { fontSize: '1.1em', fontWeight: '700' }, key('3', false, true)],
                ];
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'style',
                            class: 'tao-editor-menu tao-editor-style',
                            'data-tao-keep-open': '',
                            role: 'group',
                            'aria-label': text.blockStyle,
                            style: placed(stylePos.value),
                        },
                        choices.map(([value, label, look, shortcut]) =>
                            h(
                                TaoButton,
                                {
                                    key: label,
                                    variant: 'ghost',
                                    tone: 'neutral',
                                    size: toolSize,
                                    pressed: handle?.blockStyleAt() === value,
                                    shortcut,
                                    style: { ...look, justifyContent: 'flex-start' },
                                    'onUpdate:pressed': () => {
                                        handle?.setBlockStyle(value);
                                        styleOpen.value = false;
                                        handle?.focus();
                                    },
                                    onMousedown: keepFocus,
                                },
                                () => text[label],
                            ),
                        ),
                    ),
                );
            }
            if (props.toolbar && refsOpen.value && marks.includes('ref') && props.refs) {
                const current = handle?.refAt() ?? null;
                const info = current ? (props.refInfo?.(current.id) ?? null) : null;
                const withPic = hasPic(refItems.value);
                const refKeys = (event: KeyboardEvent): void => {
                    const list = refItems.value;
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        closeRefs();
                    } else if (event.key === 'ArrowDown' && list.length > 0) {
                        event.preventDefault();
                        refChosen.value = (refChosen.value + 1) % list.length;
                    } else if (event.key === 'ArrowUp' && list.length > 0) {
                        event.preventDefault();
                        refChosen.value = (refChosen.value + list.length - 1) % list.length;
                    } else if (event.key === 'Enter') {
                        event.preventDefault();
                        if (list.length > 0) pickRef(list[refChosen.value]!);
                    }
                };
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'refs',
                            class: 'tao-editor-menu tao-editor-refs',
                            'data-tao-keep-open': '',
                            role: 'group',
                            'aria-label': text.ref,
                            style: placed(refsPos.value),
                            onKeydown: refKeys,
                        },
                        [
                            current
                                ? h('div', { key: 'current', class: 'tao-editor-refs-current' }, [
                                      h(
                                          'span',
                                          { class: ['tao-editor-refs-name', { 'tao-editor-refs-name--missing': !!props.refInfo && (!info || info.missing) }] },
                                          props.refInfo ? (info && !info.missing ? info.label : text.refMissing) : current.id,
                                      ),
                                      // the actions on a row of their own, at the right: a long name keeps its line, the buttons their size
                                      h('div', { class: 'tao-editor-refs-actions' }, [
                                      listensOpen()
                                          ? h(TaoButton, { variant: 'ghost', tone: 'neutral', size: toolSize, onMousedown: keepFocus, onClick: () => emit('ref-open', current.id) }, () => text.refOpen)
                                          : null,
                                      h(
                                          TaoButton,
                                          {
                                              variant: 'ghost',
                                              tone: 'neutral',
                                              size: toolSize,
                                              onMousedown: keepFocus,
                                              onClick: () => {
                                                  handle?.setRef(null);
                                                  closeRefs();
                                              },
                                          },
                                          () => text.refRemove,
                                      ),
                                      ]),
                                  ])
                                : null,
                            h('div', { key: 'search', ref: refsInput }, [
                                h(TaoInput, {
                                    modelValue: refQuery.value,
                                    'onUpdate:modelValue': (value: string | number) => {
                                        refQuery.value = String(value);
                                        findRefs(refQuery.value);
                                    },
                                    placeholder: text.refSearch,
                                    size: toolSize,
                                    'aria-label': text.refSearch,
                                    role: 'combobox',
                                    'aria-expanded': String(refItems.value.length > 0),
                                    'aria-controls': refsListId,
                                    'aria-activedescendant': refItems.value.length > 0 ? `${refsListId}-${refChosen.value}` : undefined,
                                }),
                            ]),
                            refItems.value.length > 0
                                ? h(
                                      'div',
                                      { key: 'list', id: refsListId, role: 'listbox', 'aria-label': text.refList, class: 'tao-editor-refs-list', onMousedown: keepFocus },
                                      refItems.value.map((item, i) =>
                                          h(
                                              'div',
                                              {
                                                  key: item.id,
                                                  id: `${refsListId}-${i}`,
                                                  role: 'option',
                                                  'aria-selected': String(i === refChosen.value),
                                                  class: ['tao-editor-suggest-item', { 'tao-editor-suggest-item--active': i === refChosen.value }],
                                                  onMouseenter: () => (refChosen.value = i),
                                                  onClick: () => pickRef(item),
                                              },
                                              itemBody(item, withPic),
                                          ),
                                      ),
                                  )
                                : refSearched.value
                                  ? h('div', { key: 'empty', class: 'tao-editor-refs-empty', 'aria-live': 'polite' }, text.refNothing)
                                  : null,
                        ],
                    ),
                );
            }
            if (refTip.value && (props.refInfo || listensOpen())) {
                const tip = refTip.value;
                const info = props.refInfo?.(tip.id) ?? null;
                const missing = !!props.refInfo && (!info || !!info.missing);
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'ref-tip',
                            class: ['tao-editor-ref-tip', { 'tao-editor-ref-tip--missing': missing }],
                            style: { left: `${tip.left}px`, top: `${tip.top}px` },
                            onMouseenter: () => clearTimeout(tipTimer),
                            onMouseleave: hideTip,
                            onMousedown: keepFocus,
                        },
                        [
                            // the name on its own line, cut with an ellipsis; under it the kind and «Open» at the right
                            props.refInfo ? h('span', { class: 'tao-editor-ref-tip-name' }, missing ? text.refMissing : info!.label) : null,
                            (info && !missing && info.hint) || (listensOpen() && !missing)
                                ? h('div', { class: 'tao-editor-ref-tip-row' }, [
                                      info && !missing && info.hint ? h('span', { class: 'tao-editor-ref-tip-hint' }, info.hint) : null,
                                      listensOpen() && !missing
                                          ? h(TaoButton, { variant: 'ghost', tone: 'neutral', size: toolSize, onClick: () => emit('ref-open', tip.id) }, () => text.refOpen)
                                          : null,
                                  ])
                                : null,
                        ],
                    ),
                );
            }
            if (tableOpen.value && nodes.includes('table') && (props.toolbar || tableFrom.value === 'cell') && (tableFrom.value === 'toolbar' || (handle?.inTable() ?? false))) {
                const finish = (): void => {
                    tableOpen.value = false;
                    handle?.focus();
                };
                let body: VNode[];
                if (handle?.inTable()) {
                    // in a table: what can be done to it
                    body = TABLE_MENU.flatMap(([name, label, icon], i) => [
                        ...(i > 0 && (i === 3 || i === 6) ? [h('div', { key: `sep-${i}`, class: 'tao-editor-menu-sep', role: 'separator' })] : []),
                        h(
                            TaoButton,
                            {
                                key: name,
                                ...(icon ? { icon } : {}),
                                variant: 'ghost',
                                tone: 'neutral',
                                size: toolSize,
                                disabled: !handle.canTableCommand(name),
                                style: { justifyContent: 'flex-start' },
                                onMousedown: keepFocus,
                                onClick: () => {
                                    handle.tableCommand(name);
                                    finish();
                                },
                            },
                            () => text[label],
                        ),
                    ]);
                } else {
                    // outside: point at the size of a new table
                    const cells: VNode[] = [];
                    for (let row = 0; row < GRID_ROWS; row++) {
                        for (let column = 0; column < GRID_COLUMNS; column++) {
                            const at = { row, column };
                            cells.push(
                                h('button', {
                                    key: `${row}-${column}`,
                                    type: 'button',
                                    class: ['tao-editor-grid-cell', { 'tao-editor-grid-cell--on': row <= gridAt.value.row && column <= gridAt.value.column }],
                                    'aria-label': `${column + 1} × ${row + 1}`,
                                    tabindex: row === 0 && column === 0 ? 0 : -1,
                                    onMousedown: keepFocus,
                                    onMouseenter: () => (gridAt.value = at),
                                    onFocus: () => (gridAt.value = at),
                                    onClick: () => {
                                        handle?.insertTable(row + 1, column + 1);
                                        finish();
                                    },
                                }),
                            );
                        }
                    }
                    // arrows walk the grid; only one cell is a Tab stop
                    const gridKeys = (event: KeyboardEvent): void => {
                        const all = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.tao-editor-grid-cell')];
                        const index = all.indexOf(event.target as HTMLElement);
                        const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: GRID_COLUMNS, ArrowUp: -GRID_COLUMNS };
                        if (index < 0 || step[event.key] === undefined) return;
                        event.preventDefault();
                        const next = all[Math.max(0, Math.min(all.length - 1, index + step[event.key]))];
                        all.forEach((el) => (el.tabIndex = -1));
                        next.tabIndex = 0;
                        next.focus();
                    };
                    body = [
                        h('div', { key: 'grid', class: 'tao-editor-grid', role: 'group', 'aria-label': text.tableGrid, onKeydown: gridKeys }, cells),
                        h('div', { key: 'size', class: 'tao-editor-grid-label', 'aria-live': 'polite' }, `${gridAt.value.column + 1} × ${gridAt.value.row + 1}`),
                    ];
                }
                overlays.push(
                    h(
                        'div',
                        {
                            key: 'table',
                            class: 'tao-editor-menu tao-editor-table',
                            'data-tao-keep-open': '',
                            role: 'group',
                            'aria-label': text.table,
                            style: placed(tablePos.value),
                            onKeydown: (event: KeyboardEvent) => {
                                if (event.key === 'Escape') finish();
                            },
                        },
                        body,
                    ),
                );
            }
            if (stuck) {
                const fromBar = (node: VNode): boolean =>
                    ['colors', 'align', 'size', 'style', 'refs'].includes(String(node.key)) || (node.key === 'table' && tableFrom.value === 'toolbar');
                children.push(h('div', { key: 'bar', class: 'tao-editor-bar' }, [panel[0]!, ...overlays.filter(fromBar)]), ...panel.slice(1));
                children.push(...overlays.filter((node) => !fromBar(node)));
            } else {
                children.push(...overlays);
            }
            if (nodes.includes('table') && !locked && cellAnchor.value && (handle?.inTable() ?? false)) {
                children.push(
                    h(TaoButton, {
                        key: 'cell-button',
                        class: 'tao-editor-cell-button',
                        // small on purpose: it sits on the cell, over the text. Inline: TaoButton sets its own `position`.
                        style: { position: 'absolute', left: `${cellAnchor.value.left}px`, top: `${cellAnchor.value.top}px`, zIndex: 1 },
                        icon: 'te-dots',
                        variant: 'ghost',
                        tone: 'neutral',
                        size: 'small',
                        pressed: tableOpen.value && tableFrom.value === 'cell',
                        'aria-label': text.table,
                        title: text.table,
                        onMousedown: keepFocus,
                        'onUpdate:pressed': () => {
                            tableFrom.value = 'cell';
                            toggleMenu('table');
                            handle?.focus();
                        },
                    }),
                );
            }
            if (trigger.value && people.value.length > 0) {
                const left = Math.max(0, Math.min(suggestAt.value.x, (root.value?.clientWidth ?? 0) - 220));
                children.push(
                    h(
                        'div',
                        {
                            key: 'people',
                            id: listId,
                            class: 'tao-editor-suggest',
                            role: 'listbox',
                            'aria-label': atRefs() ? text.refList : text.mentionList,
                            style: { left: `${left}px`, top: `${suggestAt.value.y + 4}px` },
                            onMousedown: keepFocus,
                        },
                        people.value.map((item, i) =>
                            h(
                                'div',
                                {
                                    key: item.id,
                                    id: `${listId}-${i}`,
                                    role: 'option',
                                    'aria-selected': String(i === chosen.value),
                                    class: ['tao-editor-suggest-item', { 'tao-editor-suggest-item--active': i === chosen.value }],
                                    onMouseenter: () => (chosen.value = i),
                                    onClick: () => choose(item),
                                },
                                itemBody(item, hasPic(people.value)),
                            ),
                        ),
                    ),
                );
            }
            if (props.emoji && !locked) {
                if (emojiOpen.value) {
                    children.push(
                        h(
                            'div',
                            {
                                key: 'emoji-panel',
                                class: 'tao-editor-emoji',
                                role: 'group',
                                'aria-label': text.emojiList,
                                onKeydown: (event: KeyboardEvent) => {
                                    if (event.key === 'Escape') emojiOpen.value = false;
                                },
                            },
                            (props.emojiList ?? DEFAULT_EMOJI).map((symbol) =>
                                h(
                                    TaoButton,
                                    {
                                        key: symbol,
                                        variant: 'ghost',
                                        tone: 'neutral',
                                        size: toolSize,
                                        // the emoji itself is the picture: bigger than the label text of a button
                                        // a cell of the grid, not a button with side padding; the grid gives it its width
                                        style: { fontSize: '1.4em', padding: '0', minWidth: '0', width: 'auto' },
                                        'aria-label': symbol,
                                        onMousedown: keepFocus,
                                        onClick: () => handle?.insertText(symbol),
                                    },
                                    () => symbol,
                                ),
                            ),
                        ),
                    );
                }
                children.push(
                    h(TaoButton, {
                        key: 'emoji-button',
                        class: 'tao-editor-emoji-button',
                        // inline: TaoButton sets its own `position` and is loaded after our stylesheet, so a class would lose
                        style: { position: 'absolute', right: '0.25em', bottom: '0.25em', zIndex: 1 },
                        icon: 'te-emoji',
                        variant: 'ghost',
                        tone: 'neutral',
                        size: toolSize,
                        pressed: emojiOpen.value,
                        'aria-label': text.emoji,
                        title: text.emoji,
                        onMousedown: keepFocus,
                        'onUpdate:pressed': () => {
                            const was = emojiOpen.value;
                            closeMenus();
                            emojiOpen.value = !was;
                            handle?.focus();
                        },
                    }),
                );
            }
            children.push(h('div', { key: 'host', class: 'tao-editor-host', ref: host }));
            return h(
                'div',
                {
                    ref: root,
                    class: [
                        'tao-editor-root',
                        {
                            'tao-editor-root--disabled': props.disabled,
                            'tao-refs-hidden': !props.showRefs,
                            'tao-editor-root--fill': props.fill,
                            'tao-editor-root--sticky': props.sticky && !props.floating && !props.fill,
                        },
                    ],
                    // a number is px; the string is a CSS length (not checked: it only goes into a custom property)
                    style: sizeStyle(props.minRows, props.maxRows, props.maxHeight),
                    onFocusin: () => (focused.value = true),
                    onFocusout: (event: FocusEvent) => {
                        if (!root.value?.contains(event.relatedTarget as Node | null)) {
                            focused.value = false;
                            emojiOpen.value = false;
                        }
                    },
                },
                children,
            );
        };
    },
});
