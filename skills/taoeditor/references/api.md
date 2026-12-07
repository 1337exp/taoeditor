# TaoEditor: the API

## `TaoEditor` (`@1337exp/taoeditor/vue/taoui`)

The editable field with a TaoUI toolbar. `v-model` is the stored document.

| Prop | Type | Default | What |
| --- | --- | --- | --- |
| `modelValue` | `Doc \| null` | `null` | The document (`v-model`). `null` is an empty one. |
| `profile` | `'chat' \| 'comment' \| 'article' \| Profile` | `'comment'` | What the document may contain. |
| `submit` | `'enter' \| 'mod-enter' \| 'none'` | `'none'` | What sends: Enter (chat), Ctrl/Cmd+Enter (comment). An IME composition never sends. |
| `placeholder` | `string` | `''` | Shown on the empty first paragraph. |
| `label` | `string` | | Accessible name of the text box. |
| `size` | `'small' \| 'medium' \| 'large'` | ancestors (medium) | Size of the toolbar, the popups, the link row. |
| `spaced` | `boolean` | by profile (`article` only) | A gap between paragraphs. |
| `toolbar` | `boolean` | `true` | Show the toolbar. |
| `tools` | `ToolbarLayout` | `DEFAULT_TOOLBAR` | Which buttons the toolbar has, in groups and in order: `[['ref'], ['undo', 'redo'], ['bold', 'italic', 'link'], ['clear']]`. A button is named by its key in the labels (`ToolName`); a separator stands between groups; the first group never folds into «More». A button the profile does not have is skipped («Link to…» also without `refs`), an empty group goes, a name given twice shows where it comes first (`[['ref'], ...DEFAULT_TOOLBAR]` moves one button to the front). A button left out is only not shown: its key still works. |
| `floating` | `boolean` | `false` | The toolbar floats over the selection. Not with `sticky`. |
| `sticky` | `boolean` | `false` | The toolbar stays at the top of the screen while the page scrolls (`--te-sticky-top` for a fixed header). |
| `fill` | `boolean` | `false` | The editor takes the height of its container (a flex column or a box with a height); the field takes what the toolbar leaves and scrolls inside. Turns `sticky` off, `maxHeight` gives way. |
| `maxHeight` | `number \| string` | | The field grows to this height and scrolls inside (px or a CSS length). |
| `minRows`, `maxRows` | `number` | | The same in lines of text (`lh` unit). `maxHeight` wins over `maxRows`. |
| `mentions` | `(query) => MentionItem[] \| Promise<...>` | | People for `@`. Without it `@` is a character. `MentionItem = { id, label, hint? }`. |
| `refs` | `(query) => RefItem[] \| Promise<...>` | | What a ref can point at (a profile with `ref`: `article`). Adds «Link to…» (Ctrl/Cmd+Shift+L) for the selection; `@` puts in the chosen name as text with a ref unless `mentions` is set. `RefItem = { id, label, hint?, icon?, avatar? }`. |
| `refInfo` | `(id) => RefInfo \| null \| undefined` | | What a ref is now, for the tooltip and the «Link to…» popup: `{ label, hint?, missing? }`; `missing` or nothing says «Not found». |
| `showRefs` | `boolean` | `true` | The dotted line under refs; `false` shows it only under the pointer (the class `tao-refs-hidden` on any ancestor does the same, also for the viewer). |
| `emoji` | `boolean` | `false` | An emoji button in the corner (plain Unicode text). |
| `emojiList` | `string[]` | `DEFAULT_EMOJI` | Your own emoji. |
| `readonly`, `disabled` | `boolean` | `false` | |
| `labels` | `Partial<TaoEditorLabels>` | by the TaoUI language | Your texts, on top of `labelsRu` (TaoUI in `ru`, `ru-*`) or `labelsEn` (the rest). Both sets are exported from `/vue/taoui`. |

Events: `update:modelValue(doc)`, `change(doc)`, `send(doc)` (a non-empty document), `focus`, `blur`, `ref-open(id)` (Ctrl/Cmd+click on a
ref, or «Open» in its tooltip or popup; a plain click puts the caret).
Exposed: `focus()`, `clear()`, `engine()` (the handle below, for tests and diagnostics).
Also from `/vue/taoui`: `labelsEn`, `labelsRu`, `DEFAULT_TOOLBAR`, `DEFAULT_EMOJI`, the types `TaoEditorLabels`, `ToolName`, `ToolbarLayout`,
`MentionItem`, `RefItem`, `RefInfo`.

Keys (a profile without the feature has no key): Ctrl+B / I / U, Ctrl+Shift+X strikethrough, Ctrl+E code, Ctrl+Shift+P spoiler,
Ctrl+. superscript, Ctrl+, subscript, Ctrl+Shift+L «Link to…» (with `refs`), Ctrl+Shift+7 / 8 / 9 numbered / bulleted / quote, Ctrl+Alt+0..3 normal text / headings,
Tab and Shift+Tab (lists, table cells; they fall through where the keyboard would be trapped), Ctrl+Shift+V paste without formatting,
Ctrl+Z and Ctrl+Y.

## `TaoEditorView` (`@1337exp/taoeditor/vue`)

Read-only view. No TaoUI, no editing engine. Add `class="tao-prose"` under TaoUI.

| Prop | Default | What |
| --- | --- | --- |
| `doc` | | The stored document. Anything else renders as an empty paragraph. |
| `profile` | `'article'` (the widest) | What to allow when showing. |
| `spaced` | by profile | A gap between paragraphs. |
| `maxRows` | | Cut a long text to that many lines with a button for the rest; whole on a server. |
| `moreLabel`, `lessLabel` | `Show more`, `Show less` | The texts of the button. |

Event `mention(id)`: a mention was clicked; `ref-open(id)`: a ref was clicked. Both are plain text unless something listens. Spoilers open on click.

## `@1337exp/taoeditor/core` (no DOM, runs on a server)

- `normalizeDoc(input, profile) → { doc, issues }` — the gate. Never throws.
- `toHtml(doc, profile?)`, `toRenderTree`, `serializeTree` — safe HTML / a render tree.
- `toPlainText(doc)`, `isEmptyDoc(doc)`, `emptyDoc()`.
- `markdownToDoc(markdown, profile?, { softBreaks? })` imports CommonMark with GFM tables and strikethrough into a normalized document. `softBreaks` defaults to `'break'` and accepts `'space'`.
- `docToMarkdown(input, { profile? })` normalizes the input and exports Markdown in the same dialect. Both functions default to the `article` profile. Markdown export drops formatting that the dialect cannot represent, such as colour and alignment.
- `PROFILES`, `resolveProfile`, `withoutFeatures(base, { marks, nodes, features })`, `defineProfile({ name, nodes, marks, features?, spaced? })`.
- Names: marks `link ref bold italic underline strike superscript subscript size color background spoiler code`; nodes `paragraph heading
  blockquote codeBlock bulletList orderedList listItem horizontalRule hardBreak mention table tableRow tableCell tableHeader` (taking `table` away takes its
  parts too); features `indent align history` (`history` = the Undo and Redo buttons).
- `safeUrl`, `parseColor` (`#rgb`, `#rrggbb`, `rgb()` → `#rrggbb`), `MAX_DEPTH`, `TABLE_MAX_ROWS` (50), `TABLE_MAX_COLUMNS` (20).

## `createEditor(parent, options)` (`@1337exp/taoeditor/editor`)

For your own toolbar or your own framework. Options: `profile`, `doc`, `submit`, `mentions`, `placeholder`, `class`, `label`, `readOnly`,
`onChange`, `onSend`, `onUpdate`. The handle: `getDoc`, `setDoc`, `clear`, `isEmpty`, `issues` (must stay empty), `toggleMark`,
`isMarkActive`, `setLink`, `setRef` (an id or `null`)/`refAt`, `insertRef`, `setColor`/`colorOf`, `setSize`/`sizeOf`, `setAlign`/`alignOf`, `setBlockStyle`/`blockStyleAt`, `toggleList`,
`toggleQuote`, `toggleCodeBlock`, `indent`/`outdent`, `canIndent`/`canOutdent`, `isBlockActive`, `clearFormatting`, `insertMention`,
`insertText`, `insertRule` (a divider at the caret), `insertTable`, `inTable`, `tableCommand`/`canTableCommand`, `undo`/`redo`, `canUndo`/`canRedo`, `focus`, `destroy`.
Commands return `false` when they do not apply. `mentions: { onTrigger, onKey, as: 'ref' }` makes `@` work where a ref can be (then
`insertRef`, not `insertMention`).

## Limits (the model)

Nesting at most 12 deep. A table is a rectangle: at most 50 rows by 20 columns, no merged cells, no table inside a table or a cell's
quote, only at the top level. Cells hold paragraphs and lists. Mention `id`: `^[\w.:-]{1,64}$`, label up to 80 characters. Indent 0–8.
Colours are stored as `#rrggbb`. Black ink and white paper in pasted HTML are ignored.

## Styling variables (`--te-*`)

Read with built-in fallbacks, so the editor looks right without TaoUI. The bridge `taoui.css` maps the themed ones (colours, fonts, radii,
shadows) to TaoUI tokens. The dotted line of a ref: `--te-ref-line`. The divider: `--te-rule` (its line, `none` for none) and `--te-rule-mark` (text in its place, a book: `'* * *'`). The rows of the lists after `@` and in «Link to…»: `--te-item-padding-y`, `--te-item-padding-x` (the bridge sets them to the padding of a TaoUI control), `--te-pic-size` (the slot of a picture). The tooltip of a ref: `--te-tip-padding-y`, `--te-tip-padding-x` (the padding of a TaoUI tooltip). Sizes you set yourself: `--te-min-height`, `--te-max-height`, `--te-sticky-top`, `--te-z-sticky` (the sticky bar over your own headers, 5 by default), `--te-block-gap`, `--te-emoji-columns`, `--te-z`. The full list is in the comment at the top of `editor.css` and `content.css`.
