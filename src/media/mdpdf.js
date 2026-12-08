// A Markdown document as a PDF, drawn by pdfmake. pdfmake (with its Roboto fonts and marked's lexer, 1.7 MB) is
// vendored in vendor/pdfmake/ and fetched the first time a document is exported, never before. The layout lives in
// model/mdpdf.js, which is pure; this file only loads the library and asks it for the pages.

import { buildDocument } from '../model/mdpdf.js';
import { imageSources, svgSize } from '../model/mdimage.js';
import { decodeBitmap } from './picture.js';

let libPromise = null;
/** The vendored pdfmake bundle: {default: pdfMake, lex(markdown)}. */
export function loadPdfMake() {
  if (!libPromise) {
    // A computed URL, so the bundler leaves this import alone and the browser fetches it at run time.
    const url = new URL('vendor/pdfmake/pdfmake.mjs', document.baseURI).href;   // (the tests give `document` a baseURI)
    libPromise = import(/* @vite-ignore */ url);
    libPromise.catch(() => { libPromise = null; });
  }
  return libPromise;
}

/** An SVG drawn by the browser as a picture: {img, w, h, close()}, w and h the size it says it has; null when it is not one. */
async function svgImage(blob) {
  let text;
  try { text = await blob.text(); } catch { return null; }
  if (!/<svg[\s>]/i.test(text.slice(0, 4096))) return null;
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  const img = new Image();
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('svg')); img.src = url; }); } catch { URL.revokeObjectURL(url); return null; }
  const said = svgSize(text);
  return { img, w: img.naturalWidth || said?.w || 600, h: img.naturalHeight || said?.h || 400, close: () => URL.revokeObjectURL(url) };
}

/**
 * A picture as pdfmake takes it: JPEG or PNG as a data address, drawn again at no more than `maxSide` pixels. A photo becomes a
 * JPEG on white (the page is white); a PNG stays one, so a screenshot's text stays sharp; an SVG is drawn as a PNG, three times
 * larger than it says so that lines stay sharp. null when the browser cannot read it (the PDF then shows its description and address).
 */
export async function pdfImage(blob, maxSide = 1600) {
  let src, w, h, close = () => {}, png = blob.type === 'image/png' && blob.size < 900e3, grow = 1;
  try { const bmp = await decodeBitmap(blob); src = bmp; w = bmp.width; h = bmp.height; close = () => bmp.close?.(); }
  catch {
    const sv = await svgImage(blob);
    if (!sv) return null;
    src = sv.img; w = sv.w; h = sv.h; close = sv.close; png = true; grow = 3;
  }
  try {
    const k = Math.min(grow, maxSide / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const ctx = c.getContext('2d');
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return { src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85), w: Math.round(w * Math.min(1, k / grow)), h: Math.round(h * Math.min(1, k / grow)) };
  } catch { return null; } finally { close(); }
}

/**
 * @param markdown the document's text
 * @param o {title, culture, page: 'a4' | 'letter', author, loadImage(src) -> Promise<Blob | null>: the bytes of a picture's address
 *   (none given: pictures are shown by their description)}
 * @returns {Promise<Blob>} the PDF; its `missing` is how many pictures could not be read and are shown by their description
 */
export async function markdownToPdf(markdown, o = {}) {
  const lib = await loadPdfMake();
  const tokens = lib.lex(markdown);
  const images = new Map();
  if (o.loadImage) {
    await Promise.all(imageSources(tokens).map(async (src) => {
      try { const b = await o.loadImage(src); const im = b ? await pdfImage(b) : null; if (im) images.set(src, im); } catch { /* shown by its description */ }
    }));
  }
  const doc = buildDocument(tokens, { ...o, images });
  const blob = await lib.default.createPdf(doc).getBlob();
  const out = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
  out.missing = imageSources(tokens).filter((src) => !images.has(src)).length;
  return out;
}
