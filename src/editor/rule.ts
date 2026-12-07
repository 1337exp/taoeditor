/**
 * The divider (`horizontalRule`, HTML's `<hr>`): a break between the parts of a text that are not a heading, such as a change of
 * scene in a story or of topic in an article. A book draws it as `* * *` (`--te-rule-mark`), an article as a line.
 * It is put in by the toolbar only: typing `* * *` stays text, like everything typed (nothing is converted behind the writer's back).
 *
 * Разделитель (`horizontalRule`, `<hr>` в HTML): граница между частями текста, которая не заголовок, например смена сцены в
 * рассказе или темы в статье. Книга рисует его как `* * *` (`--te-rule-mark`), статья линией. Ставится только кнопкой
 * панели: набранное `* * *` остаётся текстом, как всё набранное (ничего не превращается за спиной у автора).
 */
import type { Schema } from 'prosemirror-model';
import { TextSelection, type Command, type Transaction } from 'prosemirror-state';

/** After the divider at `at`: the caret at the start of the next paragraph, a new empty one when what follows is not a text. */
function caretAfter(tr: Transaction, schema: Schema, at: number): Transaction {
    const after = at + 1;
    const next = tr.doc.resolve(after).nodeAfter;
    if (!next || !next.isTextblock || next.type.spec.code) tr.insert(after, schema.nodes.paragraph.create());
    return tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
}

/**
 * Puts a divider at the caret. In a paragraph of the top level: an empty one becomes the divider, at its start or end the divider
 * goes before or after it, in its middle the paragraph is split; a selection is replaced. Anywhere else (a heading, a list, a
 * quote, a table, code) it goes after the block of the top level. The caret goes to the line after it (a new empty one when
 * a list or a table follows).
 * Ставит разделитель у каретки. В абзаце верхнего уровня: пустой становится разделителем, в начале или в конце разделитель
 * встаёт до или после него, в середине абзац делится; выделение заменяется. В любом другом месте (заголовок, список,
 * цитата, таблица, код) он встаёт после блока верхнего уровня. Каретка уходит на строку после него (новую пустую, если
 * дальше список или таблица).
 */
export function insertRule(schema: Schema): Command {
    const rule = schema.nodes.horizontalRule;
    if (!rule) return () => false;
    return (state, dispatch) => {
        const { $from } = state.selection;
        if (!dispatch) return true;
        const tr = state.tr;
        let at: number;
        if ($from.depth === 1 && $from.parent.type === schema.nodes.paragraph) {
            tr.deleteSelection();
            const $p = tr.selection.$from;
            if ($p.parent.content.size === 0) {
                at = $p.before();
                tr.replaceWith(at, $p.after(), rule.create());
            } else if ($p.parentOffset === 0) {
                at = $p.before();
                tr.insert(at, rule.create());
            } else if ($p.parentOffset === $p.parent.content.size) {
                at = $p.after();
                tr.insert(at, rule.create());
            } else {
                tr.split($p.pos);
                at = $p.pos + 1;
                tr.insert(at, rule.create());
            }
        } else {
            at = $from.depth >= 1 ? $from.after(1) : $from.pos;
            tr.insert(at, rule.create());
        }
        dispatch(caretAfter(tr, schema, at));
        return true;
    };
}

