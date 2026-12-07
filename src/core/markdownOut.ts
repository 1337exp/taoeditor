/**
 * A document to Markdown (CommonMark plus GFM tables and strikethrough). Text is escaped so that it reads back as the same
 * text through `markdownToDoc`. What Markdown has no syntax for is dropped and the text stays: colours, size, underline,
 * superscript, subscript, spoiler, alignment, indents; a mention becomes its `@name`, a ref `[text](ref:id)`. This is an explicit door: the editor
 * itself never writes or reads Markdown.
 *
 * Документ в Markdown (CommonMark плюс таблицы и зачёркивание GFM). Текст экранируется так, чтобы `markdownToDoc` читал
 * его обратно тем же текстом. Для чего в Markdown нет синтаксиса, то отбрасывается, а текст остаётся: цвета, размер,
 * подчёркивание, верхний и нижний индекс, спойлер, выравнивание, отступы; упоминание становится `@имя`, метка ref `[текст](ref:id)`.
 */
import type { DocMark, DocNode } from './model';
import { normalizeDoc } from './normalize';
import { PROFILES, type Profile } from './schema';

export interface MarkdownExportOptions {
    /** The profile the document is normalized with first (default `article`, the widest). / Профиль для нормализации (по умолчанию `article`). */
    profile?: Profile;
}

/**
 * A document as Markdown, with no trailing newline. `input` is anything: it is normalized for the profile first, so the
 * function never throws. Empty paragraphs are not written (Markdown has no empty block).
 * Документ в виде Markdown, без завершающего перевода строки. `input` — что угодно: сначала нормализуется
 * под профиль, поэтому функция не бросает. Пустые абзацы не пишутся (в Markdown нет пустого блока).
 */
export function docToMarkdown(input: unknown, options: MarkdownExportOptions = {}): string {
    const { doc } = normalizeDoc(input, options.profile ?? PROFILES.article);
    return blocks(doc.content, false);
}

// ───────────────────────────── blocks ─────────────────────────────

const isList = (node: DocNode): boolean => node.type === 'bulletList' || node.type === 'orderedList';
const isEmptyParagraph = (node: DocNode): boolean => node.type === 'paragraph' && (node.content ?? []).length === 0;

const interruptsParagraph = (node: DocNode): boolean => node.type === 'bulletList' || (node.type === 'orderedList' && (Number(node.attrs?.start) || 1) === 1);

/** Blocks one after another. Two lists of one kind in a row would read back as one, so the second takes the other marker. */
function blocks(nodes: readonly DocNode[], inItem: boolean): string {
    const real = nodes.filter((node) => !isEmptyParagraph(node));
    let out = '';
    let previous: DocNode | undefined;
    let flipped = false;
    for (const node of real) {
        flipped = previous !== undefined && previous.type === node.type && isList(node) ? !flipped : false;
        const text = block(node, flipped);
        if (text === '') continue;
        // a nested list sits right under the line of its item; every other block is a paragraph apart
        // (a list that does not start with 1 cannot interrupt a paragraph, so it needs the blank line too)
        if (previous) out += inItem && interruptsParagraph(node) && previous.type === 'paragraph' ? '\n' : '\n\n';
        out += text;
        previous = node;
    }
    return out;
}

function block(node: DocNode, flip: boolean): string {
    const kids = node.content ?? [];
    switch (node.type) {
        case 'paragraph':
            return inline(kids, 'block')
                .split('\n')
                .map(escapeLineStart)
                .join('\n');
        case 'heading': {
            const level = Number(node.attrs?.level) || 1;
            // a closing run of `#` would be read as the closing sequence of the heading
            const text = inline(kids, 'heading').replace(/(^|[ \t])(#+)$/, '$1\\$2');
            return text === '' ? '#'.repeat(level) : `${'#'.repeat(level)} ${text}`;
        }
        case 'codeBlock': {
            const code = kids.map((k) => k.text ?? '').join('');
            const longest = Math.max(0, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
            const fence = '`'.repeat(Math.max(3, longest + 1));
            const lang = typeof node.attrs?.lang === 'string' ? node.attrs.lang : '';
            return code === '' ? `${fence}${lang}\n${fence}` : `${fence}${lang}\n${code}\n${fence}`;
        }
        case 'blockquote':
            return blocks(kids, false)
                .split('\n')
                .map((line) => (line === '' ? '>' : `> ${line}`))
                .join('\n');
        case 'bulletList':
        case 'orderedList':
            return list(node, flip);
        case 'table':
            return table(node);
        case 'horizontalRule':
            // the sign of a scene break in a book; `---` under a line of text would make it a heading
            return '* * *';
        default:
            return '';
    }
}

function list(node: DocNode, flip: boolean): string {
    const ordered = node.type === 'orderedList';
    const start = Number(node.attrs?.start) || 1;
    return (node.content ?? [])
        .map((item, index) => {
            const marker = ordered ? `${start + index}${flip ? ')' : '.'}` : flip ? '*' : '-';
            const pad = ' '.repeat(marker.length + 1);
            return blocks(item.content ?? [], true)
                .split('\n')
                .map((line, at) => (at === 0 ? (line === '' ? marker : `${marker} ${line}`) : line === '' ? '' : pad + line))
                .join('\n');
        })
        .join('\n');
}

// ───────────────────────────── tables ─────────────────────────────

/** A cell holds no blocks in a GFM table: paragraphs and list items are joined with `<br>`. / В ячейке GFM нет блоков: всё через `<br>`. */
function cellText(cell: DocNode): string {
    const parts: string[] = [];
    const add = (node: DocNode, prefix: string): void => {
        if (node.type === 'bulletList' || node.type === 'orderedList') {
            const start = Number(node.attrs?.start) || 1;
            (node.content ?? []).forEach((item, index) => {
                for (const child of item.content ?? []) add(child, node.type === 'orderedList' ? `${start + index}. ` : '- ');
            });
            return;
        }
        const text = inline(node.content ?? [], 'cell');
        if (text !== '') parts.push(prefix + text);
    };
    for (const child of cell.content ?? []) add(child, '');
    return parts.join('<br>');
}

function table(node: DocNode): string {
    const rows = node.content ?? [];
    if (rows.length === 0) return '';
    const width = Math.max(...rows.map((row) => row.content?.length ?? 0));
    const texts = rows.map((row) => {
        const cells = (row.content ?? []).map(cellText);
        while (cells.length < width) cells.push('');
        return cells;
    });
    // the first row is the header when every cell of it is one; otherwise GFM still needs a header row, an empty one
    const headed = (rows[0]!.content ?? []).length > 0 && (rows[0]!.content ?? []).every((cell) => cell.type === 'tableHeader');
    const line = (cells: string[]): string => `| ${cells.join(' | ')} |`;
    return [
        line(headed ? texts[0]! : Array.from({ length: width }, () => '')),
        line(Array.from({ length: width }, () => '---')),
        ...texts.slice(headed ? 1 : 0).map(line),
    ].join('\n');
}

// ───────────────────────────── inline ─────────────────────────────

/** Characters that can start something in the middle of a line; `&` only where it could read as an entity. */
const escape = (text: string): string => text.replace(/[\\`*_[\]<~|]|&(?=#?\w+;)/g, (c) => `\\${c}`);

/** What would make a line a block: a heading, a quote, a list item, a rule or an underline of a heading. */
function escapeLineStart(line: string): string {
    if (/^#{1,6}(?=\s|$)/.test(line) || line.startsWith('>')) return `\\${line}`;
    if (/^[-+=](?=\s|$|[-=]+\s*$)/.test(line)) return `\\${line}`;
    return line.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
}

type Em = 'bold' | 'italic' | 'strike';
const EM_ORDER: readonly Em[] = ['bold', 'italic', 'strike'];
const EM_MARKER: Record<Em, string> = { bold: '**', italic: '*', strike: '~~' };

interface Part {
    text: string;
    link: string | undefined;
    em: Em[];
    code: boolean;
    /** Text with nothing but a break: a hard break. */
    br?: boolean;
}

const has = (marks: readonly DocMark[] | undefined, type: string): DocMark | undefined => marks?.find((m) => m.type === type);

/** The text parts of inline nodes: one part per node, a hard break is a part of its own. */
function partsOf(nodes: readonly DocNode[]): Part[] {
    const parts: Part[] = [];
    for (const node of nodes) {
        if (node.type === 'hardBreak') {
            parts.push({ text: '', link: undefined, em: [], code: false, br: true });
            continue;
        }
        const text = node.type === 'mention' ? `@${String(node.attrs?.label ?? '')}` : (node.text ?? '');
        if (text === '') continue;
        const marks = node.marks;
        const link = has(marks, 'link');
        // a ref is written as a link with the address `ref:<id>`: the import reads it back (never both on one text)
        const ref = has(marks, 'ref');
        const code = has(marks, 'code') !== undefined;
        parts.push({
            text,
            link: link ? String(link.attrs?.href ?? '') : ref ? `ref:${String(ref.attrs?.id ?? '')}` : undefined,
            em: code ? [] : EM_ORDER.filter((em) => has(marks, em)),
            code,
        });
    }
    return parts;
}

/**
 * Emphasis cannot start or end next to white space: the white space at the edge of a marked run moves out of the marks.
 * A part keeps the marks it shares with the neighbour on the side where the run goes on.
 */
function moveSpaces(parts: Part[]): Part[] {
    const out: Part[] = [];
    parts.forEach((part, index) => {
        if (part.br || part.code || part.em.length === 0) {
            out.push(part);
            return;
        }
        const lead = /^\s*/u.exec(part.text)![0];
        const core = part.text.slice(lead.length).trimEnd();
        const trail = part.text.slice(lead.length + core.length);
        const shared = (other: Part | undefined): Em[] => (other && !other.br && !other.code ? part.em.filter((em) => other.em.includes(em)) : []);
        if (core === '') {
            out.push({ ...part, em: shared(parts[index - 1]).filter((em) => shared(parts[index + 1]).includes(em)) });
            return;
        }
        if (lead !== '') out.push({ ...part, text: lead, em: shared(parts[index - 1]) });
        out.push({ ...part, text: core });
        if (trail !== '') out.push({ ...part, text: trail, em: shared(parts[index + 1]) });
    });
    return out;
}

function codeSpan(text: string, cell: boolean): string {
    const body = cell ? text.replace(/\|/g, '\\|') : text;
    const longest = Math.max(0, ...[...body.matchAll(/`+/g)].map((m) => m[0].length));
    // the fence is one longer than any run inside; a padding space keeps an edge backtick or edge spaces from being eaten
    const fence = '`'.repeat(longest === 0 ? 1 : longest + 1);
    const pad = body.startsWith('`') || body.endsWith('`') || (body.startsWith(' ') && body.endsWith(' ') && body.trim() !== '') ? ' ' : '';
    return `${fence}${pad}${body}${pad}${fence}`;
}

const destination = (href: string): string =>
    href === '' || /[\s<>]/.test(href) ? `<${href.replace(/[\\<>]/g, (c) => `\\${c}`)}>` : href.replace(/[\\()]/g, (c) => `\\${c}`);

const LETTER = /[\p{L}\p{N}]/u;

/**
 * Can an underscore close the mark that runs from part `from` on? An underscore cannot close inside a word, so the next
 * character after the run must not be a letter or a digit (a part with marks of its own starts with a delimiter).
 */
function underscoreCloses(parts: readonly Part[], from: number, em: Em): boolean {
    let j = from;
    while (j < parts.length && !parts[j]!.br && parts[j]!.em.includes(em)) j += 1;
    const next = parts[j];
    if (!next || next.br || next.link !== undefined || next.code || next.em.length > 0) return true;
    return !LETTER.test(next.text[0] ?? '');
}

function inline(nodes: readonly DocNode[], mode: 'block' | 'heading' | 'cell'): string {
    const cell = mode === 'cell';
    let out = '';
    const open: { link?: string; em?: Em; marker?: string }[] = [];
    // set when a run of stars was just closed: stars that follow right away would join it into one run
    let starsEnded = false;
    const closeTo = (keep: number): void => {
        while (open.length > keep) {
            const top = open.pop()!;
            out += top.em ? top.marker! : `](${destination(top.link!)})`;
        }
        starsEnded = out.endsWith('*');
    };
    const parts = moveSpaces(partsOf(nodes));
    parts.forEach((part, index) => {
        if (part.br) {
            // marks end before a line break: a closing delimiter at the start of a line would not close anything
            closeTo(0);
            out += cell ? '<br>' : '\\\n';
            return;
        }
        const want: { link?: string; em?: Em }[] = [...(part.link === undefined ? [] : [{ link: part.link }]), ...part.em.map((em) => ({ em }))];
        let common = 0;
        while (common < open.length && common < want.length && open[common]!.link === want[common]!.link && open[common]!.em === want[common]!.em) common += 1;
        closeTo(common);
        let first = true;
        for (const item of want.slice(common)) {
            if (item.em) {
                let marker = EM_MARKER[item.em];
                // a star run that ended right here would merge with this one: the first opener takes underscores instead
                if (first && starsEnded && item.em !== 'strike' && underscoreCloses(parts, index, item.em)) marker = marker === '**' ? '__' : '_';
                out += marker;
                open.push({ ...item, marker });
            } else {
                // `!` right before `[` would make an image
                if (out.endsWith('!')) out = `${out.slice(0, -1)}\\!`;
                out += '[';
                open.push(item);
            }
            first = false;
        }
        starsEnded = false;
        out += part.code ? codeSpan(part.text, cell) : escape(part.text);
    });
    closeTo(0);
    out = out.replace(/[ \t]+$/, '');
    return mode === 'heading' ? out.replace(/\n/g, ' ') : out;
}
