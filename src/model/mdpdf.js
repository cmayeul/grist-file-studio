// A Markdown document as a pdfmake document: the tokens of marked's lexer in, a document definition out.
// Pure: nothing here touches pdfmake, the DOM or Grist, so the layout choices can be tested in Node
// (tests/mdpdf.test.mjs). media/mdpdf.js lexes, calls this and has pdfmake draw the pages.
//
// What is drawn: headings, paragraphs, bold, italic, strikethrough, inline code, links, ordered, bullet and task
// lists (nested), tables with their alignment, code blocks, block quotes and rules. Pictures are drawn when the caller
// gives their data, else shown by their description in brackets (a Markdown file's pictures are addresses, not data), raw HTML as its text,
// and a character the fonts lack (an emoji) as nothing. A picture the caller could read (see `images`) is drawn in the page.

import { defaultPage } from './report.js';

export const PAGES = { a4: { name: 'A4', w: 595.28, h: 841.89 }, letter: { name: 'LETTER', w: 612, h: 792 } };
const MARGIN = { left: 56, right: 56, top: 56, bottom: 64 };
const GREY = '#6b7280', RULE = '#d1d5db', CODE_BG = '#f3f4f6', LINK = '#1d4ed8';
const HEADING_SIZE = { 1: 22, 2: 17, 3: 14, 4: 12, 5: 11, 6: 10.5 };

// The pictures of the document being built, address -> {src: data address, w, h} (set by buildDocument; a build is synchronous).
let IMAGES = new Map();
const MAX_IMAGE_HEIGHT = 520;

const SAFE_LINK = /^(https?:|mailto:|tel:)/i;
const stripTags = (s) => String(s ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?[a-z][^>]*>/gi, '');
const plain = (tokens) => (tokens || []).map((t) => (t.tokens ? plain(t.tokens) : t.type === 'br' ? '\n' : t.type === 'html' ? stripTags(t.text) : t.text ?? '')).join('');

/**
 * Inline tokens as pdfmake runs. `st` is the style carried down from the enclosing bold, italic or link (nothing is left to
 * pdfmake's inheritance: every run says what it is).
 */
export function inlineRuns(tokens, st = {}) {
  const out = [];
  for (const tk of tokens || []) {
    switch (tk.type) {
      case 'strong': out.push(...inlineRuns(tk.tokens, { ...st, bold: true })); break;
      case 'em': out.push(...inlineRuns(tk.tokens, { ...st, italics: true })); break;
      case 'del': out.push(...inlineRuns(tk.tokens, { ...st, decoration: 'lineThrough' })); break;
      case 'codespan': out.push({ ...st, text: tk.text, font: 'Courier', fontSize: 9.5, background: CODE_BG }); break;
      case 'br': out.push({ ...st, text: '\n' }); break;
      case 'link': {
        const href = String(tk.href || '');
        const inner = inlineRuns(tk.tokens, SAFE_LINK.test(href) ? { ...st, color: LINK, decoration: 'underline', link: href } : st);
        out.push(...(inner.length ? inner : [{ ...st, text: href }]));
        break;
      }
      case 'image': {   // a picture that could not be drawn: its description (a link when the address is a web address) and the address
        const href = String(tk.href || '');
        out.push({ ...st, text: tk.text || tk.title || 'image', ...(SAFE_LINK.test(href) ? { color: LINK, decoration: 'underline', link: href } : { italics: true, color: GREY }) });
        if (href && !/^data:/i.test(href)) out.push({ ...st, text: ` (${href})`, fontSize: 8, color: GREY, italics: false, decoration: undefined, link: undefined });
        break;
      }
      case 'html': { const s = stripTags(tk.text); if (s) out.push({ ...st, text: s }); break; }
      case 'checkbox': break;   // the list item draws it
      default: if (tk.tokens && tk.type !== 'text') out.push(...inlineRuns(tk.tokens, st)); else if (tk.text != null && tk.text !== '') out.push({ ...st, text: tk.text });
    }
  }
  return out;
}

/** A picture as a block of its own: its natural size at 96 dpi, no wider than the text and no taller than most of a page. */
function imageNode(im, width) {
  const w = im.w * 0.75, h = im.h * 0.75;
  const k = Math.min(1, width / w, MAX_IMAGE_HEIGHT / h);
  return { image: im.src, width: Math.max(1, w * k), margin: [0, 4, 0, 10] };
}
/** Runs as a pdfmake text node; an empty paragraph keeps its height. */
const textNode = (tokens, extra = {}) => { const runs = inlineRuns(tokens); return { text: runs.length ? runs : ' ', ...extra }; };

function codeBlock(tk, width) {
  return {
    table: { widths: [width - 20], body: [[{ text: String(tk.text ?? '').replace(/\t/g, '    ') || ' ', font: 'Courier', fontSize: 9, lineHeight: 1.25, preserveLeadingSpaces: true }]] },
    layout: { fillColor: () => CODE_BG, hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 8, paddingBottom: () => 8 },
    margin: [0, 2, 0, 10],
  };
}

function quote(tk, width) {
  return {
    table: { widths: ['*'], body: [[{ stack: blocks(tk.tokens, width - 14) }]] },
    layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 : 0), vLineColor: () => RULE, paddingLeft: () => 11, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
    color: GREY, margin: [0, 2, 0, 10],
  };
}

function table(tk) {
  const n = tk.header.length || 1;
  const cell = (c, i, bold) => ({ ...textNode(c.tokens), bold, alignment: tk.align?.[i] || c.align || 'left' });
  return {
    table: { headerRows: 1, widths: Array(n).fill('*'), body: [tk.header.map((c, i) => cell(c, i, true)), ...tk.rows.map((r) => r.map((c, i) => cell(c, i, false)))] },
    layout: { hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4), vLineWidth: () => 0, hLineColor: () => RULE, paddingTop: () => 4, paddingBottom: () => 4, paddingLeft: () => 4, paddingRight: () => 4,
      fillColor: (i) => (i === 0 ? '#f9fafb' : null) },
    margin: [0, 2, 0, 10],
  };
}

function list(tk, width) {
  const items = tk.items.map((it) => {
    const body = it.tokens.filter((x) => x.type !== 'checkbox');
    const inner = blocks(body, width - 18, true);
    const mark = it.task ? { text: it.checked ? '[x] ' : '[ ] ', font: 'Courier', fontSize: 9.5, color: GREY } : null;
    if (mark && inner[0] && Array.isArray(inner[0].text)) inner[0].text = [mark, ...inner[0].text];   // a task's box leads its first line
    else if (mark) inner.unshift({ text: [mark] });
    return inner.length === 1 ? inner[0] : { stack: inner };
  });
  const allTasks = tk.items.length > 0 && tk.items.every((it) => it.task);
  const node = tk.ordered ? { ol: items, start: Number(tk.start) || 1 } : { ul: items };
  if (allTasks) node.type = 'none';
  return { ...node, margin: [0, 0, 0, 8] };
}

/**
 * A paragraph's nodes: its text, with every picture that could be read cut out as a block of its own where it stands (pdfmake
 * cannot put a picture inside a line of text). A picture that could not be read stays in the text as its description.
 */
function withPictures(tokens, width, tight) {
  const extra = tight ? {} : { margin: [0, 0, 0, 8] };
  const list = tokens || [];
  const shown = (tk) => tk.type === 'image' && IMAGES.has(tk.href);
  if (!list.some(shown)) return [textNode(list, extra)];
  const out = [];
  let run = [];
  const flush = () => { if (inlineRuns(run).some((r) => String(r.text).trim())) out.push(textNode(run, { margin: [0, 0, 0, 4] })); run = []; };
  for (const tk of list) { if (shown(tk)) { flush(); out.push(imageNode(IMAGES.get(tk.href), width)); } else run.push(tk); }
  flush();
  return out;
}

/** Block tokens as pdfmake nodes. `tight` drops the paragraph margins (inside a list item). */
export function blocks(tokens, width, tight = false) {
  const out = [];
  for (const tk of tokens || []) {
    switch (tk.type) {
      case 'heading': out.push({ ...textNode(tk.tokens), style: `h${Math.min(6, Math.max(1, tk.depth))}`, headlineLevel: tk.depth, tocItem: false }); break;
      case 'paragraph': out.push(...withPictures(tk.tokens, width, tight)); break;
      case 'text': out.push(...withPictures(tk.tokens || [{ type: 'text', text: tk.text }], width, tight)); break;
      case 'list': out.push(list(tk, width)); break;
      case 'table': out.push(table(tk)); break;
      case 'code': out.push(codeBlock(tk, width)); break;
      case 'blockquote': out.push(quote(tk, width)); break;
      case 'hr': out.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.8, lineColor: RULE }], margin: [0, 8, 0, 12] }); break;
      case 'html': { const s = stripTags(tk.text).trim(); if (s) out.push({ text: s, margin: [0, 0, 0, 8] }); break; }
      default: break;   // space, def
    }
  }
  return out;
}

/** The text of the first heading, for the file's title; null when there is none. */
export function firstHeading(tokens) {
  const h = (tokens || []).find((t) => t.type === 'heading');
  return h ? plain(h.tokens).trim() || null : null;
}

/**
 * @param tokens marked's lexer output
 * @param o {title: the document's title (PDF properties), culture: for the paper (A4, Letter in the US and Canada), page: 'a4' | 'letter', author,
 *   images: Map of address -> {src: data address (JPEG or PNG), w, h} of the pictures that were read; the others are shown by their description}
 */
export function buildDocument(tokens, { title = '', culture = '', page = null, author = '', images = null } = {}) {
  IMAGES = images instanceof Map ? images : new Map();
  const size = PAGES[page] || PAGES[defaultPage(culture)] || PAGES.a4;
  const width = size.w - MARGIN.left - MARGIN.right;
  const styles = {};
  for (const [d, s] of Object.entries(HEADING_SIZE)) styles[`h${d}`] = { fontSize: s, bold: true, margin: [0, d === '1' ? 0 : 12, 0, d === '1' ? 10 : 6], color: '#111827' };
  return {
    info: { title: title || firstHeading(tokens) || '', author, creator: 'File Studio' },
    pageSize: size.name,
    pageMargins: [MARGIN.left, MARGIN.top, MARGIN.right, MARGIN.bottom],
    defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.3, color: '#1f2937' },
    styles,
    content: blocks(tokens, width),
    footer: (page, pages) => ({ text: `${page} / ${pages}`, alignment: 'center', fontSize: 8, color: GREY, margin: [0, 24, 0, 0] }),
  };
}
