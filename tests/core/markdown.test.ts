import { describe, expect, it } from 'vitest';
import { PROFILES, defineProfile, docToMarkdown, markdownToDoc, normalizeDoc, withoutFeatures } from '../../src/core';
import type { Doc, Profile } from '../../src/core';

const text = (value: string, ...marks: unknown[]) => ({ type: 'text', text: value, ...(marks.length > 0 ? { marks } : {}) });
const para = (...content: unknown[]) => (content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' });
const doc = (...content: unknown[]): Doc => ({ v: 1, content }) as Doc;
const item = (...content: unknown[]) => ({ type: 'listItem', content });
const bullets = (...items: unknown[]) => ({ type: 'bulletList', content: items });
const numbers = (start: number, ...items: unknown[]) => ({ type: 'orderedList', ...(start !== 1 ? { attrs: { start } } : {}), content: items });
const bold = { type: 'bold' };
const italic = { type: 'italic' };
const strike = { type: 'strike' };
const code = { type: 'code' };
const link = (href: string) => ({ type: 'link', attrs: { href } });
const canon = (value: unknown, profile: Profile = PROFILES.article): Doc => normalizeDoc(value, profile).doc;

/** What a document says in Markdown, and that Markdown read back gives the same canonical document. */
function same(value: Doc, markdown: string, profile: Profile = PROFILES.article): void {
    const d = canon(value, profile);
    expect(docToMarkdown(d, { profile })).toBe(markdown);
    expect(markdownToDoc(markdown, profile)).toEqual(d);
}

describe('mapping: blocks', () => {
    it('paragraphs are separated by a blank line, empty ones are not written', () => {
        same(doc(para(text('a')), para(text('b'))), 'a\n\nb');
        expect(docToMarkdown(doc(para(text('a')), para(), para(text('b'))))).toBe('a\n\nb');
        expect(docToMarkdown(doc(para()))).toBe('');
    });

    it('headings 1 to 3 (level 1 is the default and is not stored)', () => {
        same(doc({ type: 'heading', content: [text('One')] }, { type: 'heading', attrs: { level: 2 }, content: [text('Two')] }, { type: 'heading', attrs: { level: 3 }, content: [text('Three')] }), '# One\n\n## Two\n\n### Three');
    });

    it('a heading deeper than 3 becomes 3, the closing hashes and a setext underline are read', () => {
        expect(markdownToDoc('#### Four')).toEqual(canon(doc({ type: 'heading', attrs: { level: 3 }, content: [text('Four')] })));
        expect(markdownToDoc('## Two ##')).toEqual(canon(doc({ type: 'heading', attrs: { level: 2 }, content: [text('Two')] })));
        expect(markdownToDoc('Title\n=====\n\nSub\n---')).toEqual(
            canon(doc({ type: 'heading', content: [text('Title')] }, { type: 'heading', attrs: { level: 2 }, content: [text('Sub')] })),
        );
    });

    it('hard breaks are a backslash at the end of the line', () => {
        same(doc(para(text('a'), { type: 'hardBreak' }, text('b'))), 'a\\\nb');
    });

    it('a quote, nested too', () => {
        same(doc({ type: 'blockquote', content: [para(text('q')), { type: 'blockquote', content: [para(text('inner'))] }] }), '> q\n>\n> > inner');
    });

    it('a code block with a language, and with backticks inside', () => {
        same(doc({ type: 'codeBlock', attrs: { lang: 'ts' }, content: [text('let a = 1;\n\nlet b = 2;')] }), '```ts\nlet a = 1;\n\nlet b = 2;\n```');
        same(doc({ type: 'codeBlock', content: [text('a\n```\nb')] }), '````\na\n```\nb\n````');
        same(doc({ type: 'codeBlock' }), '```\n```');
    });

    // an article keeps it as a divider (0.9.0): tests/core/rule.test.ts
    it('a horizontal rule in a profile without the divider is dropped and only separates', () => {
        expect(markdownToDoc('a\n\n---\n\nb', PROFILES.comment)).toEqual(canon(doc(para(text('a')), para(text('b'))), PROFILES.comment));
        expect(markdownToDoc('***\n___\n- - -', PROFILES.comment)).toEqual(canon(doc(para()), PROFILES.comment));
    });

    it('indented code and tilde fences are code too', () => {
        expect(markdownToDoc('    a\n    b')).toEqual(canon(doc({ type: 'codeBlock', content: [text('a\nb')] })));
        expect(markdownToDoc('~~~js\nx\n~~~')).toEqual(canon(doc({ type: 'codeBlock', attrs: { lang: 'js' }, content: [text('x')] })));
    });
});

describe('mapping: lists', () => {
    it('bullet and ordered lists, the start number is kept', () => {
        same(doc(bullets(item(para(text('a'))), item(para(text('b'))))), '- a\n- b');
        same(doc(numbers(1, item(para(text('a'))), item(para(text('b'))))), '1. a\n2. b');
        same(doc(numbers(7, item(para(text('a'))), item(para(text('b'))))), '7. a\n8. b');
    });

    it('nesting, three levels and mixed kinds', () => {
        same(
            doc(bullets(item(para(text('a')), numbers(1, item(para(text('b')), bullets(item(para(text('c')))))), ), item(para(text('d'))))),
            '- a\n  1. b\n     - c\n- d',
        );
    });

    it('an item with several blocks', () => {
        same(doc(bullets(item(para(text('a')), para(text('b')), { type: 'codeBlock', content: [text('x')] }))), '- a\n\n  b\n\n  ```\n  x\n  ```');
        same(doc(bullets(item({ type: 'blockquote', content: [para(text('q'))] }))), '- > q');
    });

    it('an empty item', () => {
        same(doc(bullets(item(para()), item(para(text('b'))))), '-\n- b');
    });

    it('two lists of one kind in a row do not merge: the second takes another marker', () => {
        same(doc(bullets(item(para(text('a')))), bullets(item(para(text('b')))), bullets(item(para(text('c'))))), '- a\n\n* b\n\n- c');
        same(doc(numbers(1, item(para(text('a')))), numbers(1, item(para(text('b'))))), '1. a\n\n1) b');
    });

    it('a list that does not start with 1 needs a blank line after a paragraph in an item', () => {
        same(doc(bullets(item(para(text('a')), numbers(4, item(para(text('x'))))))), '- a\n\n  4. x');
    });

    it('is read leniently: other bullets, two-space nesting under a number, a lazy line', () => {
        expect(markdownToDoc('* a\n+ b')).toEqual(canon(doc(bullets(item(para(text('a')))), bullets(item(para(text('b')))))));
        expect(markdownToDoc('1. a\n  - b\n2. c')).toEqual(canon(doc(numbers(1, item(para(text('a')), bullets(item(para(text('b'))))), item(para(text('c')))))));
        expect(markdownToDoc('- a\nlazy\n- b')).toEqual(canon(doc(bullets(item(para(text('a'), { type: 'hardBreak' }, text('lazy'))), item(para(text('b')))))));
    });

    it('task list markers stay text (the model has no task items)', () => {
        const back = markdownToDoc('- [ ] todo\n- [x] done');
        expect(back).toEqual(canon(doc(bullets(item(para(text('[ ] todo'))), item(para(text('[x] done')))))));
        same(doc(bullets(item(para(text('[ ] todo'))))), '- \\[ \\] todo');
    });
});

describe('mapping: marks', () => {
    it('bold, italic, strikethrough, code', () => {
        same(doc(para(text('a '), text('b', bold), text(' '), text('c', italic), text(' '), text('d', strike), text(' '), text('e', code))), 'a **b** *c* ~~d~~ `e`');
    });

    it('nesting of marks, and marks that overlap', () => {
        same(doc(para(text('x', bold, italic))), '***x***');
        same(doc(para(text('a', bold), text('b', bold, italic), text('c', bold))), '**a*b*c**');
        same(doc(para(text('a', italic), text('b', italic, strike))), '*a~~b~~*');
    });

    it('links, with marks inside and an address that needs escaping', () => {
        same(doc(para(text('see '), text('here', link('https://a.com/')), text('.'))), 'see [here](https://a.com/).');
        same(doc(para(text('here', link('https://a.com/'), bold))), '[**here**](https://a.com/)');
        same(doc(para(text('here', link('https://a.com/x(y)')))), '[here](https://a.com/x\\(y\\))');
        same(doc(para(text('fn()', link('https://a.com/'), code))), '[`fn()`](https://a.com/)');
    });

    it('a link with a title, an autolink and an image', () => {
        expect(markdownToDoc('[a](https://a.com/ "title")')).toEqual(canon(doc(para(text('a', link('https://a.com/'))))));
        expect(markdownToDoc('<https://a.com/x>')).toEqual(canon(doc(para(text('https://a.com/x', link('https://a.com/x'))))));
        // the model has no image: the description stays as a link, with no description the address is the text
        expect(markdownToDoc('![logo](https://a.com/i.png)')).toEqual(canon(doc(para(text('logo', link('https://a.com/i.png'))))));
        expect(markdownToDoc('![](https://a.com/i.png)')).toEqual(canon(doc(para(text('https://a.com/i.png', link('https://a.com/i.png'))))));
    });

    it('an unsafe address loses the link and keeps the text', () => {
        expect(markdownToDoc('[x](javascript:alert(1))')).toEqual(canon(doc(para(text('x')))));
        expect(markdownToDoc('[x](https://u:p@a.com/)')).toEqual(canon(doc(para(text('x')))));
    });

    it('underscore emphasis, and an underscore inside a word is not emphasis', () => {
        expect(markdownToDoc('_a_ __b__ snake_case_here')).toEqual(canon(doc(para(text('a', italic), text(' '), text('b', bold), text(' snake_case_here')))));
    });

    it('code wins over other marks inside it, and is literal', () => {
        expect(markdownToDoc('`**a**` and ``b ` c``')).toEqual(canon(doc(para(text('**a**', code), text(' and '), text('b ` c', code)))));
        expect(markdownToDoc('**`a`**')).toEqual(canon(doc(para(text('a', code)))));
    });

    it('an unpaired delimiter is text', () => {
        expect(markdownToDoc('2 * 3 * 4 and a_b and **x')).toEqual(canon(doc(para(text('2 * 3 * 4 and a_b and **x')))));
    });

    it('white space at the edge of a marked run moves out of the marks', () => {
        const out = docToMarkdown(doc(para(text('a '), text(' b ', bold), text('c'))));
        expect(out).toBe('a  **b** c');
        expect(markdownToDoc(out)).toEqual(canon(doc(para(text('a  '), text('b', bold), text(' c')))));
        // a whole run of white space carries no marks
        expect(docToMarkdown(doc(para(text('a'), text('  ', bold), text('b'))))).toBe('a  b');
    });

    it('softBreaks: a line end is a hard break by default, a space on request; two spaces are always a break', () => {
        expect(markdownToDoc('a\nb')).toEqual(canon(doc(para(text('a'), { type: 'hardBreak' }, text('b')))));
        expect(markdownToDoc('a\nb', PROFILES.article, { softBreaks: 'space' })).toEqual(canon(doc(para(text('a b')))));
        expect(markdownToDoc('a  \nb', PROFILES.article, { softBreaks: 'space' })).toEqual(canon(doc(para(text('a'), { type: 'hardBreak' }, text('b')))));
    });
});

describe('mapping: tables', () => {
    const cell = (value: string, type = 'tableCell', ...marks: unknown[]) => ({ type, content: [para(text(value, ...marks))] });
    const row = (...cells: unknown[]) => ({ type: 'tableRow', content: cells });

    it('a table with a header row', () => {
        same(
            doc({ type: 'table', content: [row(cell('a', 'tableHeader'), cell('b', 'tableHeader')), row(cell('1'), cell('2'))] }),
            '| a | b |\n| --- | --- |\n| 1 | 2 |',
        );
    });

    it('marks in cells, a pipe in text and in code', () => {
        same(
            doc({ type: 'table', content: [row(cell('a|b', 'tableHeader'), cell('c', 'tableHeader', bold)), row(cell('x|y', 'tableCell', code), cell('z'))] }),
            '| a\\|b | **c** |\n| --- | --- |\n| `x\\|y` | z |',
        );
    });

    it('a table without a header row gets an empty header row, and reads back without one', () => {
        same(doc({ type: 'table', content: [row(cell('1'), cell('2')), row(cell('3'), cell('4'))] }), '|  |  |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |');
    });

    it('a break inside a cell is <br>, a list in a cell is flattened to lines', () => {
        const withBreak = { type: 'tableCell', content: [para(text('a'), { type: 'hardBreak' }, text('b'))] };
        same(doc({ type: 'table', content: [row(cell('h', 'tableHeader')), row(withBreak)] }), '| h |\n| --- |\n| a<br>b |');
        const withList = { type: 'tableCell', content: [bullets(item(para(text('x'))), item(para(text('y'))))] };
        expect(docToMarkdown(doc({ type: 'table', content: [row(cell('h', 'tableHeader')), row(withList)] }))).toBe('| h |\n| --- |\n| - x<br>- y |');
    });

    it('is read with alignment colons, missing and extra cells, no outer pipes', () => {
        const out = markdownToDoc('a | b\n:--|--:\n1\n2 | 3 | 4');
        expect(out).toEqual(
            canon(doc({ type: 'table', content: [row(cell('a', 'tableHeader'), cell('b', 'tableHeader')), row(cell('1'), cell('')), row(cell('2'), cell('3'))] })),
        );
    });

    it('a pipe line without a delimiter row is a paragraph', () => {
        expect(markdownToDoc('a | b')).toEqual(canon(doc(para(text('a | b')))));
    });
});

describe('dropped on export: what Markdown has no syntax for', () => {
    it('colour, background, size, underline, spoiler, superscript and subscript lose the formatting and keep the text', () => {
        const marks = ['color', 'background', 'size', 'underline', 'spoiler', 'superscript', 'subscript'];
        const input = doc(
            para(
                text('c', { type: 'color', attrs: { value: '#ff0000' } }),
                text('b', { type: 'background', attrs: { value: '#00ff00' } }),
                text('s', { type: 'size', attrs: { value: 'large' } }),
                text('u', { type: 'underline' }),
                text('x', { type: 'spoiler' }),
                text('p', { type: 'superscript' }),
            ),
            para(text('q', { type: 'subscript' })),
        );
        expect(marks.length).toBe(7);
        expect(docToMarkdown(input)).toBe('cbsuxp\n\nq');
    });

    it('alignment and indents are dropped', () => {
        const input = doc({ type: 'paragraph', attrs: { align: 'center', indent: 2 }, content: [text('a')] });
        expect(canon(input).content[0]!.attrs).toEqual({ align: 'center', indent: 2 });
        expect(docToMarkdown(input)).toBe('a');
    });

    it('a mention becomes its @name, a plain text on the way back', () => {
        const input = doc(para(text('hi '), { type: 'mention', attrs: { id: 'u1', label: 'Ann' } }));
        expect(docToMarkdown(input)).toBe('hi @Ann');
        expect(markdownToDoc('hi @Ann')).toEqual(canon(doc(para(text('hi @Ann')))));
    });
});

describe('escaping: the same text comes back', () => {
    const TRICKY = [
        '*star* and **double**',
        'snake_case and _under_ and __dunder__',
        '# not a heading',
        '## two',
        '#hashtag',
        '> not a quote',
        '- not a list',
        '+ not a list',
        '* not a list',
        '1. not a list',
        '12) not a list',
        '---',
        '===',
        '***',
        '___',
        '- - -',
        '`code` and ``double`` and ```fence',
        '~~strike~~ and ~single~ and ~~~tilde',
        '[link](https://a.com/) and [ref] and [x]: y',
        '![image](https://a.com/i.png)',
        'a | b | c',
        '| --- | --- |',
        'back\\slash and trailing\\',
        '<b>html</b> and <https://a.com/> and <br>',
        '&amp; &lt; &#35; &copy; & plain',
        '\\*not star\\*',
        '\\# and \\> and \\|',
        'a  b   c',
        '"quotes" and \'single\'',
        '1.5 and 2. and 3.x',
        '@name and $money and %percent and ^caret',
        'ё привет, 世界, 😀',
    ];

    it.each(TRICKY)('paragraph: %s', (value) => {
        const d = canon(doc(para(text(value))));
        expect(markdownToDoc(docToMarkdown(d))).toEqual(d);
    });

    it.each(TRICKY)('after a hard break, in a quote, a list and a heading: %s', (value) => {
        for (const d of [
            canon(doc(para(text('first'), { type: 'hardBreak' }, text(value)))),
            canon(doc({ type: 'blockquote', content: [para(text(value))] })),
            canon(doc(bullets(item(para(text(value)))))),
            canon(doc(numbers(1, item(para(text(value)))))),
            canon(doc({ type: 'heading', content: [text(value)] })),
        ]) {
            expect(markdownToDoc(docToMarkdown(d)), docToMarkdown(d)).toEqual(d);
        }
    });

    it.each(TRICKY)('in a table cell, bold and a link: %s', (value) => {
        const cell = (type: string, ...marks: unknown[]) => ({ type, content: [para(text(value, ...marks))] });
        const d = canon(
            doc({
                type: 'table',
                content: [
                    { type: 'tableRow', content: [cell('tableHeader'), cell('tableHeader', bold)] },
                    { type: 'tableRow', content: [cell('tableCell', link('https://a.com/')), cell('tableCell', code)] },
                ],
            }),
        );
        expect(markdownToDoc(docToMarkdown(d)), docToMarkdown(d)).toEqual(d);
    });

    it.each(TRICKY)('inside marks: %s', (value) => {
        const d = canon(doc(para(text(`a${value}b`, bold), text(' '), text(`a${value}b`, italic), text(' '), text(`a${value}b`, link('https://a.com/x')))));
        expect(markdownToDoc(docToMarkdown(d)), docToMarkdown(d)).toEqual(d);
    });

    it('a bang before a link does not turn it into an image', () => {
        same(doc(para(text('wow!'), text('x', link('https://a.com/')))), 'wow\\![x](https://a.com/)');
    });

    it('code with backticks and edge spaces', () => {
        for (const value of ['a`b', '`a', 'a`', ' a ', '``', 'a  b']) {
            const d = canon(doc(para(text('x '), text(value, code), text(' y'))));
            expect(markdownToDoc(docToMarkdown(d)), value).toEqual(d);
        }
    });

    it('the text of a code block is never escaped', () => {
        const value = '# not *escaped* [here](x) | _ \\';
        same(doc({ type: 'codeBlock', content: [text(value)] }), `\`\`\`\n${value}\n\`\`\``);
    });
});

describe('round trip', () => {
    const cell = (value: string, type = 'tableCell') => ({ type, content: [para(text(value))] });
    const ARTICLE = doc(
        { type: 'heading', content: [text('Title with '), text('mark', bold)] },
        para(text('Intro with '), text('bold', bold), text(', '), text('italic', italic), text(', '), text('both', bold, italic), text(' and a '), text('link', link('https://example.com/a?b=1&c=2')), text('.')),
        { type: 'heading', attrs: { level: 2 }, content: [text('List')] },
        bullets(item(para(text('one')), bullets(item(para(text('one one'))), item(para(text('one two'))))), item(para(text('two')), numbers(3, item(para(text('three'))), item(para(text('four')))))),
        { type: 'blockquote', content: [para(text('quoted'), { type: 'hardBreak' }, text('second line')), bullets(item(para(text('in quote'))))] },
        { type: 'codeBlock', attrs: { lang: 'ts' }, content: [text('const a = `b`;\n// ```\n')] },
        { type: 'table', content: [{ type: 'tableRow', content: [cell('A', 'tableHeader'), cell('B', 'tableHeader')] }, { type: 'tableRow', content: [cell('1'), cell('2')] }] },
        para(text('end')),
    );

    it('a whole article', () => {
        const d = canon(ARTICLE);
        expect(markdownToDoc(docToMarkdown(d))).toEqual(d);
    });

    it('the written Markdown is stable: write, read, write gives the same text', () => {
        const once = docToMarkdown(ARTICLE);
        expect(docToMarkdown(markdownToDoc(once))).toBe(once);
    });

    it('every ready profile: what the profile has comes back', () => {
        for (const name of ['chat', 'comment', 'article'] as const) {
            const d = canon(ARTICLE, PROFILES[name]);
            expect(markdownToDoc(docToMarkdown(d, { profile: PROFILES[name] }), PROFILES[name]), name).toEqual(d);
        }
    });

    it('a seeded run of random documents', () => {
        let seed = 20261107;
        const rnd = (n: number): number => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
        };
        const pick = <T,>(list: readonly T[]): T => list[rnd(list.length)]!;
        const WORDS = ['a', 'bc', 'Hello', '*', '_', '#', '1.', '-', '>', '`', '[', ']', '(', ')', '|', '~', '<b>', '&amp;', '\\', 'snake_case', '!', '[x]', '"q"', 'é', '---', '='];
        const words = (): string => Array.from({ length: 1 + rnd(4) }, () => pick(WORDS)).join(' ');
        const inlines = (): unknown[] => {
            const out: { type: string; text?: string; marks?: unknown[] }[] = [];
            for (let i = 0, n = 1 + rnd(4); i < n; i++) {
                if (rnd(8) === 0 && out.length > 0 && out[out.length - 1]!.type !== 'hardBreak') {
                    out.push({ type: 'hardBreak' });
                    continue;
                }
                const marks: unknown[] = [];
                if (rnd(3) === 0) marks.push(bold);
                if (rnd(3) === 0) marks.push(italic);
                if (rnd(6) === 0) marks.push(strike);
                if (rnd(8) === 0) marks.push(code);
                if (rnd(8) === 0) marks.push(link(pick(['https://a.com/', 'https://a.com/x(y)', 'http://b.org/?q=1&r=2'])));
                const marked = marks.length > 0;
                const previous = out[out.length - 1];
                // a space between a marked run and what touches it: marks that meet inside a word are a known limit
                if (previous && (marked || previous.marks) && previous.type !== 'hardBreak') out.push({ type: 'text', text: ' ' });
                out.push(marked ? { type: 'text', text: `a${words()}b`, marks } : { type: 'text', text: words() });
            }
            const nodes = out.filter((node) => node.type === 'hardBreak' || node.text !== '');
            while (nodes.length > 0 && nodes[nodes.length - 1]!.type === 'hardBreak') nodes.pop();
            return nodes;
        };
        const block = (depth: number): unknown => {
            const r = rnd(depth > 2 ? 3 : 8);
            if (r < 3) return { type: 'paragraph', content: inlines() };
            if (r === 3) return { type: 'heading', attrs: { level: 1 + rnd(3) }, content: [text(words())] };
            if (r === 4) return { type: 'blockquote', content: [block(depth + 1)] };
            if (r === 5) return { type: 'codeBlock', content: [text(pick(['a', 'x\n```\ny', '  indented\n\nz', '# no']))] };
            const ordered = rnd(2) === 0;
            const kind = (n: number): unknown[] => Array.from({ length: n }, () => item(...([{ type: 'paragraph', content: inlines() }, ...(rnd(3) === 0 ? [block(depth + 1)] : [])].filter((b) => ['paragraph', 'codeBlock', 'bulletList', 'orderedList', 'blockquote'].includes((b as { type: string }).type)) as unknown[])));
            return ordered ? { type: 'orderedList', ...(rnd(2) ? { attrs: { start: 1 + rnd(12) } } : {}), content: kind(1 + rnd(3)) } : { type: 'bulletList', content: kind(1 + rnd(3)) };
        };
        let checked = 0;
        for (let i = 0; i < 1200; i++) {
            const d = canon(doc(...Array.from({ length: 1 + rnd(3) }, () => block(0))));
            const md = docToMarkdown(d);
            expect(markdownToDoc(md), md).toEqual(d);
            checked += 1;
        }
        expect(checked).toBe(1200);
    });
});

describe('malformed and hostile input never throws', () => {
    const BROKEN = [
        '',
        '   \n\n  ',
        '**unclosed',
        '*a **b* c**',
        '[unclosed',
        '[a](',
        '[a](<b',
        '[a]( "t")',
        '![',
        '<<<>>>',
        '```\nnever closed',
        '| a |\n| --- |',
        '| a | b |\n| --- |',
        '|||\n|-|-|',
        '> > > >',
        '- - - - - -',
        '1. 2. 3.',
        '\\',
        '`',
        '``` ```',
        '\u0000\u0001 null and control',
        '\uD800 lone surrogate',
        '[a][b]\n\n[b]: https://a.com/',
        '# ',
        '#',
        '>',
        '-',
        '1.',
        '\t\ttabs\n\t- item',
    ];

    it.each(BROKEN)('%j', (value) => {
        const d = markdownToDoc(value);
        expect(normalizeDoc(d, PROFILES.article).issues).toEqual([]);
        expect(docToMarkdown(d)).toBeTypeOf('string');
    });

    it('not a string at all', () => {
        for (const value of [null, undefined, 42, {}, []]) expect(markdownToDoc(value as unknown as string)).toEqual(canon(doc(para())));
    });

    it('a broken thing keeps its text', () => {
        expect(markdownToDoc('[a](')).toEqual(canon(doc(para(text('[a](')))));
        expect(markdownToDoc('**x')).toEqual(canon(doc(para(text('**x')))));
        expect(markdownToDoc('```\nnever')).toEqual(canon(doc({ type: 'codeBlock', content: [text('never')] })));
    });

    it('deep nesting is cut, not recursed to the end', () => {
        for (const value of ['>'.repeat(5000) + ' x', `${'- '.repeat(5000)}x`, `${'1. '.repeat(3000)}x`]) {
            const d = markdownToDoc(value);
            expect(JSON.stringify(d)).toContain('x');
        }
    });

    it('long runs of delimiters and brackets stay fast', () => {
        const started = Date.now();
        for (const value of ['*'.repeat(20000), '*a'.repeat(10000), '_a'.repeat(10000), '['.repeat(10000), '[a]('.repeat(5000), '`a'.repeat(10000), '~~a '.repeat(8000), '**a *b '.repeat(3000)]) {
            markdownToDoc(value);
        }
        expect(Date.now() - started).toBeLessThan(5000);
    });

    it('html and script in the text stay text', () => {
        const d = markdownToDoc('<script>alert(1)</script> <img src=x onerror=alert(1)>');
        expect(JSON.stringify(d)).toContain('<script>');
        expect(d.content[0]!.type).toBe('paragraph');
    });
});

describe('profiles: what the profile does not have degrades like normalizeDoc does', () => {
    const SOURCE = '# Head\n\n- one\n- **two**\n\n> quote\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\ncode\n```\n\n~~gone~~';

    it('chat: no heading, list, table; their text stays in paragraphs', () => {
        const d = markdownToDoc(SOURCE, PROFILES.chat);
        const types = new Set(JSON.stringify(d).match(/"type":"(\w+)"/g)!.map((m) => m.slice(8, -1)));
        expect([...types].sort()).toEqual(['blockquote', 'bold', 'codeBlock', 'paragraph', 'strike', 'text']);
        expect(JSON.stringify(d)).toContain('Head');
        expect(JSON.stringify(d)).toContain('two');
        expect(JSON.stringify(d)).toContain('"2"');
        expect(d).toEqual(normalizeDoc(d, PROFILES.chat).doc);
    });

    it('comment: a heading is a paragraph, lists and tables stay', () => {
        const d = markdownToDoc(SOURCE, PROFILES.comment);
        expect(d.content[0]).toEqual({ type: 'paragraph', content: [{ type: 'text', text: 'Head' }] });
        expect(d.content.map((n) => n.type)).toEqual(['paragraph', 'bulletList', 'blockquote', 'table', 'codeBlock', 'paragraph']);
    });

    it('a profile without strikethrough or links drops the mark and keeps the text', () => {
        const plain = defineProfile({ name: 'plain', nodes: ['paragraph', 'text'], marks: ['bold'] });
        expect(markdownToDoc('~~a~~ [b](https://a.com/) **c**', plain)).toEqual(canon(doc(para(text('a b '), text('c', bold))), plain));
    });

    it('a profile without tables: the cells become paragraphs, never an error', () => {
        const profile = withoutFeatures('article', { nodes: ['table'] });
        const d = markdownToDoc('| a | b |\n| - | - |\n| 1 | 2 |', profile);
        expect(d.content.map((n) => n.type)).toEqual(['paragraph', 'paragraph', 'paragraph', 'paragraph']);
    });

    it('the default profile is article', () => {
        expect(markdownToDoc('# a')).toEqual(markdownToDoc('# a', PROFILES.article));
        expect(docToMarkdown(canon(doc({ type: 'heading', content: [text('a')] })))).toBe('# a');
    });

    it('export normalizes first: a heading in a chat profile is a paragraph, garbage in gives a string out', () => {
        expect(docToMarkdown(doc({ type: 'heading', content: [text('a')] }), { profile: PROFILES.chat })).toBe('a');
        expect(docToMarkdown({ nonsense: true })).toBe('');
        expect(docToMarkdown(null)).toBe('');
    });
});

describe('explicit API only', () => {
    it('nothing in the editor, the viewer or the components touches Markdown: no conversion on typing or on paste', async () => {
        const { readdirSync, readFileSync, statSync } = await import('node:fs');
        const { join } = await import('node:path');
        const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
        for (const dir of ['src/editor', 'src/vue']) {
            for (const file of walk(dir).filter((f) => /\.(ts|vue)$/.test(f))) {
                expect(/markdown/i.test(readFileSync(file, 'utf8')), file).toBe(false);
            }
        }
    });
});
