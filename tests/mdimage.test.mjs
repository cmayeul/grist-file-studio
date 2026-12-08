import assert from 'node:assert/strict';
import { attachmentLink, attachmentIdOf, isDataUrl, isWebUrl, pastedName, imageSources, svgSize } from '../src/model/mdimage.js';

let n = 0;
const ok = (name, fn) => { fn(); n++; };
const base = 'https://api.getgrist.com/o/docs/api/docs/3BmgC14bd8VP5PEsuj9Eri';

ok('link carries the cell it is in', () => {
  const l = attachmentLink(base + '/', { attId: 5, rowId: 12, colId: 'Photos', tableId: 'Documents_partages', name: 'a b.png' });
  assert.equal(l, `${base}/attachments/5/download?rowId=12&colId=Photos&tableId=Documents_partages&name=a%20b.png&maybeNew=1`);
});
ok('attachment id is read back, with or without the cell', () => {
  assert.equal(attachmentIdOf(attachmentLink(base, { attId: 7, rowId: 1, colId: 'C', tableId: 'T', name: 'x.png' })), 7);
  assert.equal(attachmentIdOf(`${base}/attachments/42/download`), 42);
  assert.equal(attachmentIdOf(`${base}/attachments/42/download?auth=abc`), 42);
});
ok('other addresses are not attachments', () => {
  assert.equal(attachmentIdOf('https://example.com/a.png'), null);
  assert.equal(attachmentIdOf('images/b.png'), null);
  assert.equal(attachmentIdOf(''), null);
});
ok('another document is not ours', () => {
  assert.equal(attachmentIdOf(`${base}/attachments/5/download`, base), 5);
  assert.equal(attachmentIdOf('https://api.getgrist.com/api/docs/OTHERDOC/attachments/5/download', base), null);
  assert.equal(attachmentIdOf('https://docs-1.getgrist.com/o/docs/api/docs/3BmgC14bd8VP5PEsuj9Eri/attachments/5/download', base), 5);
});
ok('kinds of address', () => {
  assert.ok(isDataUrl('data:image/png;base64,AAA'));
  assert.ok(!isDataUrl('data:text/plain,hi'));
  assert.ok(isWebUrl('http://a.b/c.png') && !isWebUrl('/a.png'));
});
ok('pasted names', () => {
  const d = new Date(2026, 11, 8, 12, 3, 9);
  assert.equal(pastedName({ name: 'image.png', type: 'image/png' }, d), 'Picture 2026-12-08 12-03-09.png');
  assert.equal(pastedName({ name: '', type: 'image/jpeg' }, d), 'Picture 2026-12-08 12-03-09.jpg');
  assert.equal(pastedName({ name: 'plan.webp', type: 'image/webp' }, d), 'plan.webp');
});
ok('sources from tokens', () => {
  const tokens = [{ type: 'paragraph', tokens: [{ type: 'image', href: 'a.png' }, { type: 'strong', tokens: [{ type: 'image', href: 'b.png' }] }, { type: 'image', href: 'a.png' }] },
    { type: 'list', items: [{ tokens: [{ type: 'text', tokens: [{ type: 'image', href: 'c.png' }] }] }] }];
  assert.deepEqual(imageSources(tokens), ['a.png', 'b.png', 'c.png']);
});
ok('svg size', () => {
  assert.deepEqual(svgSize('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="20"><rect/></svg>'), { w: 90, h: 20 });
  assert.deepEqual(svgSize('<svg width="30pt" height="15pt"></svg>'), { w: 40, h: 20 });
  assert.deepEqual(svgSize('<?xml version="1.0"?><svg viewBox="0 0 120 60" xmlns="x"></svg>'), { w: 120, h: 60 });
  assert.deepEqual(svgSize("<svg viewBox='0,0,50,25'></svg>"), { w: 50, h: 25 });
  assert.equal(svgSize('<svg width="100%"></svg>'), null);
  assert.equal(svgSize('not svg'), null);
});
console.log(`mdimage: ${n} checks passed`);
