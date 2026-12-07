// Shared by the vendor build scripts: lists every npm package that ended up in an esbuild bundle (from its
// metafile), checks each licence is a permissive one, and returns the banner and the LICENSES.txt text.
import fs from 'node:fs';

const OK = /^(MIT|ISC|0BSD|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|MIT-0|Unlicense|CC0-1\.0|BlueOak-1\.0\.0|Python-2\.0)$/;

export function collect(metafile) {
  const bundled = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    const m = /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(input.split('\\').join('/'));
    if (m) bundled.add(m[1]);
  }
  return [...bundled].sort().map((name) => {
    const dir = `node_modules/${name}`;
    const json = JSON.parse(fs.readFileSync(`${dir}/package.json`, 'utf8'));
    const lic = typeof json.license === 'string' ? json.license : json.license?.type || (json.licenses || []).map((l) => l.type).join(' OR ');
    const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.md|\.txt)?$/i.test(f));
    return { name, version: json.version, license: lic, text: file ? fs.readFileSync(`${dir}/${file}`, 'utf8').trim() : null };
  });
}

export function check(pkgs) {
  // "(MPL-2.0 OR Apache-2.0)": a dual licence is fine when one of the alternatives is permissive (DOMPurify: Apache-2.0)
  const fine = (lic) => String(lic || '').replace(/[()]/g, '').split(/\s+OR\s+/).some((x) => OK.test(x.trim()));
  const bad = pkgs.filter((p) => !fine(p.license));
  if (bad.length) throw new Error('check these licences by hand: ' + bad.map((p) => `${p.name} (${p.license})`).join(', '));
}

export const banner = (title, pkgs) => `/* ${title}\n${pkgs.map((p) => ` * ${p.name} ${p.version} (${p.license})`).join('\n')}\n * Licence texts: LICENSES.txt next to this file.\n */\n`;
export const licenseText = (pkgs) => pkgs.map((p) => `${p.name} ${p.version} — ${p.license}\n${'='.repeat(40)}\n\n${p.text || '(no licence file in the package; licence field: ' + p.license + ')'}\n`).join('\n\n');
