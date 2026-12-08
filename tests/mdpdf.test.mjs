// Markdown as a PDF: the pdfmake document that marked's tokens become (pure), and a real PDF drawn by the vendored pdfmake.

import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
// the PDF code finds its library from the page's address; here the page is the project folder
globalThis.document = { baseURI: pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + path.sep).href };
import { marked } from 'marked';
import { buildDocument, blocks, inlineRuns, firstHeading } from '../src/model/mdpdf.js';
import { markdownToPdf } from '../src/media/mdpdf.js';

let pass = 0, fail = 0;
const eq = (n, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else { fail++; console.log(`  FAIL ${n}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); } };
const ok = (n, cond) => eq(n, !!cond, true);
const lex = (s) => marked.lexer(s, { gfm: true });
const W = 480;

// inline
const runs = inlineRuns(lex('a **b *c*** ~~d~~ `e` [f](https://x.org) g').find((t) => t.type === 'paragraph').tokens);
eq('inline text, bold, italic, strike, code, link', runs.map((r) => [r.text, !!r.bold, !!r.italics, r.decoration || '', r.font || '', r.link || '']), [
  ['a ', false, false, '', '', ''], ['b ', true, false, '', '', ''], ['c', true, true, '', '', ''], [' ', false, false, '', '', ''], ['d', false, false, 'lineThrough', '', ''],
  [' ', false, false, '', '', ''], ['e', false, false, '', 'Courier', ''], [' ', false, false, '', '', ''], ['f', false, false, 'underline', '', 'https://x.org'], [' g', false, false, '', '', ''],
]);
eq('a script link is text, not a link', inlineRuns(lex('[x](javascript:alert(1))')[0].tokens).map((r) => [r.text, r.link || '']), [['x', '']]);
eq('a picture not drawn is its description and its address', inlineRuns(lex('![the kitchen](k.jpg)')[0].tokens).map((r) => r.text), ['the kitchen', ' (k.jpg)']);
eq('inline html is dropped, its text stays', inlineRuns(lex('a <b>bold</b> b')[0].tokens).map((r) => r.text).join(''), 'a bold b');

// blocks
const doc = blocks(lex('# Title\n\nPara\n\n- one\n- two\n\n1. a\n2. b\n\n- [x] done\n- [ ] todo\n\n> quote\n\n---\n\n```\ncode\n```\n\n| A | B |\n|:-|-:|\n| 1 | 2 |\n'), W);
eq('block kinds in order', doc.map((n) => (n.style ? n.style : n.ul ? (n.type === 'none' ? 'tasks' : 'ul') : n.ol ? 'ol' : n.canvas ? 'hr' : n.table ? (n.table.headerRows ? 'table' : 'boxed') : 'p')), ['h1', 'p', 'ul', 'ol', 'tasks', 'boxed', 'hr', 'boxed', 'table']);
const tasks = doc.find((n) => n.type === 'none');
eq('task boxes lead their lines', tasks.ul.map((i) => i.text.map((r) => r.text).join('')), ['[x] done', '[ ] todo']);
const table = doc.find((n) => n.table?.headerRows);
eq('table: header row, widths, alignment', [table.table.body.length, table.table.widths, table.table.body[0][0].alignment, table.table.body[0][1].alignment, table.table.body[0][0].bold, table.table.body[1][0].bold], [2, ['*', '*'], 'left', 'right', true, false]);
eq('ordered list starts where it says', blocks(lex('3. c\n4. d\n'), W)[0].start, 3);
eq('nested lists', blocks(lex('- a\n  - b\n'), W)[0].ul[0].stack?.[1]?.ul?.length, 1);
eq('empty paragraphs and spaces draw nothing odd', blocks(lex('a\n\n\n\nb\n'), W).length, 2);

// document
const d = buildDocument(lex('# Hello **world**\n\ntext\n'), { culture: 'fr-FR' });
eq('A4 for France', [d.pageSize, d.info.title], ['A4', 'Hello world']);
eq('Letter for the US', buildDocument([], { culture: 'en-US' }).pageSize, 'LETTER');
eq('page forced', buildDocument([], { culture: 'en-US', page: 'a4' }).pageSize, 'A4');
eq('title given wins', buildDocument(lex('# Hello'), { title: 'Mine' }).info.title, 'Mine');
eq('first heading', [firstHeading(lex('text\n\n## Two\n')), firstHeading(lex('text'))], ['Two', null]);
eq('footer numbers the pages', d.footer(2, 5).text, '2 / 5');

// pictures
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const withImg = (src, im) => buildDocument(lex(`avant ![logo](${src}) après\n`), { images: new Map(im ? [[src, im]] : []) }).content;
const shown = withImg('a.png', { src: PNG, w: 400, h: 200 });
eq('a picture read is cut out as a block between the text', shown.map((n) => (n.image ? 'image' : 'text')), ['text', 'image', 'text']);
eq('natural size at 96 dpi', shown[1].width, 300);
eq('wide pictures fit the text', Math.round(withImg('b.png', { src: PNG, w: 4000, h: 100 })[1].width * 100), Math.round((595.28 - 112) * 100));
eq('tall pictures are kept to most of a page', withImg('c.png', { src: PNG, w: 600, h: 4000 })[1].width < 90, true);
eq('a picture not read stays its description', withImg('d.png', null).map((n) => (n.image ? 'image' : 'text')), ['text']);
const fb = buildDocument(lex('![1.0](https://img.shields.io/badge/v-1.0-blue.svg)'), {}).content[0].text;
eq('an undrawn picture keeps its description as a link, and its address', [fb[0].text, fb[0].link, fb[1].text.trim()], ['1.0', 'https://img.shields.io/badge/v-1.0-blue.svg', '(https://img.shields.io/badge/v-1.0-blue.svg)']);
eq('buildDocument forgets the pictures of the last one', buildDocument(lex('![x](a.png)'), {}).content[0].text[0].text, 'x');
eq('a data address is not printed', buildDocument(lex('![x](data:image/png;base64,AAAA)'), {}).content[0].text.length, 1);
const pdfWithImage = await markdownToPdf('# Image\n\n![pixel](px.png)\n', { loadImage: async () => null });
eq('a picture that cannot be loaded is counted', pdfWithImage.missing, 1);

// a real PDF
const md = '# Rapport\n\nAccents : é è ê à ç œ « guillemets ».\n\n- [x] fait\n- à faire\n\n| Pièce | État |\n|---|---|\n| Cuisine | bon |\n\n```\nlet a = 1;\n```\n';
const blob = await markdownToPdf(md, { title: 'Rapport', culture: 'fr-FR' });
const bytes = new Uint8Array(await blob.arrayBuffer());
ok('a PDF comes out', blob.type === 'application/pdf' && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-');
ok('with some content', bytes.length > 5000);
const empty = await markdownToPdf('', {});
ok('even an empty document is a PDF', new TextDecoder().decode(new Uint8Array(await empty.arrayBuffer()).slice(0, 5)) === '%PDF-');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
