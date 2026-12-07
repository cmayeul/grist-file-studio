// Builds vendor/pdfmake/pdfmake.mjs from scripts/pdfmake-entry.js: pdfmake plus its Roboto fonts.
//   node scripts/build-pdfmake.mjs
import { build } from 'esbuild';
import fs from 'node:fs';
import { collect, check, banner, licenseText } from './licenses.mjs';

const DIR = 'vendor/pdfmake';
fs.mkdirSync(DIR, { recursive: true });
const result = await build({
  entryPoints: ['scripts/pdfmake-entry.js'],
  bundle: true,
  format: 'esm',
  minify: true,
  legalComments: 'none',
  target: ['es2020'],
  outfile: `${DIR}/pdfmake.mjs`,
  metafile: true,
  logLevel: 'warning',
});
// build/pdfmake.js is pdfmake's own prebuilt bundle, so esbuild sees one package. What is inside it is pdfmake's
// dependency tree, walked here so that every licence is listed.
const seen = new Map();   // pdfmake's tree, and marked
(function walk(name) {
  if (seen.has(name) || !fs.existsSync(`node_modules/${name}/package.json`)) return;
  seen.set(name, true);
  const json = JSON.parse(fs.readFileSync(`node_modules/${name}/package.json`, 'utf8'));
  for (const d of Object.keys(json.dependencies || {})) walk(d);
})('pdfmake'); seen.set('marked', true);
const pkgs = collect({ inputs: Object.fromEntries([...seen.keys()].map((n) => [`node_modules/${n}/x.js`, {}])) });
check(pkgs);
// Roboto (the fonts inside vfs_fonts.js) is Apache-2.0 and is not a package of its own.
const extra = '\n\nRoboto fonts (inside pdfmake/build/vfs_fonts.js) — Apache-2.0\n' + '='.repeat(40) + '\nCopyright Google. Licensed under the Apache License, Version 2.0; the full text is in vendor/LICENSE-Apache-2.0.txt.\n';
fs.writeFileSync(`${DIR}/pdfmake.mjs`, banner('File Studio PDF export (pdfmake + Roboto), bundled by scripts/build-pdfmake.mjs.', pkgs) + fs.readFileSync(`${DIR}/pdfmake.mjs`, 'utf8'));
fs.writeFileSync(`${DIR}/LICENSES.txt`, licenseText(pkgs) + extra);
console.log('built', DIR, `pdfmake.mjs ${Math.round(fs.statSync(`${DIR}/pdfmake.mjs`).size / 1024)} kB;`, pkgs.length, 'packages');
