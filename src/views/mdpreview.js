// A Markdown file as a page, for the viewer: the same page as the editor draws, read-only (a preview of Crepe without its menus).

import { el } from '../core/util.js';
import { splitFrontMatter } from '../model/mdfile.js';
import { makeDisplay } from '../media/mdimages.js';
import { loadCrepe } from './crepeload.js';

/**
 * @param host where the page goes, @param text the file's text, @param o {source: {attachmentBase(), blob(file)}, signal}
 * @returns Promise<{destroy()}>
 */
export async function showMarkdown(host, text, { source, signal }) {
  const lib = await loadCrepe();
  if (signal?.aborted) return { destroy() {} };
  const visual = el('div', { class: 'gs-md__visual' });
  const sheet = el('div', { class: 'gs-md__sheet' }, [visual]);
  const page = el('div', { class: 'gs-md__preview', tabindex: '0' }, [sheet]);
  host.append(page);
  const display = makeDisplay(source);
  const crepe = lib.createEditor({ root: visual, defaultValue: splitFrontMatter(text.replace(/\r\n?/g, '\n')).body, preview: true, configs: { imageBlock: { proxyDomURL: display } } });
  await crepe.create();
  crepe.setReadonly(true);
  // a link opens in a new tab; the page itself cannot be typed in
  visual.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (a && /^(https?:|mailto:)/i.test(a.getAttribute('href'))) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); }
  });
  return { destroy() { crepe.destroy?.(); page.remove(); } };
}
