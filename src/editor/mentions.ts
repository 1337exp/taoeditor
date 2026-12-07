/**
 * The "@" trigger. The engine only notices that the caret is inside `@query` and tells the host (a list of people
 * is the host's UI, the people are the host's data). Nothing is converted: if the person ignores the list, what
 * they typed stays text. A mention is created only when the host calls `insertMention`.
 *
 * Триггер «@». Движок лишь замечает, что каретка внутри `@запрос`, и сообщает хосту (список людей это интерфейс
 * хоста, люди это его данные). Ничего не превращается: если список проигнорировать, набранное остаётся текстом.
 * Упоминание создаётся только когда хост вызывает `insertMention`.
 */
import type { EditorState } from 'prosemirror-state';
import { Plugin, PluginKey } from 'prosemirror-state';

/** The text being typed after `@`, and where it is (document positions, `@` included). */
export interface MentionTrigger {
    query: string;
    from: number;
    to: number;
}

export interface MentionHooks {
    /** The caret entered `@query` (or the query changed), or left it (`null`). / Каретка вошла в `@запрос` или вышла. */
    onTrigger(trigger: MentionTrigger | null): void;
    /**
     * ArrowUp, ArrowDown, Enter, Tab while a trigger is active. Return true when the key was used (the list moved or
     * chose), false to let the editor handle it (no list, nothing to choose).
     * Стрелки, Enter, Tab при активном триггере. true, если клавиша использована, false — пусть обработает редактор.
     */
    onKey(event: KeyboardEvent): boolean;
    /**
     * What the host puts in when a name is chosen: a `mention` node (the default, `insertMention`), or the name as plain text
     * with a `ref` mark (`insertRef`, 0.7.0). It decides where `@` can open a list.
     * Что хост вставляет по выбору: узел `mention` (по умолчанию) или имя простым текстом с меткой `ref`. От этого зависит,
     * где `@` открывает список.
     */
    as?: 'mention' | 'ref';
}

/** `@` at the start of a block or after a space or a bracket: an e-mail (`a@b`) is not a trigger. */
const TRIGGER = /(?:^|[\s(])@([\p{L}\p{N}_.-]{0,32})$/u;
const OBJECT = String.fromCharCode(0xfffc);

const key = new PluginKey<number | null>('taoeditor-mention');

function find(state: EditorState, as: 'mention' | 'ref'): MentionTrigger | null {
    const { selection, schema } = state;
    if (!selection.empty) return null;
    const $head = selection.$head;
    if (!$head.parent.isTextblock) return null;
    if (as === 'ref') {
        const ref = schema.marks.ref;
        if (!ref || !$head.parent.type.allowsMarkType(ref)) return null;
    } else {
        const mention = schema.nodes.mention;
        if (!mention || !$head.parent.canReplaceWith($head.index(), $head.index(), mention)) return null;
    }
    if ($head.marks().some((m) => m.type.name === 'code')) return null;
    const before = $head.parent.textBetween(0, $head.parentOffset, undefined, OBJECT);
    const match = TRIGGER.exec(before);
    if (!match) return null;
    const query = match[1];
    return { query, from: $head.pos - query.length - 1, to: $head.pos };
}

export function mentionPlugin(hooks: MentionHooks): Plugin {
    const as = hooks.as ?? 'mention';
    let active: string | null = null; // what the host was last told, to tell it only changes

    // A document replaced from outside (`setDoc`, `clear`) makes a new state, and the engine builds the plugin views
    // again without an update: the old view goes and tells the host the trigger is over, or its list would stay up and
    // a pick would write into the new text at the old places.
    // Документ, заменённый снаружи (`setDoc`, `clear`), это новое состояние, и движок строит виды плагинов заново без
    // update: старый вид уходит и говорит хосту, что триггера нет, иначе список остался бы, а выбор писал бы в новый
    // текст по старым местам.
    return new Plugin<number | null>({
        key,
        // The place of an `@` the person dismissed with Escape: no list for it until the caret leaves that `@`.
        state: {
            init: () => null,
            apply(tr, dismissed, _old, next) {
                const meta = tr.getMeta(key) as { dismiss: number } | undefined;
                if (meta) return meta.dismiss;
                const trigger = find(next, as);
                return trigger && dismissed !== null && trigger.from === tr.mapping.map(dismissed) ? trigger.from : null;
            },
        },
        view() {
            return {
                update(view) {
                    const dismissed = key.getState(view.state);
                    let trigger = view.composing ? null : find(view.state, as);
                    if (trigger && dismissed === trigger.from) trigger = null;
                    const id = trigger ? `${trigger.from}:${trigger.to}:${trigger.query}` : null;
                    if (id === active) return;
                    active = id;
                    hooks.onTrigger(trigger);
                },
                destroy() {
                    if (active === null) return;
                    active = null;
                    hooks.onTrigger(null);
                },
            };
        },
        props: {
            handleKeyDown(view, event) {
                if (active === null || event.isComposing) return false;
                if (event.key === 'Escape') {
                    const trigger = find(view.state, as);
                    if (!trigger) return false;
                    view.dispatch(view.state.tr.setMeta(key, { dismiss: trigger.from }));
                    return true;
                }
                if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab'].includes(event.key)) return hooks.onKey(event);
                return false;
            },
        },
    });
}
