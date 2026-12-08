// The vendored Markdown editor (Milkdown Crepe), loaded the first time a Markdown file is opened, to edit or to preview.

import { el } from '../core/util.js';

let crepeP = null;
/** The vendored Crepe bundle and its stylesheet. The stylesheet is waited for, so the page never shows unstyled. */
export function loadCrepe() {
  if (!crepeP) {
    const base = document.baseURI;
    const css = new Promise((resolve) => {
      if (document.querySelector('link[data-gs-crepe]')) { resolve(); return; }
      const link = el('link', { rel: 'stylesheet', href: new URL('vendor/crepe/crepe.css', base).href, dataset: { gsCrepe: '1' } });
      link.onload = link.onerror = () => resolve();   // a missing stylesheet is ugly, not fatal
      document.head.append(link);
    });
    crepeP = Promise.all([import(/* @vite-ignore */ new URL('vendor/crepe/crepe.mjs', base).href), css]).then(([lib]) => lib);
    crepeP.catch(() => { crepeP = null; });
  }
  return crepeP;
}

