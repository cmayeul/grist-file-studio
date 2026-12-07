// Markdown files: what the editor sets aside before the visual editor sees the text, and the names of new files.
// Pure: tested in tests/mdfile.test.mjs.

export const isMarkdown = (ext) => /^(md|markdown)$/i.test(String(ext || '').replace(/^\./, ''));

/**
 * A YAML front matter block at the very start ("---", lines, "---") is metadata for static-site generators and note apps, not
 * text: the visual editor would show it as a rule and a paragraph and write it back changed. It is cut off here, kept as it is,
 * and put back in front of the text when the file is saved.
 * @returns {{front: string, body: string}} front is '' when there is none, and front + body is always the whole text
 */
export function splitFrontMatter(text) {
  const s = String(text ?? '');
  const m = /^---[ \t]*\n(?:[\s\S]*?\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(s);
  return m ? { front: m[0], body: s.slice(m[0].length) } : { front: '', body: s };
}

/** The text a new file starts with: its name as a title and a line to type on. */
export const starterText = (title) => {
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  return t ? `# ${t.replace(/^#+\s*/, '')}\n\n` : '';
};

/**
 * A name for a new file that no file in the record (or the document) has yet: "Note.md", then "Note 2.md", "Note 3.md".
 * @param base the name without its extension, @param taken names already there (compared without regard to case)
 */
export function uniqueName(base, ext, taken) {
  const have = new Set([...taken].map((n) => String(n).toLowerCase()));
  const dot = ext ? '.' + String(ext).replace(/^\./, '') : '';
  for (let i = 1; i < 1000; i++) {
    const name = `${base}${i > 1 ? ' ' + i : ''}${dot}`;
    if (!have.has(name.toLowerCase())) return name;
  }
  return `${base} ${Date.now()}${dot}`;
}

/** "Notes.md" -> "Notes.pdf"; a name without an extension gets one. */
export function pdfNameOf(name) {
  const s = String(name || '').trim() || 'Document';
  const dot = s.lastIndexOf('.');
  return (dot > 0 && /^[a-z0-9]{1,8}$/i.test(s.slice(dot + 1)) ? s.slice(0, dot) : s) + '.pdf';
}

/** Words in a text, for the status line: runs of letters and digits, so "don't" and "e-mail" count as one each. */
export function wordCount(text) {
  const m = String(text ?? '').match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu);
  return m ? m.length : 0;
}
