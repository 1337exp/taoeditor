/**
 * The `ref` mark in the editor: any text that names something of the app (a character, a place) carries the id of it. The text
 * is never changed by it: a ref is set on what is written, taken off, or put in from the `@` list as the chosen name.
 *
 * Метка `ref` в редакторе: любой текст, который называет что-то из приложения (персонажа, место), несёт его id. Текст она не
 * меняет: метку ставят на написанное, снимают, или вставляют из списка `@` выбранным именем.
 */
import type { Mark } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';
import { MARKS, NODES } from '../core';
import type { MentionTrigger } from './mentions';

/** A ref in the document: its id and where its text is. / Метка в документе: id и где её текст. */
export interface RefSpan {
    id: string;
    from: number;
    to: number;
}

/** The id of a ref as the core checks it, or null. / Id метки по проверке ядра или null. */
export const refId = (id: unknown): string | null => {
    const clean = MARKS.ref.attrs!.id.check(id);
    return typeof clean === 'string' ? clean : null;
};

/**
 * The ref the caret is in or touches (a caret right after a name counts: the mark does not stretch, so the caret there is
 * outside it), with the whole run of text that carries the same mark.
 * Метка, в которой стоит каретка или которой она касается, со всем отрезком текста с той же меткой.
 */
function refAround(state: EditorState): RefSpan | null {
    const type = state.schema.marks.ref;
    const { $from } = state.selection;
    if (!type || !$from.parent.isTextblock) return null;
    const start = $from.start();
    const at = $from.pos;
    const pieces: { from: number; to: number; mark: Mark | undefined }[] = [];
    $from.parent.forEach((child, offset) => {
        pieces.push({ from: start + offset, to: start + offset + child.nodeSize, mark: type.isInSet(child.marks) });
    });
    // inside first, then the piece that ends at the caret, then the one that starts there
    const index = [
        pieces.findIndex((p) => p.mark && p.from < at && at < p.to),
        pieces.findIndex((p) => p.mark && p.to === at),
        pieces.findIndex((p) => p.mark && p.from === at),
    ].find((i) => i >= 0);
    if (index === undefined) return null;
    const mark = pieces[index]!.mark!;
    let first = index;
    let last = index;
    while (first > 0 && pieces[first - 1]!.mark?.eq(mark)) first -= 1;
    while (last < pieces.length - 1 && pieces[last + 1]!.mark?.eq(mark)) last += 1;
    return { id: String(mark.attrs.id), from: pieces[first]!.from, to: pieces[last]!.to };
}

/**
 * The ref at the selection: with a caret the one it is in or touches, with a selection the first one inside it (its span is
 * the selection then). Null when there is none.
 * Метка у выделения: у каретки та, в которой она стоит или которой касается, у выделения первая внутри него.
 */
export function refAt(state: EditorState): RefSpan | null {
    const type = state.schema.marks.ref;
    const { from, to, empty } = state.selection;
    if (!type) return null;
    if (empty) return refAround(state);
    let found: string | null = null;
    state.doc.nodesBetween(from, to, (node) => {
        const mark = found === null ? type.isInSet(node.marks) : undefined;
        if (mark) found = String(mark.attrs.id);
    });
    return found === null ? null : { id: found, from, to };
}

/**
 * Sets a ref with this id on the selection (a caret in a ref: on that whole ref), or takes it off with `null`. A link there gives
 * way: the two never meet. False for a bad id, an empty selection outside a ref, or a profile without refs.
 * Ставит метку на выделение (каретка в метке: на всю метку) или снимает её (`null`). Ссылка там уступает.
 */
export function setRef(id: string | null): Command {
    return (state, dispatch) => {
        const type = state.schema.marks.ref;
        if (!type) return false;
        const clean = id === null ? null : refId(id);
        if (id !== null && clean === null) return false;
        const { from, to, empty } = state.selection;
        // white space at the edges stays out (a double click selects the space after a word)
        const blank = (at: number): boolean => /\s/.test(state.doc.textBetween(at, at + 1, '\n', '\n'));
        let a = from;
        let b = to;
        while (a < b && blank(a)) a += 1;
        while (b > a && blank(b - 1)) b -= 1;
        const span = empty ? refAround(state) : a < b ? { from: a, to: b } : null;
        if (!span) return false;
        if (dispatch) {
            let tr = state.tr.removeMark(span.from, span.to, type);
            if (clean !== null) tr = tr.addMark(span.from, span.to, type.create({ id: clean }));
            dispatch(tr);
        }
        return true;
    };
}

/**
 * Replaces the `@query` of a trigger with the chosen name as plain text with a ref, and a space after it without one. The name
 * keeps the marks that were at the `@` (bold stays bold). False for a bad id or name.
 * Заменяет `@запрос` выбранным именем: простой текст с меткой и пробел без неё. Имя сохраняет марки, что были у `@`.
 */
export function insertRef(trigger: MentionTrigger, item: { id: string; label: string }): Command {
    return (state, dispatch) => {
        const type = state.schema.marks.ref;
        const id = refId(item.id);
        const label = NODES.mention.attrs!.label.check(item.label);
        if (!type || id === null || typeof label !== 'string') return false;
        if (dispatch) {
            const around = state.doc.resolve(trigger.from).marks().filter((m) => m.type !== type);
            const name = state.schema.text(label, type.create({ id }).addToSet(around));
            const space = state.schema.text(' ', around);
            dispatch(state.tr.replaceWith(trigger.from, trigger.to, [name, space]).scrollIntoView());
        }
        return true;
    };
}
