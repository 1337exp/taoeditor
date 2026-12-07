/**
 * Markdown to a document. A small hand-written reader for the subset the document model has: paragraphs, headings 1 to 3,
 * quotes, fenced and indented code, bullet and ordered lists with nesting, tables (GFM), and the marks bold, italic,
 * strikethrough, inline code, link, and a ref (`[text](ref:id)`). It never throws: what it does not understand stays text. The result goes through
 * `normalizeDoc`, so it is already canonical for the profile. This is an explicit door: the editor itself never reads Markdown.
 *
 * Markdown в документ. Небольшой читатель, написанный вручную, под то, что есть в модели: абзацы, заголовки 1–3, цитаты,
 * код (ограждённый и с отступом), списки с вложенностью, таблицы (GFM) и марки: жирный, курсив, зачёркнутый, код, ссылка и метка ref (`[текст](ref:id)`).
 * Не бросает исключений: непонятное остаётся текстом. Результат проходит через `normalizeDoc`, то есть уже канонический
 * для профиля. Это явная дверь: сам редактор Markdown не читает.
 */
import { DOC_VERSION, type Doc, type DocMark, type DocNode } from './model';
import { MAX_DEPTH, normalizeDoc } from './normalize';
import { PROFILES, type Profile } from './schema';

export interface MarkdownImportOptions {
    /**
     * What a single line end inside a paragraph becomes: a hard break (`'break'`, the default: what chats and agents
     * expect) or a space (`'space'`, strict CommonMark). A backslash or two spaces at the end of a line is always a hard break.
     * Во что превращается одиночный перевод строки внутри абзаца: в жёсткий перенос (`'break'`, по умолчанию) или
     * в пробел (`'space'`, строгий CommonMark). Обратная косая или два пробела в конце строки — всегда жёсткий перенос.
     */
    softBreaks?: 'break' | 'space';
}

/**
 * Markdown text to a canonical document for `profile` (default `article`, the widest). Anything the profile does not
 * allow degrades the way `normalizeDoc` degrades it (its text stays). Never throws; empty input gives an empty document.
 * Текст Markdown в канонический документ для `profile` (по умолчанию `article`, самый широкий). Что профиль не
 * разрешает, вырождается так же, как в `normalizeDoc` (текст остаётся). Не бросает; пустой вход даёт пустой документ.
 */
export function markdownToDoc(markdown: string, profile: Profile = PROFILES.article, options: MarkdownImportOptions = {}): Doc {
    const text = typeof markdown === 'string' ? markdown : '';
    const lines = text
        .replace(/^﻿/, '')
        .split(/\r\n?|\n/)
        .map(expandTabs);
    const content = parseBlocks(lines, 0, options.softBreaks === 'space' ? 'space' : 'break');
    return normalizeDoc({ v: DOC_VERSION, content }, profile).doc;
}

// ───────────────────────────── blocks ─────────────────────────────

type Soft = 'break' | 'space';

const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*(.*?)[ \t]*$/;
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>[ ]?(.*)$/;
const ITEM = /^( {0,3})([-+*•]|\d{1,9}[.)])([ \t]+|$)(.*)$/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const DELIM_CELL = /^[ \t]*:?-+:?[ \t]*$/;

/** Leading tabs count as four spaces; the rest of the line is left alone. / Табы в начале строки считаются четырьмя пробелами. */
function expandTabs(line: string): string {
    const lead = /^[ \t]*/.exec(line)![0];
    return lead.includes('\t') ? lead.replace(/\t/g, '    ') + line.slice(lead.length) : line;
}

const isBlank = (line: string): boolean => /^[ \t]*$/.test(line);
const indentOf = (line: string): number => /^ */.exec(line)![0].length;

function fenceOf(line: string): { fence: string; info: string; indent: number } | null {
    const m = FENCE.exec(line);
    if (!m) return null;
    // the info string of a backtick fence cannot hold a backtick (else it is inline code)
    if (m[1]![0] === '`' && m[2]!.includes('`')) return null;
    return { fence: m[1]!, info: m[2]!, indent: indentOf(line) };
}

interface Item {
    indent: number;
    marker: string;
    /** Where the content of the item starts, as a column. / Колонка, с которой начинается содержимое пункта. */
    content: number;
    rest: string;
}

function itemOf(line: string): Item | null {
    const m = ITEM.exec(line);
    if (!m) return null;
    const indent = m[1]!.length;
    const marker = m[2]!;
    const gap = m[3]!.length;
    const rest = m[4]!;
    // five or more spaces after a marker: the content is code, and the item's content starts one space after the marker
    if (gap >= 5) return { indent, marker, content: indent + marker.length + 1, rest: ' '.repeat(gap - 1) + rest };
    return { indent, marker, content: indent + marker.length + (rest === '' ? 1 : gap), rest };
}

const isOrdered = (marker: string): boolean => /^\d/.test(marker);
/** Items of one list share the bullet character or the delimiter of the number. / Пункты одного списка: тот же маркер или разделитель. */
const kindOf = (marker: string): string => (isOrdered(marker) ? marker.slice(-1) : marker);

/** Can this line start a block in the middle of a paragraph? / Может ли строка начать блок посреди абзаца? */
function interrupts(line: string): boolean {
    if (fenceOf(line) || ATX.test(line) || HR.test(line) || QUOTE.test(line)) return true;
    const item = itemOf(line);
    // an empty item, or a number other than 1, does not interrupt a paragraph
    return item !== null && item.rest.trim() !== '' && (!isOrdered(item.marker) || Number.parseInt(item.marker, 10) === 1);
}

function parseBlocks(lines: readonly string[], depth: number, soft: Soft): DocNode[] {
    // `depth` counts levels of the document the way the normalizer does (a quote is one, a list with its item two); deeper is text
    if (depth >= MAX_DEPTH - 2) return [rawParagraph(lines)];
    const out: DocNode[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i]!;
        if (isBlank(line)) {
            i += 1;
            continue;
        }
        const fence = fenceOf(line);
        if (fence) {
            const code: string[] = [];
            i += 1;
            while (i < lines.length) {
                const close = FENCE.exec(lines[i]!);
                if (close && close[1]![0] === fence.fence[0] && close[1]!.length >= fence.fence.length && close[2] === '') break;
                code.push(lines[i]!.slice(Math.min(fence.indent, indentOf(lines[i]!))));
                i += 1;
            }
            i += 1; // the closing fence, or the end
            out.push(codeNode(code, fence.info.split(/\s/)[0] ?? ''));
            continue;
        }
        if (indentOf(line) >= 4) {
            const code: string[] = [];
            while (i < lines.length && (isBlank(lines[i]!) || indentOf(lines[i]!) >= 4)) code.push(lines[i++]!.slice(4));
            while (code.length > 0 && isBlank(code[code.length - 1]!)) code.pop();
            out.push(codeNode(code, ''));
            continue;
        }
        const atx = ATX.exec(line);
        if (atx) {
            const level = Math.min(atx[1]!.length, 3);
            const body = (atx[2] ?? '').replace(/(?:^|[ \t]+)#+$/, '').trim();
            out.push(headingNode(level, body, soft));
            i += 1;
            continue;
        }
        if (HR.test(line)) {
            i += 1; // a divider; a profile without it drops it, the blocks around stay apart
            out.push({ type: 'horizontalRule' });
            continue;
        }
        if (QUOTE.test(line)) {
            const inner: string[] = [];
            while (i < lines.length) {
                const at = lines[i]!;
                const q = QUOTE.exec(at);
                if (q) inner.push(q[1]!);
                else if (!isBlank(at) && inner.length > 0 && !isBlank(inner[inner.length - 1]!) && !interrupts(at) && !fenceOf(inner[inner.length - 1]!)) inner.push(at.trim());
                else break;
                i += 1;
            }
            const content = parseBlocks(inner, depth + 1, soft);
            if (content.length > 0) out.push({ type: 'blockquote', content });
            continue;
        }
        const first = itemOf(line);
        if (first) {
            const taken = parseList(lines, i, first, depth, soft);
            out.push(taken.node);
            i = taken.next;
            continue;
        }
        const table = tableAt(lines, i);
        if (table) {
            out.push(table.node);
            i = table.next;
            continue;
        }
        // a paragraph: lines up to a blank one or the start of another block
        const para: string[] = [];
        let level = 0;
        while (i < lines.length) {
            const at = lines[i]!;
            if (isBlank(at)) break;
            if (para.length > 0) {
                const under = SETEXT.exec(at);
                if (under) {
                    level = under[1]![0] === '=' ? 1 : 2;
                    i += 1;
                    break;
                }
                if (interrupts(at) || tableAt(lines, i)) break;
            }
            para.push(at.replace(/^[ \t]+/, ''));
            i += 1;
        }
        if (level > 0) out.push(headingNode(level, para.map((l) => l.trim()).join(' '), soft));
        else out.push(paragraphNode(para.join('\n').replace(/[ \t]+$/, ''), soft));
    }
    return out;
}

const textNode = (text: string): DocNode => ({ type: 'text', text });

function rawParagraph(lines: readonly string[]): DocNode {
    const content: DocNode[] = [];
    lines.forEach((line, index) => {
        if (index > 0) content.push({ type: 'hardBreak' });
        if (line.trim() !== '') content.push(textNode(line.trim()));
    });
    return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function codeNode(lines: readonly string[], lang: string): DocNode {
    const node: DocNode = { type: 'codeBlock' };
    if (lang) node.attrs = { lang };
    const text = lines.join('\n');
    if (text !== '') node.content = [textNode(text)];
    return node;
}

function headingNode(level: number, body: string, soft: Soft): DocNode {
    const node: DocNode = { type: 'heading' };
    if (level > 1) node.attrs = { level };
    const content = parseInline(body, false, soft);
    if (content.length > 0) node.content = content;
    return node;
}

function paragraphNode(text: string, soft: Soft): DocNode {
    const content = parseInline(text, false, soft);
    return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

/** One list from `lines[start]` on: the items that share the kind of the first one. */
function parseList(lines: readonly string[], start: number, first: Item, depth: number, soft: Soft): { node: DocNode; next: number } {
    const ordered = isOrdered(first.marker);
    const kind = kindOf(first.marker);
    const items: DocNode[] = [];
    let i = start;
    let at: Item | null = first;
    while (at) {
        const body: string[] = [at.rest];
        const base = at.indent;
        const width = at.content;
        i += 1;
        while (i < lines.length) {
            const next = lines[i]!;
            if (isBlank(next)) {
                // blank lines belong to the item only when something indented follows
                let k = i;
                while (k < lines.length && isBlank(lines[k]!)) k += 1;
                if (k < lines.length && indentOf(lines[k]!) > base) {
                    while (i < k) body.push(lines[i++]!);
                    continue;
                }
                break;
            }
            if (indentOf(next) > base) {
                body.push(next.slice(Math.min(indentOf(next), width)));
                i += 1;
                continue;
            }
            // a line that is not indented: it continues a paragraph of the item, unless it starts something
            const prev = body[body.length - 1]!;
            if (!isBlank(prev) && !interrupts(next) && !itemOf(next) && !tableAt(lines, i)) {
                body.push(next.replace(/^[ \t]+/, ''));
                i += 1;
                continue;
            }
            break;
        }
        const content = parseBlocks(body, depth + 2, soft);
        items.push({ type: 'listItem', content: content.length > 0 ? content : [{ type: 'paragraph' }] });
        // the next item: after blank lines too, same kind, not deeper than this one
        let k = i;
        while (k < lines.length && isBlank(lines[k]!)) k += 1;
        const sibling: Item | null = k < lines.length ? itemOf(lines[k]!) : null;
        if (sibling && sibling.indent <= base + 0 && kindOf(sibling.marker) === kind && isOrdered(sibling.marker) === ordered && !HR.test(lines[k]!)) {
            i = k;
            at = sibling;
        } else at = null;
    }
    const node: DocNode = { type: ordered ? 'orderedList' : 'bulletList', content: items };
    const number = Number.parseInt(first.marker, 10);
    if (ordered && number > 1) node.attrs = { start: number };
    return { node, next: i };
}

// ───────────────────────────── tables ─────────────────────────────

/** A row split at unescaped pipes; an escaped pipe becomes a plain one. / Строка по неэкранированным `|`. */
function splitRow(line: string): string[] {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    const cells: string[] = [];
    let cur = '';
    let closed = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i]!;
        closed = false;
        if (c === '\\' && s[i + 1] === '|') {
            // an escaped pipe is a pipe, also inside a code span (where a backslash is otherwise literal)
            cur += '|';
            i += 1;
        } else if (c === '|') {
            cells.push(cur);
            cur = '';
            closed = true;
        } else cur += c;
    }
    if (!closed) cells.push(cur);
    return cells;
}

function tableAt(lines: readonly string[], i: number): { node: DocNode; next: number } | null {
    const head = lines[i];
    const delim = lines[i + 1];
    if (head === undefined || delim === undefined || !head.includes('|') || !delim.includes('|')) return null;
    const marks = splitRow(delim);
    if (!marks.every((cell) => DELIM_CELL.test(cell))) return null;
    const names = splitRow(head);
    if (names.length !== marks.length) return null;
    const width = names.length;
    const rows: string[][] = [];
    let next = i + 2;
    while (next < lines.length) {
        const at = lines[next]!;
        if (isBlank(at) || fenceOf(at) || ATX.test(at) || QUOTE.test(at) || HR.test(at)) break;
        const cells = splitRow(at);
        while (cells.length < width) cells.push('');
        rows.push(cells.slice(0, width));
        next += 1;
    }
    const row = (cells: string[], type: string): DocNode => ({
        type: 'tableRow',
        content: cells.map((cell) => {
            const inline = parseInline(cell.trim(), true, 'break');
            return { type, content: [inline.length > 0 ? { type: 'paragraph', content: inline } : { type: 'paragraph' }] };
        }),
    });
    // a header row with nothing in it only stands for "no header"
    const blankHead = names.every((cell) => cell.trim() === '') && rows.length > 0;
    const content = [...(blankHead ? [] : [row(names, 'tableHeader')]), ...rows.map((cells) => row(cells, 'tableCell'))];
    return { node: { type: 'table', content }, next };
}

// ───────────────────────────── inline ─────────────────────────────

const ASCII_PUNCT = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const PUNCT = /[\p{P}\p{S}]/u;

interface Delim {
    ch: string;
    n: number;
    orig: number;
    open: boolean;
    close: boolean;
    at: number;
}

type Tok = { k: 'text'; s: string; m?: DocMark[] } | { k: 'code'; s: string } | { k: 'br' } | { k: 'delim'; d: Delim };

interface Range {
    from: number;
    to: number;
    mark: DocMark;
}

function charBefore(s: string, i: number): string | undefined {
    if (i <= 0) return undefined;
    const code = s.charCodeAt(i - 1);
    return code >= 0xdc00 && code <= 0xdfff && i >= 2 ? s.slice(i - 2, i) : s[i - 1];
}

function charAfter(s: string, i: number): string | undefined {
    return i >= s.length ? undefined : String.fromCodePoint(s.codePointAt(i)!);
}

const spaceLike = (c: string | undefined): boolean => c === undefined || /\s/u.test(c);
const punctLike = (c: string | undefined): boolean => c !== undefined && PUNCT.test(c);

/** The `(destination "title")` after a closing bracket. / Часть `(адрес "заголовок")` после закрывающей скобки. */
function linkTail(s: string, at: number): { href: string; end: number } | null {
    if (s[at] !== '(') return null;
    let i = at + 1;
    const skip = (): void => {
        while (i < s.length && /\s/.test(s[i]!)) i += 1;
    };
    skip();
    let href = '';
    if (s[i] === '<') {
        i += 1;
        while (i < s.length && s[i] !== '>' && s[i] !== '\n' && s[i] !== '<') {
            if (s[i] === '\\' && i + 1 < s.length && ASCII_PUNCT.includes(s[i + 1]!)) {
                href += s[i + 1];
                i += 2;
            } else href += s[i++];
        }
        if (s[i] !== '>') return null;
        i += 1;
    } else {
        let parens = 0;
        while (i < s.length) {
            const c = s[i]!;
            if (c === '\\' && i + 1 < s.length && ASCII_PUNCT.includes(s[i + 1]!)) {
                href += s[i + 1];
                i += 2;
                continue;
            }
            if (/\s/.test(c) || c.charCodeAt(0) < 32) break;
            if (c === '(') parens += 1;
            else if (c === ')') {
                if (parens === 0) break;
                parens -= 1;
            }
            href += c;
            i += 1;
        }
        if (parens !== 0) return null;
    }
    const gap = i;
    skip();
    if (i > gap && (s[i] === '"' || s[i] === "'" || s[i] === '(')) {
        const close = s[i] === '(' ? ')' : s[i]!;
        let j = i + 1;
        while (j < s.length && s[j] !== close) j += s[j] === '\\' ? 2 : 1;
        if (j >= s.length) return null;
        i = j + 1;
        skip();
    }
    return s[i] === ')' ? { href, end: i + 1 } : null;
}

/**
 * Pairs the emphasis delimiters above `bottom` (the CommonMark algorithm: flanking, the rule of three) and records the
 * marked ranges of tokens; what stays unpaired is text. All delimiters above `bottom` are consumed.
 */
function pairDelims(delims: Delim[], bottom: number, ranges: Range[]): void {
    const floors = new Map<string, number>();
    let c = bottom;
    while (c < delims.length) {
        const closer = delims[c]!;
        if (!closer.close || closer.n === 0) {
            c += 1;
            continue;
        }
        const key = `${closer.ch}${closer.open ? 1 : 0}${closer.orig % 3}`;
        const floor = Math.max(floors.get(key) ?? bottom - 1, bottom - 1);
        let o = c - 1;
        let found = false;
        for (; o > floor; o--) {
            const opener = delims[o]!;
            if (opener.ch !== closer.ch || !opener.open || opener.n === 0) continue;
            if (closer.ch === '~') {
                found = opener.n === 2 && closer.n === 2;
            } else {
                const odd = (opener.close || closer.open) && (opener.orig + closer.orig) % 3 === 0 && !(opener.orig % 3 === 0 && closer.orig % 3 === 0);
                found = !odd;
            }
            if (found) break;
        }
        if (!found) {
            floors.set(key, o);
            if (!closer.open) closer.n = 0;
            c += 1;
            continue;
        }
        const opener = delims[o]!;
        const use = closer.ch === '~' ? 2 : opener.n >= 2 && closer.n >= 2 ? 2 : 1;
        const mark: DocMark = closer.ch === '~' ? { type: 'strike' } : { type: use === 2 ? 'bold' : 'italic' };
        ranges.push({ from: opener.at, to: closer.at, mark });
        opener.n -= use;
        closer.n -= use;
        // what stood between the two cannot pair any more
        for (let k = o + 1; k < c; k++) delims[k]!.n = 0;
        if (closer.n === 0) c += 1;
    }
    delims.length = bottom;
}

/**
 * Inline Markdown to text nodes with marks. In a table cell `<br>` is a hard break. A line end inside is a hard break
 * or a space, a backslash or two spaces before it always a hard break.
 */
function parseInline(src: string, cell: boolean, soft: Soft): DocNode[] {
    const toks: Tok[] = [];
    const delims: Delim[] = [];
    const ranges: Range[] = [];
    const brackets: { at: number; image: boolean; active: boolean; bottom: number }[] = [];
    let pending = '';
    const flush = (): void => {
        if (pending !== '') toks.push({ k: 'text', s: pending });
        pending = '';
    };
    let i = 0;
    while (i < src.length) {
        const c = src[i]!;
        if (c === '\\') {
            const n = src[i + 1];
            if (n === '\n') {
                flush();
                toks.push({ k: 'br' });
                i += 2;
            } else if (n !== undefined && ASCII_PUNCT.includes(n)) {
                pending += n;
                i += 2;
            } else {
                pending += c;
                i += 1;
            }
            continue;
        }
        if (c === '\n') {
            const hard = / {2,}$/.test(pending);
            pending = pending.replace(/ +$/, '');
            if (hard || soft === 'break') {
                flush();
                toks.push({ k: 'br' });
            } else pending += ' ';
            i += 1;
            continue;
        }
        if (c === '`') {
            let run = 1;
            while (src[i + run] === '`') run += 1;
            const fence = '`'.repeat(run);
            let j = i + run;
            let end = -1;
            while (j < src.length) {
                const at = src.indexOf('`', j);
                if (at < 0) break;
                let len = 1;
                while (src[at + len] === '`') len += 1;
                if (len === run) {
                    end = at;
                    break;
                }
                j = at + len;
            }
            if (end < 0) {
                pending += fence;
                i += run;
                continue;
            }
            let body = src.slice(i + run, end).replace(/\n/g, ' ');
            if (body.length >= 2 && body.startsWith(' ') && body.endsWith(' ') && body.trim() !== '') body = body.slice(1, -1);
            flush();
            toks.push({ k: 'code', s: body });
            i = end + run;
            continue;
        }
        if (c === '<') {
            const auto = /^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*)>/.exec(src.slice(i, i + 2100));
            if (auto) {
                flush();
                toks.push({ k: 'text', s: auto[1]!, m: [{ type: 'link', attrs: { href: auto[1]! } }] });
                i += auto[0].length;
                continue;
            }
            const br = cell ? /^<br\s*\/?>/i.exec(src.slice(i, i + 8)) : null;
            if (br) {
                flush();
                toks.push({ k: 'br' });
                i += br[0].length;
                continue;
            }
            pending += c;
            i += 1;
            continue;
        }
        if (c === '*' || c === '_' || c === '~') {
            let run = 1;
            while (src[i + run] === c) run += 1;
            // a run of tildes pairs only as exactly two
            if (c === '~' && run !== 2) {
                pending += c.repeat(run);
                i += run;
                continue;
            }
            // Unlike CommonMark, a star or tilde run looks through the stars and tildes touching it: `a*~~b~~*c` has marks that
            // end together inside a word, and the exporter writes it so (underscores keep the strict rule)
            let from = i;
            while (c !== '_' && from > 0 && '*~'.includes(src[from - 1]!)) from -= 1;
            let to = i + run;
            while (c !== '_' && to < src.length && '*~'.includes(src[to]!)) to += 1;
            const before = charBefore(src, from);
            const after = charAfter(src, to);
            const left = !spaceLike(after) && (!punctLike(after) || spaceLike(before) || punctLike(before));
            const right = !spaceLike(before) && (!punctLike(before) || spaceLike(after) || punctLike(after));
            const open = c === '_' ? left && (!right || punctLike(before)) : left;
            const close = c === '_' ? right && (!left || punctLike(after)) : right;
            flush();
            const d: Delim = { ch: c, n: run, orig: run, open, close, at: toks.length };
            toks.push({ k: 'delim', d });
            delims.push(d);
            i += run;
            continue;
        }
        if (c === '[' || (c === '!' && src[i + 1] === '[')) {
            const image = c === '!';
            flush();
            toks.push({ k: 'text', s: image ? '![' : '[' });
            brackets.push({ at: toks.length - 1, image, active: true, bottom: delims.length });
            i += image ? 2 : 1;
            continue;
        }
        if (c === ']') {
            const opener = brackets.pop();
            const tail = opener && opener.active ? linkTail(src, i + 1) : null;
            if (!opener || !tail) {
                pending += c;
                i += 1;
                continue;
            }
            flush();
            const close = toks.length;
            toks.push({ k: 'text', s: '' });
            pairDelims(delims, opener.bottom, ranges);
            // `[Kaiden](ref:6c3ng7cz)` is a ref; the normalizer drops a bad id (the text stays) and a profile without refs
            const mark: DocMark =
                !opener.image && tail.href.startsWith('ref:') ? { type: 'ref', attrs: { id: tail.href.slice(4) } } : { type: 'link', attrs: { href: tail.href } };
            ranges.push({ from: opener.at, to: close, mark });
            (toks[opener.at] as { s: string }).s = '';
            // an image has no node: its description stays as a link; with no description the address is the text
            if (opener.image && close === opener.at + 1) toks.push({ k: 'text', s: tail.href, m: [mark] });
            if (!opener.image) for (const b of brackets) if (!b.image) b.active = false;
            i = tail.end;
            continue;
        }
        pending += c;
        i += 1;
    }
    flush();
    pairDelims(delims, 0, ranges);

    const startAt = new Map<number, Range[]>();
    const endAt = new Map<number, Range[]>();
    for (const r of ranges) {
        if (r.from + 1 >= r.to) continue;
        (startAt.get(r.from + 1) ?? startAt.set(r.from + 1, []).get(r.from + 1)!).push(r);
        (endAt.get(r.to) ?? endAt.set(r.to, []).get(r.to)!).push(r);
    }
    const active = new Set<Range>();
    const out: DocNode[] = [];
    toks.forEach((tok, index) => {
        for (const r of startAt.get(index) ?? []) active.add(r);
        for (const r of endAt.get(index) ?? []) active.delete(r);
        if (tok.k === 'br') {
            out.push({ type: 'hardBreak' });
            return;
        }
        const text = tok.k === 'delim' ? tok.d.ch.repeat(tok.d.n) : tok.s;
        if (text === '') return;
        const marks: DocMark[] = [...(tok.k === 'text' ? (tok.m ?? []) : []), ...[...active].map((r) => r.mark)];
        if (tok.k === 'code') marks.push({ type: 'code' });
        out.push(marks.length > 0 ? { type: 'text', text, marks } : { type: 'text', text });
    });
    return out;
}
