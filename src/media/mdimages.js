// Showing a picture of a Markdown file whose link is an attachment of this document: the bare address needs a Grist session
// the widget's frame does not have, so the attachment is read with the widget's own token and shown from memory.

import { attachmentIdOf } from '../model/mdimage.js';

/** @param source {attachmentBase(), blob(file)} @returns async (address) => the address to show the picture at (the same one when it is not ours) */
export function makeDisplay(source) {
  const shown = new Map();   // attachment id -> object URL
  return async (src) => {
    const id = attachmentIdOf(src, await source.attachmentBase?.().catch(() => null));
    if (id == null) return src;
    if (!shown.has(id)) {
      const blob = await source.blob({ attId: id, name: '' }).catch(() => null);
      if (!blob) return src;
      shown.set(id, URL.createObjectURL(blob));
    }
    return shown.get(id);
  };
}
