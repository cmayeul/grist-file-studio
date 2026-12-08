// A Markdown document as a PDF, drawn by pdfmake. pdfmake (with its Roboto fonts and marked's lexer, 1.7 MB) is
// vendored in vendor/pdfmake/ and fetched the first time a document is exported, never before. The layout lives in
// model/mdpdf.js, which is pure; this file only loads the library and asks it for the pages.

import { buildDocument } from '../model/mdpdf.js';
import { imageSources } from '../model/mdimage.js';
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

/**
 * A picture as pdfmake takes it: JPEG or PNG as a data address, drawn again at no more than `maxSide` pixels. A photo becomes a
 * JPEG on white (the page is white); a PNG stays one, so a screenshot's text stays sharp. null when the browser cannot read it.
 */
export async function pdfImage(blob, maxSide = 1600) {
  let bmp;
  try { bmp = await decodeBitmap(blob); } catch { return null; }
  try {
    const { width: w, height: h } = bmp;
    const k = Math.min(1, maxSide / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const ctx = c.getContext('2d');
    const png = blob.type === 'image/png' && blob.size < 900e3;
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return { src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85), w: c.width, h: c.height };
  } catch { return null; } finally { bmp.close?.(); }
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
