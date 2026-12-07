# TaoEditor: recipes

## A comment box

```vue
<TaoEditor
  v-model="draft"
  profile="comment"
  submit="mod-enter"
  :min-rows="3"
  :max-rows="10"
  :mentions="findPeople"
  placeholder="Write a comment…"
  @send="post"
/>
```

`@send` gives a non-empty document: send it to the server, then `clear()` through a ref. On the server: `normalizeDoc(body, PROFILES.comment)`
before you save, and check every mention `id` (it exists, the author may mention it). Show it with
`<TaoEditorView :doc="comment.doc" profile="comment" class="tao-prose" :max-rows="4" @mention="openProfile" />`.

## A chat input

```vue
<TaoEditor v-model="draft" profile="chat" submit="enter" :min-rows="1" :max-rows="6" :mentions="findPeople" @send="sendMessage" />
```

Enter sends, Shift+Enter breaks the line, an IME composition never sends. Add `emoji` for an emoji button.

## An article or a note

```vue
<TaoEditor v-model="doc" profile="article" sticky emoji />
```

`sticky` keeps the toolbar on the screen while the page scrolls; `--te-sticky-top: 56px` when the page has a fixed header.

## An editor in a side pane or a column of its own

```vue
<section class="pane">
    <h2>Notes</h2>
    <TaoEditor v-model="doc" profile="article" fill />
</section>
```

```css
.pane { display: flex; flex-direction: column; height: 100%; min-height: 0; }
```

`fill` makes the editor take what the column has left: the toolbar keeps its height, the field takes the rest and scrolls inside.
The container is a flex column (the editor grows in it) or any box with a height. Do not add `flex`, `height` or `min-height` rules
to `.tao-editor-root` or `.tao-editor` yourself.

## Words that point at the app's things (a book: characters, places)

```vue
<TaoEditor v-model="chapter" profile="article" fill :tools="tools" :refs="findInBook" :ref-info="describe" :show-refs="showLinks" @ref-open="openEntity" />
```

```ts
import { DEFAULT_TOOLBAR } from '@1337exp/taoeditor/vue/taoui';

const tools = [['ref'], ...DEFAULT_TOOLBAR] as const; // «Link to…» first, a group of its own that never folds into «More»
```

`findInBook(query)` returns `{ id, label, hint?, icon?, avatar? }` items; `describe(id)` returns `{ label, hint?, missing? }` from what
the app has now (nothing for a deleted one: the tooltip says «Not found»). Select words and press «Link to…» (Ctrl/Cmd+Shift+L), or
type `@` (refs take `@` only when there is no `mentions`). The words stay as written; collect the ids from the stored document
(`marks` of type `ref`) for «where is this character mentioned», and take the mark off (not the words) when the thing is deleted.
Markdown keeps them as `[words](ref:id)`.

A change of scene is the divider (the Divider button, `* * *` in Markdown). Show it as a book does:

```css
.chapter { --te-rule: none; --te-rule-mark: '* * *'; }
```

## A project's own profile

```ts
import { withoutFeatures, defineProfile } from '@1337exp/taoeditor/core';

const noTables = withoutFeatures('article', { nodes: ['table'] });
const small = defineProfile({ name: 'notes', nodes: ['blockquote', 'bulletList', 'orderedList'], marks: ['bold', 'italic', 'link'] });
```

Use the same profile object in the editor, the viewer and on the server.

## A server (previews, e-mails, search, push)

```ts
import { normalizeDoc, toHtml, toPlainText, PROFILES } from '@1337exp/taoeditor/core';

const { doc } = normalizeDoc(JSON.parse(body), PROFILES.comment);
const preview = toPlainText(doc).slice(0, 140);
const html = toHtml(doc, PROFILES.comment); // safe: text escaped, links checked, no script
```

A spoiler is a plain `span.tao-spoiler` in `toHtml`: hidden by CSS without a script; where readers must open it use `TaoEditorView`.

## Your language

English and Russian come with the package and follow TaoUI: `setTaoLocale(localeRu)` (or `createKitPrefs`) and the toolbar is Russian,
no prop needed. `labels` is for the rest:

```ts
import { labelsEn } from '@1337exp/taoeditor/vue/taoui';

const mine = { bold: 'Жирный' };                       // one word of your own, the rest follows TaoUI
const german = { bold: 'Fett', italic: 'Kursiv' };      // another language (TaoUI in `de`): any subset, the rest is English
const keepEnglish = labelsEn;                          // English under Russian TaoUI
```

## Without TaoUI

Use `createEditor` from `/editor` with your own toolbar and `/content.css`, `/editor.css`, `prosemirror-view/style/prosemirror.css`.
Set `--te-*` variables for the look. The viewer `TaoEditorView` needs no TaoUI either.

## Mistakes that look fine and are not

- Saving `editor.getDoc()` without `normalizeDoc` on the server: the client is not trusted.
- A different profile in the viewer than the author had: the viewer hides what its profile does not allow (a wider `article` default is used for showing).
- Trusting a mention or ref `id` from the document.
- Leaving a button out of `tools` to take a feature away: its key still works and pasted formatting still comes in. Take it away
  in the profile.
- Putting the stored JSON or its text through `v-html`: render with the viewer or `toHtml`.
- Expecting typing or pasting to convert Markdown. For an explicit import, pass `markdownToDoc(markdown, profile)` to the editor as its document.
- Wrapping the editor in an element with `overflow: hidden` and using `sticky`: sticky needs a scrolling ancestor that is the page or the container you mean.
