// A Markdown document as a PDF, drawn by pdfmake. pdfmake (with its Roboto fonts and marked's lexer, 1.7 MB) is
// vendored in vendor/pdfmake/ and fetched the first time a document is exported, never before. The layout lives in
// model/mdpdf.js, which is pure; this file only loads the library and asks it for the pages.

import { buildDocument } from '../model/mdpdf.js';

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
 * @param markdown the document's text
 * @param o {title, culture, page: 'a4' | 'letter', author}
 * @returns {Promise<Blob>} the PDF
 */
export async function markdownToPdf(markdown, o = {}) {
  const lib = await loadPdfMake();
  const doc = buildDocument(lib.lex(markdown), o);
  const blob = await lib.default.createPdf(doc).getBlob();
  return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
}
