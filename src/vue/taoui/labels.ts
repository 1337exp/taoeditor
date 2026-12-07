/**
 * The texts of TaoEditor: tooltips and the names a screen reader hears. English and Russian ship with the package;
 * the editor takes the one of the language of TaoUI (`setTaoLocale`, `createKitPrefs`, `provideTaoLocale`) and lays
 * the `labels` prop on top, so any other language is one object passed by the app.
 *
 * Тексты TaoEditor: подсказки и имена для скринридера. Английский и русский идут в пакете; редактор берёт набор
 * языка TaoUI (`setTaoLocale`, `createKitPrefs`, `provideTaoLocale`) и кладёт поверх проп `labels`, так что любой
 * другой язык это один объект от приложения.
 */

/** Texts for screen readers and tooltips. / Тексты для скринридера и подсказок. */
export interface TaoEditorLabels {
    toolbar: string;
    bold: string;
    italic: string;
    strike: string;
    superscript: string;
    subscript: string;
    code: string;
    spoiler: string;
    link: string;
    undo: string;
    redo: string;
    linkPlaceholder: string;
    linkApply: string;
    linkRemove: string;
    linkInvalid: string;
    underline: string;
    numbered: string;
    bulleted: string;
    indent: string;
    outdent: string;
    quote: string;
    codeBlock: string;
    clear: string;
    blockStyle: string;
    styleNormal: string;
    styleHeading1: string;
    styleHeading2: string;
    styleHeading3: string;
    size: string;
    sizeSmall: string;
    sizeNormal: string;
    sizeLarge: string;
    sizeHuge: string;
    align: string;
    alignLeft: string;
    alignCenter: string;
    alignRight: string;
    alignJustify: string;
    colors: string;
    colorText: string;
    colorBackground: string;
    colorReset: string;
    colorCustom: string;
    emoji: string;
    emojiList: string;
    mentionList: string;
    more: string;
    table: string;
    /** The divider between scenes (`<hr>`). / Разделитель сцен. */
    divider: string;
    tableGrid: string;
    tableRowAbove: string;
    tableRowBelow: string;
    tableRowDelete: string;
    tableColumnBefore: string;
    tableColumnAfter: string;
    tableColumnDelete: string;
    tableHeaderRow: string;
    tableDelete: string;
    /** «Link» (0.7.0): the button and its popup. / «Связать»: кнопка и её окно. */
    ref: string;
    /** The list of what a ref can point at (also the `@` list when it puts in refs). */
    refList: string;
    refSearch: string;
    refNothing: string;
    refRemove: string;
    refOpen: string;
    /** What a ref points at is gone. / Цели метки больше нет. */
    refMissing: string;
}

/** English: the language for every code but Russian. / Английский: язык для всех кодов, кроме русского. */
export const labelsEn: Readonly<TaoEditorLabels> = Object.freeze({
    toolbar: 'Formatting',
    bold: 'Bold',
    italic: 'Italic',
    strike: 'Strikethrough',
    superscript: 'Superscript',
    subscript: 'Subscript',
    code: 'Code',
    spoiler: 'Spoiler',
    link: 'Link',
    undo: 'Undo',
    redo: 'Redo',
    linkPlaceholder: 'https://…',
    linkApply: 'Apply',
    linkRemove: 'Remove link',
    linkInvalid: 'Only http and https links are allowed',
    underline: 'Underline',
    numbered: 'Numbered list',
    bulleted: 'Bulleted list',
    indent: 'Increase indent',
    outdent: 'Decrease indent',
    quote: 'Quote',
    codeBlock: 'Code block',
    clear: 'Clear formatting',
    blockStyle: 'Paragraph style',
    styleNormal: 'Normal text',
    styleHeading1: 'Heading 1',
    styleHeading2: 'Heading 2',
    styleHeading3: 'Heading 3',
    size: 'Text size',
    sizeSmall: 'Small',
    sizeNormal: 'Normal',
    sizeLarge: 'Large',
    sizeHuge: 'Huge',
    align: 'Align',
    alignLeft: 'Align left',
    alignCenter: 'Align center',
    alignRight: 'Align right',
    alignJustify: 'Justify',
    colors: 'Text and background color',
    colorText: 'Text color',
    colorBackground: 'Background color',
    colorReset: 'Default',
    colorCustom: 'Custom color',
    emoji: 'Emoji',
    emojiList: 'Emoji',
    mentionList: 'People',
    more: 'More',
    table: 'Table',
    divider: 'Divider',
    tableGrid: 'Table size',
    tableRowAbove: 'Insert row above',
    tableRowBelow: 'Insert row below',
    tableRowDelete: 'Delete row',
    tableColumnBefore: 'Insert column before',
    tableColumnAfter: 'Insert column after',
    tableColumnDelete: 'Delete column',
    tableHeaderRow: 'Header row',
    tableDelete: 'Delete table',
    ref: 'Link to…',
    refList: 'Links',
    refSearch: 'Find…',
    refNothing: 'Nothing found',
    refRemove: 'Unlink',
    refOpen: 'Open',
    refMissing: 'Not found',
});

/** Russian: for `ru` and `ru-*`. / Русский: для `ru` и `ru-*`. */
export const labelsRu: Readonly<TaoEditorLabels> = Object.freeze({
    toolbar: 'Форматирование',
    bold: 'Полужирный',
    italic: 'Курсив',
    strike: 'Зачёркнутый',
    superscript: 'Надстрочный',
    subscript: 'Подстрочный',
    code: 'Код',
    spoiler: 'Спойлер',
    link: 'Ссылка',
    undo: 'Отменить',
    redo: 'Повторить',
    linkPlaceholder: 'https://…',
    linkApply: 'Применить',
    linkRemove: 'Убрать ссылку',
    linkInvalid: 'Разрешены только ссылки http и https',
    underline: 'Подчёркнутый',
    numbered: 'Нумерованный список',
    bulleted: 'Маркированный список',
    indent: 'Увеличить отступ',
    outdent: 'Уменьшить отступ',
    quote: 'Цитата',
    codeBlock: 'Блок кода',
    clear: 'Очистить форматирование',
    blockStyle: 'Стиль абзаца',
    styleNormal: 'Обычный текст',
    styleHeading1: 'Заголовок 1',
    styleHeading2: 'Заголовок 2',
    styleHeading3: 'Заголовок 3',
    size: 'Размер текста',
    sizeSmall: 'Мелкий',
    sizeNormal: 'Обычный',
    sizeLarge: 'Крупный',
    sizeHuge: 'Огромный',
    align: 'Выравнивание',
    alignLeft: 'По левому краю',
    alignCenter: 'По центру',
    alignRight: 'По правому краю',
    alignJustify: 'По ширине',
    colors: 'Цвет текста и фона',
    colorText: 'Цвет текста',
    colorBackground: 'Цвет фона',
    colorReset: 'По умолчанию',
    colorCustom: 'Свой цвет',
    emoji: 'Эмодзи',
    emojiList: 'Эмодзи',
    mentionList: 'Люди',
    more: 'Ещё',
    table: 'Таблица',
    divider: 'Разделитель',
    tableGrid: 'Размер таблицы',
    tableRowAbove: 'Вставить строку выше',
    tableRowBelow: 'Вставить строку ниже',
    tableRowDelete: 'Удалить строку',
    tableColumnBefore: 'Вставить столбец слева',
    tableColumnAfter: 'Вставить столбец справа',
    tableColumnDelete: 'Удалить столбец',
    tableHeaderRow: 'Строка заголовка',
    tableDelete: 'Удалить таблицу',
    ref: 'Связать',
    refList: 'Связи',
    refSearch: 'Найти…',
    refNothing: 'Ничего не найдено',
    refRemove: 'Убрать связь',
    refOpen: 'Открыть',
    refMissing: 'Не найдено',
});

/**
 * The texts that ship for a language tag (BCP 47, as `code` of a TaoUI locale): Russian for `ru` and `ru-*`, English
 * for everything else. / Тексты из пакета для тега языка: русские для `ru` и `ru-*`, английские для остального.
 */
export function labelsFor(code: string): Readonly<TaoEditorLabels> {
    return /^ru(?:-|$)/i.test(code) ? labelsRu : labelsEn;
}
