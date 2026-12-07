// pdfmake with its Roboto fonts and the standard Courier, plus marked's lexer, bundled once into
// vendor/pdfmake/pdfmake.mjs by scripts/build-pdfmake.mjs and imported at run time, only when a document is
// exported to PDF. pdfmake and marked are MIT; Roboto is Apache-2.0.
import pdfMake from 'pdfmake/build/pdfmake.js';
import vfs from 'pdfmake/build/vfs_fonts.js';
import courier from 'pdfmake/build/standard-fonts/Courier.js';
import { marked } from 'marked';

pdfMake.addVirtualFileSystem(vfs);
pdfMake.addFontContainer(courier);

/** Markdown -> marked's tokens (GitHub flavoured), which model/mdpdf.js turns into a pdfmake document. */
export const lex = (markdown) => marked.lexer(String(markdown ?? ''), { gfm: true, breaks: false });
export default pdfMake;
