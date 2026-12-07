# TaoEditor

<p align="center">
  <img src="https://raw.githubusercontent.com/1337exp/taoeditor/main/docs/media/comments.png" alt="The comment composer with its toolbar, a draft with a mention, bold, italic and a superscript, and the list of people that opens after @" width="420">
  <img src="https://raw.githubusercontent.com/1337exp/taoeditor/main/docs/media/features.png" alt="The Features page: a project switched Bold off, a Google Docs run was pasted, the bold came in as plain text and the colours stayed" width="420">
</p>

**English** · [Русский](README.ru.md)

An embeddable rich-text editor for comments, chat messages, notes and articles, built to sit in the TaoUI / TaoUX family. One document model and one set of rules for all of them; a project chooses what it uses, and the choice holds everywhere at once: the toolbar, the hotkeys, pasted text, a stored document.

**Stack:** TypeScript 6, Vue 3 (optional), [ProseMirror](https://prosemirror.net) as the editing engine (nine small MIT packages, exact versions), [TaoUI](https://www.npmjs.com/package/@1337exp/taoui) for the toolbar, ESM only. The document, the allowlists, the link policy and the viewer are ours, so the engine stays replaceable without touching what is stored.

```bash
npm install
npm run dev          # start page at http://localhost:5173/, demo at /demo/, lab at /lab/
npm run demo         # standalone demo at http://localhost:5197/
npm test             # core, engine, viewer and component tests
npm run typecheck
npm run build        # the library and its declarations
npm run mutate       # break the code on a copy, one thing at a time, and check that the tests notice
npm run screenshot   # docs/media/*.png for this README, needs Chrome or Edge
```

## Use

```bash
npm install @1337exp/taoeditor "@1337exp/taoui@^6.2.3" "vue@^3.5.0"
```

```ts
import '@1337exp/taoui/styles.css';
import 'prosemirror-view/style/prosemirror.css';
import '@1337exp/taoeditor/content.css';
import '@1337exp/taoeditor/editor.css';
import '@1337exp/taoeditor/taoui.css'; // the bridge: the editor follows the TaoUI theme
```

```vue
<script setup lang="ts">
import { withoutFeatures } from '@1337exp/taoeditor/core';
import { TaoEditorView } from '@1337exp/taoeditor/vue';
import { TaoEditor } from '@1337exp/taoeditor/vue/taoui';

// a project chooses what it uses: no bold, no alignment
const profile = withoutFeatures('comment', { marks: ['bold'], features: ['align'] });
</script>

<template>
    <TaoEditor v-model="doc" :profile="profile" submit="mod-enter" :mentions="findPeople" @send="post" />
    <TaoEditorView :doc="saved" :profile="profile" class="tao-prose" @mention="openProfile" />
</template>
```

On a server (previews, e-mails, search) use `@1337exp/taoeditor/core`: `normalizeDoc`, `toHtml`, `toPlainText`, `docToMarkdown`, `markdownToDoc`. Without TaoUI use `/core` and `/editor` with your own toolbar; the look comes from `--te-*` variables with neutral defaults.

## What it does

- **Own stored document**: a versioned JSON tree (`{ v: 1, content: [...] }`). No HTML is ever stored, and the engine's own JSON is never the format.
- **A normalizer is the gate**: untrusted JSON in, a canonical valid document out, never throws. Unknown or forbidden nodes are unwrapped (the text survives), links go through one allowlist (`https`/`http`, no credentials), control characters are stripped, nesting is capped.
- **Choose what the project uses.** Ready profiles `chat`, `comment`, `article` (the article has everything; a comment has the bar of Reddit: bold, italic, strikethrough, superscript, size, link, lists, spoiler, quote, code, code block, table, and no colours, underline, subscript, alignment, indents or Undo and Redo buttons (the keys work); a chat has no superscript either); make your own with `withoutFeatures(...)` or `defineProfile(...)`. What a profile leaves out has no button, its hotkey does nothing, pasted formatting that has it comes in as plain text, and a stored document is shown without it. A typo in a name throws.
- **The bar of a mail client**: undo and redo, bold, italic, underline, strikethrough, superscript and subscript, code, spoiler, link, text size, text and background colour (a grid of 80 and a field for any other), alignment, numbered and bulleted lists, quote, code block, tables, a divider, indents, paragraph style (normal text, Heading 1 to 3), clear formatting. Gmail and Docs hotkeys. Fixed or `floating` over the selection. The buttons a profile cannot use are not shown; which buttons show and in what groups, the app can set (`tools`).
- **A divider** (`article`): a break between parts of a text that is not a heading, a change of scene in a story (HTML's `<hr>`, `* * *` in Markdown). A button of the toolbar puts it at the caret (an empty line becomes it, a line is split in its middle) and the caret on the line after it; typed `* * *` stays text. A line by default; a book shows a mark instead: `--te-rule: none; --te-rule-mark: '* * *'`. In plain text it is an empty line, so the stars are not counted as words.
- **Tables** (`comment` and `article`; `chat` has none): a size picker in the toolbar, then a menu for the table the caret is in (rows and columns above, below, before, after, delete; a header row; delete the table). Tab and Shift+Tab walk the cells and leave at the ends, so the keyboard is never trapped. A table is a plain rectangle: no merged cells (a pasted merge comes in as single cells), at most 50 rows by 20 columns, no table inside a table. A profile without tables shows a pasted table as text.
- **Nothing is converted behind your back.** What is typed or pasted stays what it was: text that looks like Markdown stays text. Formatting exists only when it was applied explicitly or came as real formatting in the pasted HTML (Google Docs, Word and Gmail runs are read, their black ink and white paper are not).
- **Markdown, but only when the app asks**: `docToMarkdown` and `markdownToDoc` in `/core` (see below). Nothing in the editor calls them.
- **Safe paste and safe output**: Ctrl+Shift+V pastes only the text (like Gmail and Docs; no button on purpose); pasted HTML is read only through the schema's rules, so scripts, handlers, images and unsafe links cannot get in; the output never takes a string as markup, and a colour can put nothing but a colour into a style.
- **Mentions** (`@name`): one unit in the text with an `id` and the label shown at the time. The editor only notices `@query`; the list of people is the app's (`mentions` prop: a function that returns people, now or as a promise). It works with the keys and the mouse and is announced to screen readers. **The `id` is a claim, the app must check it.**
- **Refs** (the `ref` mark, `article`): any words can carry the id of something the app knows, a character or a place, and stay exactly as written ("the old keeper" points at Tomas). With the `refs` prop (a search, like `mentions`) the toolbar has "Link to…" (Ctrl/Cmd+Shift+L) for the selected words, and `@` puts in the chosen name as text with a ref, unless `mentions` is set. `refInfo` tells the tooltip on hover what a ref is now ("Not found" for a deleted one), `@ref-open` opens it (Ctrl/Cmd+click, "Open"). A quiet dotted line; `:show-refs="false"` (or the class `tao-refs-hidden` on any ancestor) hides it until the pointer is over the words. In Markdown `[words](ref:id)`. **The `id` is a claim here too.**
- **Long texts**: `minRows` and `maxRows` set the height of the field in lines (a chat from 1 to 6), `TaoEditorView` with `maxRows` cuts a long comment and adds "Show more"; `sticky` keeps the toolbar on the screen while the page scrolls (an article); `maxHeight` makes the field grow up to a height and then scroll inside (a comment, a chat); `fill` makes the editor take the height of its container, the toolbar on top and the field scrolling below it (a side pane, a page of notes). The right-click menu stays the browser's on purpose: it has the spell check.
- **Chat and comments**: Enter or Ctrl+Enter sends, Shift+Enter breaks the line, an IME composition never sends; an emoji button when you add the `emoji` prop (off by default; plain Unicode text); no gap between paragraphs by default (Enter is a line), a gap for articles (`spaced`).
- **A viewer** (`TaoEditorView`) that never loads the editing engine: spoilers open on click, mentions and refs are buttons when the app listens (`@mention`, `@ref-open`). The same render runs on a server (`toHtml`).
- **Made for TaoUI, usable without it**: only files in `src/vue/taoui/` import TaoUI (a test guards the layers); `taoui.css` is the single file that names TaoUI tokens, and a test checks that every one of them exists in the installed TaoUI. Under `tao-prose` the typography of the text is TaoUI's, so tune it with TaoUI tokens on a wrapper (`--tao-line-height-body: 1.45`), not with `--te-line-height`: the bridge maps TaoUI to the editor, not back.
- **Speaks the language of TaoUI**: English and Russian ship (`labelsEn`, `labelsRu` from `/vue/taoui`), and `TaoEditor` takes the one of the kit's language (`setTaoLocale`, `createKitPrefs`, or `provideTaoLocale` for one block), switching with it. `labels` (any subset) lies on top: a word of your own, or a whole other language. `TaoEditorView` cannot import TaoUI, so its "Show more" stays a prop (`moreLabel`, `lessLabel`).

## Markdown, only when you ask

Two functions in `@1337exp/taoeditor/core`: no DOM, no new dependency, a hand-written reader for the subset the model has. An app that does not import them pays nothing (the build is tree-shakeable). They are explicit doors for a server, an export or an AI agent that reads and writes light Markdown; **the editor itself still never converts anything when you type or paste.**

```ts
import { PROFILES, docToMarkdown, markdownToDoc } from '@1337exp/taoeditor/core';

const md = docToMarkdown(doc);                       // a Doc -> CommonMark with GFM tables and strikethrough
const back = markdownToDoc(md, PROFILES.comment);    // text -> a canonical Doc for the profile (default: article)
```

- `docToMarkdown(doc, { profile? })`: `doc` is anything, it is normalized first (default profile `article`); never throws; no trailing newline.
- `markdownToDoc(markdown, profile?, { softBreaks? })`: the result already went through `normalizeDoc`; what the profile does not allow degrades the way the normalizer degrades it (a heading in a chat is a paragraph, a table in a profile without tables is its cells as paragraphs, the text stays); never throws, broken Markdown is text. A single line end inside a paragraph is a hard break by default (`softBreaks: 'space'` makes it a space, as strict CommonMark does).
- Text is escaped on export, so `markdownToDoc(docToMarkdown(doc))` gives the same document back for everything Markdown can say (checked on tricky text: `*`, `_`, `#` and `>` at a line start, `1.`, `-`, backticks, `[`, `|` in tables, `<`, `&amp;`, in paragraphs, headings, lists, quotes, cells and inside marks, and on a seeded run of random documents).

| Document | Markdown |
|---|---|
| paragraph; hard break | text, a blank line between paragraphs; a backslash at the end of the line (in a table cell `<br>`) |
| heading 1 to 3 | `#`, `##`, `###` (read: deeper than 3 becomes 3, closing `#` and `===` / `---` underlines are read) |
| bold, italic, strikethrough | `**x**`, `*x*`, `~~x~~` (read: `__x__` and `_x_` too) |
| code (mark) | `` `x` `` (the fence is longer than any run of backticks inside) |
| link | `[text](url)` (read: a title is ignored, `<https://…>` is a link, `![alt](url)` becomes the text `alt` as a link, since the model has no image) |
| bulleted, numbered list, nesting, start number | `- a`, `1. a`, nested by indent; two lists in a row use different markers (`-` then `*`, `.` then `)`) so they do not merge |
| quote | `> ` |
| code block, language | a fence with an info string (read: `~~~` and an indented block too) |
| table | GFM; the header row of `tableHeader` cells is the header; a table with no header row gets an empty header row, which reads back as "no header" |
| divider (`horizontalRule`, `article`) | `* * *` (read: `---`, `***`, `___`, `- - -` too; a profile without it drops it, the blocks stay apart) |
| task list `- [ ]` | not in the model: `[ ]` and `[x]` stay text |
| mention | written as `@name`, read back as plain text |
| ref | `[words](ref:id)` both ways; a bad id leaves the words without a mark (an image is never a ref) |

**Lost on export** (Markdown has no syntax for it; the text stays): text colour, background colour, size, underline, superscript, subscript, spoiler, alignment, indents. Also: a mention becomes plain `@name`; empty paragraphs; a list or several paragraphs inside a table cell are flattened into one line (`<br>`, list markers as text); white space at the edge of a marked run moves outside the marks, and a marked run that is only white space loses its marks; leading and trailing spaces of a line are not kept; a hard break at the very end of a paragraph is not kept.

**Known limits of the reader.** It is not a full CommonMark: no link reference definitions (`[a][b]`), no raw HTML (only `<br>` in table cells and `<scheme:…>` autolinks), no entities (`&amp;` stays as typed), no bare-URL autolinks, no footnotes or definition lists. Delimiters follow CommonMark flanking rules (an emphasis next to punctuation that touches a word may stay literal, as it does on GitHub); only stars and tildes look through each other, so marks that end together inside a word (`a*~~b~~*c`) read back. Nesting deeper than the normalizer's cap becomes text. Lists are read leniently: a line indented more than its parent marker belongs to the item. A table cell cannot hold a block. Marks that meet three or more at one point inside a word may not survive the round trip.

## How it is built

```
src/core       no DOM, runs on a server too: model, schema and profiles, normalizer, links, colours, render (tree and HTML), Markdown in and out
src/editor     the ProseMirror layer: schema from core, keys, history, blocks, mentions, createEditor()
src/vue        TaoEditorView: the viewer, no TaoUI, no engine
src/vue/taoui  TaoEditor: the only place that imports TaoUI
src/styles     content.css, editor.css, taoui.css (the bridge)
demo/          the demo page; lab/ the engine's workbench; neither is part of the package
tests/         core (node), engine, viewer and component (jsdom), layers, the bridge
```

Imports are by subpath, there is no root entry: `@1337exp/taoeditor/core`, `/editor`, `/vue`, `/vue/taoui`, `/content.css`, `/editor.css`, `/taoui.css`. `vue` and `@1337exp/taoui` are optional peer dependencies.

For assistants: a skill in `skills/taoeditor` ships with the package (setup, rules, API, recipes). The decisions, what is proven and what is not: [docs/architecture.ru.md](docs/architecture.ru.md) (Russian). The release notes: [CHANGELOG.md](CHANGELOG.md).

## Not yet

- Images, embeds; merged table cells and column widths; custom (picture) emoji.
- Checked only by hand in Chromium and by tests in jsdom: **IME on Android and iOS (and Japanese or Korean composition), touch devices, Firefox and Safari are not checked yet.**

## License

MIT, see [LICENSE](LICENSE). ProseMirror is MIT, © Marijn Haverbeke and contributors.

## Us

Homepage: [666.io](https://666.io). If you want to help, suggest an idea or just talk, come by.
