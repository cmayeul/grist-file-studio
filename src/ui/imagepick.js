// Choose a picture to put in a Markdown file: one of the pictures of the record (shown as small pictures to click), or a
// file from the computer, which the caller saves into the record.

import { el } from '../core/util.js';
import { trapFocus } from './dialog.js';
import { t } from '../i18n/index.js';

/**
 * @param o {title, candidates: [{key, name, where, url: () => Promise<string>}], accept}
 * @returns Promise<{picked: candidate} | {file: File} | null>
 */
export function chooseImage(host, { title, candidates, accept = 'image/*' }) {
  return new Promise((resolve) => {
    const done = (v) => { release(); scrim.remove(); box.remove(); resolve(v); };
    const fromPc = el('input', { type: 'file', accept, hidden: true, onchange: (e) => { const file = e.target.files[0]; if (file) done({ file }); } });
    const grid = el('div', { class: 'gs-imgpick__grid', role: 'group', 'aria-label': title }, candidates.map((c) => {
      const img = el('img', { alt: '', loading: 'lazy' });
      c.url().then((u) => { img.src = u; }).catch(() => { img.replaceWith(el('span', { class: 'gs-imgpick__none', text: '?' })); });
      return el('button', { type: 'button', class: 'gs-imgpick__item', title: c.name, onclick: () => done({ picked: c }) }, [
        el('span', { class: 'gs-imgpick__thumb' }, [img]),
        el('span', { class: 'gs-imgpick__name', text: c.name }),
        c.where ? el('span', { class: 'gs-imgpick__where', text: c.where }) : null,
      ]);
    }));
    const scrim = el('div', { class: 'gs-scrim', onclick: () => done(null) });
    const box = el('div', { class: 'gs-dialog gs-dialog--wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gs-ip-t' }, [
      el('h2', { id: 'gs-ip-t', text: title }),
      candidates.length ? grid : el('p', { class: 'gs-places__none', text: t('There are no pictures in this record yet.') }),
      el('div', { class: 'gs-dialog__foot' }, [
        el('button', { type: 'button', class: 'gs-btn', text: t('From your computer…'), onclick: () => fromPc.click() }), fromPc,
        el('button', { type: 'button', class: 'gs-btn', text: t('Cancel'), onclick: () => done(null) }),
      ]),
    ]);
    host.append(scrim, box);
    const release = trapFocus(box, () => done(null));
    (box.querySelector('.gs-imgpick__item') || box.querySelector('button')).focus();
  });
}
