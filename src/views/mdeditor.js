// The Markdown editor: a Markdown file as a page you write on (Milkdown's Crepe: headings, lists, tables and links by toolbar,
// by slash menu or by typing the Markdown itself), with a Source tab for the plain text (CodeMirror), and the page as a PDF.
//
// The file is saved back the way it came: its line endings, its byte-order mark, and a YAML front matter block at the top is
// kept as it is (the visual editor never sees it). Crepe writes Markdown in its own habits ("-" for bullets, "**" for bold), so
// a file that was written another way comes back tidied where it was edited; the Source tab shows exactly what will be saved.
//
// Crepe and CodeMirror are loaded from vendor/ the first time a Markdown file is opened, never before. pdfmake is loaded the
// first time the page is exported (media/mdpdf.js).

import { el } from '../core/util.js';
import { icon } from '../core/assets/icons.js';
import { trapFocus, openMenu, confirmBox } from '../ui/dialog.js';
import { loadCM, theme } from './texteditor.js';
import { textDialect, toFileText } from '../media/csv.js';
import { markdownToPdf } from '../media/mdpdf.js';
import { baseOf, mimeOf } from '../model/kinds.js';
import { splitFrontMatter, pdfNameOf, wordCount } from '../model/mdfile.js';
import { t, tn } from '../i18n/index.js';
import { loadCrepe } from './crepeload.js';

/** The menus of the editor in the interface's language. */
const IMAGE_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/></svg>';
/** images: the pictures' side of the widget (see openMarkdownEditor); pick: asks the person for a picture of the record and puts it in. */
function crepeConfigs(images, pick) {
  const h = (n) => t('Heading {n}', { n });
  const noUpload = () => Promise.reject(new Error(t('You cannot add pictures here; link one by its web address.')));
  return {
    imageBlock: {
      proxyDomURL: (url) => (images?.display ? images.display(url) : url),
      onUpload: images?.upload ? async (file) => { const r = await images.upload(file); if (!r) throw new Error(t('Cancelled.')); return r.src; } : noUpload,
      blockUploadButton: t('Upload a picture'), blockUploadPlaceholderText: t('or paste a link'), blockCaptionPlaceholderText: t('Write a caption'), blockConfirmButton: t('Confirm'),
      inlineUploadButton: t('Upload'), inlineUploadPlaceholderText: t('or paste a link'),
    },
    placeholder: { text: t('Write here, or type / for blocks') },
    toolbar: { boldLabel: t('Bold'), italicLabel: t('Italic'), strikethroughLabel: t('Strikethrough'), codeLabel: t('Code'), linkLabel: t('Link') },
    topBar: { headingOptions: [{ label: t('Paragraph'), level: null }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ label: h(n), level: n }))] },
    blockEdit: {
      textGroup: { label: t('Text'), text: { label: t('Paragraph') }, h1: { label: h(1) }, h2: { label: h(2) }, h3: { label: h(3) }, h4: { label: h(4) }, h5: { label: h(5) }, h6: { label: h(6) }, quote: { label: t('Quote') }, divider: { label: t('Divider') } },
      listGroup: { label: t('List'), bulletList: { label: t('Bullet list') }, orderedList: { label: t('Numbered list') }, taskList: { label: t('Task list') } },
      buildMenu: (b) => { if (pick) b.getGroup('advanced').addItem('record-image', { label: t('Picture from the record'), icon: IMAGE_ICON, onRun: (ctx) => { pick(ctx); } }); },
      advancedGroup: { label: t('Advanced'), image: { label: t('Picture (link or upload)') }, codeBlock: { label: t('Code block') }, table: { label: t('Table') }, math: null },
    },
  };
}

/**
 * @param o {file: {name, ext, size, ...}, source: {blob(file)}, canSave, canCopy, culture,
 *   isNew: a file that does not exist yet (initialText is its text; saving makes it),
 *   canAttachPdf, attachWhy: whether the PDF can be saved into the record, and why not,
 *   images: {upload(file) -> {src, alt} | null (sends a picture to the record, throws why not), pick() -> {src, alt} | null,
 *     display(src) -> the address to show the picture at, bytes(src) -> Blob | null (for the PDF)} (any may be missing),
 *   onSave(blob, {mode: 'replace' | 'copy' | 'download' | 'new', name, pause(on)}) -> Promise<bool>,
 *   onExportPdf(blob, {mode: 'download' | 'attach', name, pause(on)}) -> Promise<bool>}
 */
export async function openMarkdownEditor(host, o) {
  const f = o.file;
  const root = el('div', { class: 'gs-lightbox gs-ed gs-te gs-md', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Edit {name}', { name: f.name }), tabindex: '-1' });
  const wait = el('div', { class: 'gs-ed__wait', role: 'status' }, [t('Opening the file…')]);
  root.append(wait);
  host.append(root);

  let raw, CM = null, lib, converted = false;
  try {
    let bytes;
    [bytes, lib] = await Promise.all([
      o.isNew ? new TextEncoder().encode(o.initialText || '') : o.source.blob(f).then(async (b) => new Uint8Array(await b.arrayBuffer())),
      loadCrepe(),
    ]);
    try { raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { raw = new TextDecoder('windows-1252').decode(bytes); converted = true; }
  } catch (e) {
    wait.textContent = t('The editor could not open this file: {why}', { why: String(e?.message || e) });
    setTimeout(() => root.remove(), 3000);
    return;
  }
  const dialect = textDialect(raw);
  const text0 = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).replace(/\r\n?/g, '\n');
  const { front, body: body0 } = splitFrontMatter(text0);

  let mode = 'visual', view = null, crepe = null, baseline = null, closed = false, statusTimer = 0;
  const status = el('span', { class: 'gs-te__status', role: 'status' });
  const visualHost = el('div', { class: 'gs-md__visual' });
  const sheet = el('div', { class: 'gs-md__sheet' }, [visualHost]);
  const scroll = el('div', { class: 'gs-md__scroll' }, [sheet]);
  const sourceHost = el('div', { class: 'gs-te__editor gs-md__source', hidden: true });
  const flashBox = el('div', { class: 'gs-media__note', role: 'status', hidden: true });
  let flashTimer = 0;
  function flash(text) { flashBox.textContent = text; flashBox.hidden = false; clearTimeout(flashTimer); flashTimer = setTimeout(() => { flashBox.hidden = true; }, 3500); }

  // ---- the bar ----
  const barBtn = (ic, label, onclick) => el('button', { type: 'button', class: 'gs-lb__btn', title: label, 'aria-label': label, onclick }, [icon(ic)]);
  const modeSeg = el('div', { class: 'gs-seg', role: 'group', 'aria-label': t('Edit as') }, [
    el('button', { type: 'button', class: 'gs-seg__btn', dataset: { id: 'visual' }, text: t('Page'), onclick: () => setMode('visual') }),
    el('button', { type: 'button', class: 'gs-seg__btn', dataset: { id: 'source' }, text: t('Source'), onclick: () => setMode('source') }),
  ]);
  const undoBtn = barBtn('undo', t('Undo (Ctrl+Z)'), () => (mode === 'source' ? CM.undo(view) : lib.undo(crepe)));
  const redoBtn = barBtn('redo', t('Redo (Ctrl+Y)'), () => (mode === 'source' ? CM.redo(view) : lib.redo(crepe)));
  /** A button with its menu beside it: the label does the usual thing at once, the arrow opens the other ways. */
  const split = ({ label, ic, primary, title, moreTitle, onMain, onMore, cls = '' }) => {
    const main = el('button', { type: 'button', class: 'gs-btn gs-split__main' + (primary ? ' gs-btn--primary' : ''), title, onclick: () => onMain() }, [ic ? icon(ic) : null, label]);
    const more = el('button', { type: 'button', class: 'gs-btn gs-split__more' + (primary ? ' gs-btn--primary' : ''), 'aria-haspopup': 'menu', title: moreTitle, 'aria-label': moreTitle, onclick: () => onMore(box) }, [icon('chevron')]);
    const box = el('div', { class: 'gs-split ' + cls }, [main, more]);
    return box;
  };
  const pdfBtn = split({ label: t('PDF'), ic: 'download', title: o.canAttachPdf ? t('Save a PDF of this page in the record') : t('Download a PDF of this page'), moreTitle: t('Other ways to make a PDF'),
    onMain: () => exportPdf(o.canAttachPdf ? 'attach' : 'download'), onMore: (a) => pdfMenu(a) });
  const saveBtn = split({ label: t('Save'), primary: true, cls: 'gs-ed__save', title: t('Save (Ctrl+S)'), moreTitle: t('Other ways to save'), onMain: () => save(defaultMode()), onMore: (a) => saveMenu(a) });
  const bar = el('div', { class: 'gs-lb__bar' }, [
    el('span', { class: 'gs-ed__title' }, [o.isNew ? t('New file') : t('Editing'), ' ', el('span', { class: 'gs-lb__name', text: f.name })]),
    status,
    el('div', { class: 'gs-lb__tools' }, [modeSeg, undoBtn, redoBtn, el('span', { class: 'gs-lb__sep' }), pdfBtn, saveBtn, el('span', { class: 'gs-lb__sep' }), barBtn('close', t('Close without saving (Esc)'), () => close())]),
  ]);
  const notes = [];
  if (converted) notes.push(t('This file was not UTF-8. It is shown as Windows text and will be saved as UTF-8.'));
  if (front) notes.push(t('The front matter at the top of the file is kept as it is.'));
  const note = el('div', { class: 'gs-te__note', hidden: !notes.length, text: notes.join(' ') });
  root.append(bar, note, el('div', { class: 'gs-te__body gs-md__body' }, [scroll, sourceHost, flashBox]));
  const release = trapFocus(root, null);

  // ---- the page (Crepe) ----
  try {
    crepe = lib.createEditor({ root: visualHost, defaultValue: body0, configs: crepeConfigs(o.images, o.images?.pick ? (ctx) => pickPicture(ctx) : null), onChange: () => scheduleStatus() });
    await crepe.create();
  } catch (e) {
    wait.textContent = t('The editor could not open this file: {why}', { why: String(e?.message || e) });
    setTimeout(() => { release(); root.remove(); }, 3000);
    return;
  }
  // What Crepe makes of the text as it stands: a file is "changed" only when it differs from this, so opening and closing never asks.
  baseline = crepe.getMarkdown();
  wait.hidden = true;

  const bodyNow = () => (mode === 'source' && view ? view.state.doc.toString() : crepe.getMarkdown());
  const textNow = () => { const b = bodyNow(); return front + (b && !b.endsWith('\n') ? b + '\n' : b); };
  const dirty = () => bodyNow() !== baseline;

  function showStatus() {
    const words = wordCount(bodyNow());
    status.textContent = tn(words, '{n} word', '{n} words') + (dirty() ? ' · ' + t('not saved') : '');
  }
  function scheduleStatus() { clearTimeout(statusTimer); statusTimer = setTimeout(showStatus, 250); }

  // ---- the Source tab (CodeMirror) ----
  async function ensureSource() {
    if (view) return;
    CM = await loadCM();
    view = new CM.EditorView({
      parent: sourceHost,
      state: CM.EditorState.create({
        doc: '',
        extensions: [
          CM.history(), CM.drawSelection(), CM.highlightActiveLine(), CM.highlightSelectionMatches(), CM.bracketMatching(), CM.search({ top: true }),
          CM.markdown(), CM.EditorView.lineWrapping,
          CM.keymap.of([...CM.defaultKeymap, ...CM.historyKeymap, ...CM.searchKeymap, CM.indentWithTab]),
          ...theme(CM),
          CM.EditorView.updateListener.of((u) => { if (u.docChanged) scheduleStatus(); }),
        ],
      }),
    });
  }
  let switching = false;
  async function setMode(next) {
    if (next === mode || switching) return;
    switching = true;
    try {
      if (next === 'source') {
        const md = crepe.getMarkdown();
        await ensureSource();
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: md } });
      } else {
        lib.setMarkdown(crepe, view.state.doc.toString());
        // the page may write the same text a little differently: that is not an edit
        if (view.state.doc.toString() === baseline || crepe.getMarkdown() === baseline) baseline = crepe.getMarkdown();
      }
      mode = next;
      syncMode();
    } catch (e) { flash(t('The editor could not switch: {why}', { why: String(e?.message || e) })); }
    switching = false;
  }
  function syncMode() {
    scroll.hidden = mode !== 'visual';
    sourceHost.hidden = mode !== 'source';
    for (const b of modeSeg.children) { const on = b.dataset.id === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    showStatus();
    if (mode === 'source') view.focus(); else visualHost.querySelector('.ProseMirror')?.focus();
  }

  // ---- saving ----
  const defaultMode = () => (o.isNew ? (o.canSave ? 'new' : 'download') : o.canSave ? 'replace' : o.canCopy ? 'copy' : 'download');
  const busyBox = (text) => { const b = el('div', { class: 'gs-ed__wait', role: 'status' }, [text]); root.append(b); return b; };
  async function save(how) {
    const blob = new Blob([toFileText(textNow(), dialect)], { type: mimeOf(f.ext || 'md') });
    const name = how === 'copy' ? `${baseOf(f.name)} (${t('edited')})${f.ext ? '.' + f.ext : ''}` : f.name;
    const busy = busyBox(t('Saving…'));
    try {
      const done = await o.onSave(blob, { mode: how, name, pause: (on) => { busy.hidden = on; } });
      busy.remove();
      if (done) { baseline = bodyNow(); close(true); }
    } catch (e) { busy.remove(); flash(t('Not saved: {why}', { why: String(e?.message || e) })); }
  }
  function saveMenu(anchor) {
    if (o.isNew) {
      openMenu(root, anchor || saveBtn, [
        [t('Save in the record'), () => save('new'), { disabled: !o.canSave, hint: o.canSave ? t('The file is added to the record') : t('You cannot add files here; download it') }],
        [t('Download'), () => save('download'), { hint: t('Only to your computer; the document stays as it is') }],
      ]);
      return;
    }
    openMenu(root, anchor || saveBtn, [
      [t('Save'), () => save('replace'), { disabled: !o.canSave, hint: o.canSave ? t('The edited file takes the original’s place') : t('You cannot change this file here; save a copy or download it') }],
      [t('Save as copy'), () => save('copy'), { disabled: !o.canCopy, hint: t('Next to the original, which stays as it is') }],
      [t('Download'), () => save('download'), { hint: t('Only to your computer; the document stays as it is') }],
    ]);
  }

  // ---- the PDF ----
  async function exportPdf(how) {
    const busy = busyBox(t('Making the PDF…'));
    try {
      const name = pdfNameOf(f.name);
      const blob = await markdownToPdf(textNow().slice(front.length), { title: baseOf(f.name), culture: o.culture, loadImage: o.images?.bytes });
      const done = await o.onExportPdf(blob, { mode: how, name, pause: (on) => { busy.hidden = on; } });
      if (done) {
        const base = how === 'download' ? t('The PDF “{name}” was downloaded.', { name }) : t('The PDF “{name}” was added to the record.', { name });
        flash(blob.missing ? `${base} ${tn(blob.missing, '{n} picture could not be read and is shown by its description.', '{n} pictures could not be read and are shown by their description.')}` : base);
      }
    } catch (e) { flash(t('The PDF could not be made: {why}', { why: String(e?.message || e) })); }
    busy.remove();
  }
  function pdfMenu(anchor) {
    openMenu(root, anchor || pdfBtn, [
      [t('Download the PDF'), () => exportPdf('download'), { hint: t('Only to your computer') }],
      [t('Save the PDF in the record…'), () => exportPdf('attach'), { disabled: !o.canAttachPdf, hint: o.canAttachPdf ? t('As a new file in an Attachments column of this record') : o.attachWhy || '' }],
    ]);
  }

  async function close(force = false) {
    if (closed) return;
    if (!force && dirty()) {
      const ok = await confirmBox(root, { title: t('Close without saving?'), body: t('Your changes to this file will be lost.'), ok: t('Close without saving'), danger: true });
      if (!ok) return;
    }
    closed = true;
    clearTimeout(statusTimer); clearTimeout(flashTimer);
    try { await crepe.destroy(); } catch { /* already gone */ }
    view?.destroy(); release(); root.remove();
  }
  // ---- pictures ----
  // A picture is a link in the text. One pasted or dropped as a file is sent to the record at once (o.images.upload) and
  // its link written where the cursor is; without a record to send it to, it is refused rather than left as a temporary address.
  function place({ src, alt = '' }, inSource) {
    if (inSource && view) { view.dispatch(view.state.replaceSelection(`![${alt}](${src})`)); view.focus(); }
    else lib.insertImage(crepe, { src, alt });
    scheduleStatus();
  }
  async function pickPicture(ctx) {
    if (ctx) lib.clearBlock(ctx);   // the "/…" typed to open the menu
    try { const r = await o.images.pick(); if (r) place(r, false); } catch (e) { flash(String(e?.message || e)); }
  }
  const takePictures = async (e) => {
    const files = [...((e.clipboardData || e.dataTransfer)?.files || [])].filter((x) => /^image\//.test(x.type));
    if (!files.length) return;
    e.preventDefault(); e.stopPropagation();
    if (!o.images?.upload) { flash(t('You cannot add pictures here; link one by its web address.')); return; }
    const inSource = !!e.target.closest?.('.cm-editor');
    for (const file of files) {
      try { const r = await o.images.upload(file); if (r) place(r, inSource); }
      catch (err) { flash(String(err?.message || err)); }
    }
  };
  root.addEventListener('paste', takePictures, true);
  root.addEventListener('drop', takePictures, true);
  // Escape closes, unless something inside used it first (a menu, Crepe's link box, CodeMirror's search panel).
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.target.closest('.cm-panels, .gs-dialog, .gs-menu, .milkdown [data-show="true"], .milkdown input')) { e.preventDefault(); close(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); save(defaultMode()); }
  });

  syncMode();
}
