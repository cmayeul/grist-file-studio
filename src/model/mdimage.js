// Pictures in a Markdown file are links: `![description](address)`. A picture kept in the record is linked by Grist's own
// address for an attachment, without the short-lived token (which is added only to show it). Pure: tests/mdimage.test.mjs.

/**
 * The link written in the Markdown for an attachment of this document.
 * @param base the document's API address (…/api/docs/{docId}), @param o {attId, rowId, colId, tableId, name}
 */
export function attachmentLink(base, { attId, rowId, colId, tableId, name }) {
  const q = new URLSearchParams();
  if (rowId != null) q.set('rowId', rowId);
  if (colId) q.set('colId', colId);
  if (tableId) q.set('tableId', tableId);
  if (name) q.set('name', name);
  q.set('maybeNew', '1');
  return `${String(base).replace(/\/+$/, '')}/attachments/${attId}/download?${q.toString().replace(/\+/g, '%20')}`;
}

/**
 * The attachment a link points to, or null for any other address. `base` (when given) must be the same document: a link to
 * another document's attachment is not ours to read with this document's token.
 */
export function attachmentIdOf(url, base = null) {
  const m = /^(.*?)\/attachments\/(\d+)\/download(?:[?#].*)?$/.exec(String(url || '').trim());
  if (!m) return null;
  if (base) {
    const docId = (s) => /\/docs\/([^/?#]+)/.exec(s)?.[1] || null;
    if (docId(m[1]) !== docId(String(base))) return null;
  }
  return Number(m[2]);
}

export const isDataUrl = (src) => /^data:image\/[a-z0-9.+-]+[;,]/i.test(String(src || ''));
export const isWebUrl = (src) => /^https?:\/\//i.test(String(src || ''));

/** A name for a picture that came as a file without one worth keeping ("image.png" from a pasted screenshot). */
export function pastedName(file, now = new Date()) {
  const name = String(file?.name || '');
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(name)?.[1] || String(file?.type || '').replace(/^image\//, '').replace('jpeg', 'jpg').replace(/\+.*$/, '') || 'png').toLowerCase();
  if (name && !/^image\.[a-z0-9]+$/i.test(name)) return name;
  const p = (n) => String(n).padStart(2, '0');
  return `Picture ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}.${ext}`;
}

/** Every picture address in marked's tokens (block and inline), in order of appearance, without repeats. */
export function imageSources(tokens) {
  const out = new Set();
  const walk = (list) => { for (const tk of list || []) { if (tk.type === 'image' && tk.href) out.add(tk.href); if (tk.tokens) walk(tk.tokens); if (tk.items) walk(tk.items); if (tk.type === 'table') { walk(tk.header); tk.rows.forEach(walk); } } };
  walk(tokens);
  return [...out];
}

/** The size an SVG says it has: its width and height, else its viewBox; null when it says none. */
export function svgSize(text) {
  const tag = /<svg\b[^>]*>/i.exec(String(text || ''))?.[0];
  if (!tag) return null;
  const num = (name) => { const m = new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)\\s*(px|pt)?\\s*["']`, 'i').exec(tag); return m ? Number(m[1]) * (m[2] === 'pt' ? 4 / 3 : 1) : null; };
  const w = num('width'), h = num('height');
  if (w > 0 && h > 0) return { w, h };
  const vb = /\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(tag);
  return vb && Number(vb[1]) > 0 && Number(vb[2]) > 0 ? { w: Number(vb[1]), h: Number(vb[2]) } : null;
}
