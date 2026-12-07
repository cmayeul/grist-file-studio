// Builds vendor/crepe/crepe.mjs and crepe.css from scripts/crepe-entry.js: Milkdown's Crepe Markdown editor.
//   node scripts/build-crepe.mjs
// The output is committed, like pdf.js, so neither development nor the deploy needs this step.
import { build } from 'esbuild';
import fs from 'node:fs';
import { collect, check, banner, licenseText } from './licenses.mjs';

const DIR = 'vendor/crepe';
fs.mkdirSync(DIR, { recursive: true });
const result = await build({
  entryPoints: ['scripts/crepe-entry.js'],
  bundle: true,
  format: 'esm',
  minify: true,
  legalComments: 'none',
  target: ['es2020'],
  outfile: `${DIR}/crepe.mjs`,
  loader: { '.css': 'css', '.svg': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' },
  metafile: true,
  logLevel: 'warning',
});
// The theme's fonts are KaTeX's (LaTeX is not built in): drop the @font-face rules, 1.4 MB of data URLs nothing uses.
const css = fs.readFileSync(`${DIR}/crepe.css`, 'utf8').replace(/@font-face\s*\{[^}]*\}/g, '');
fs.writeFileSync(`${DIR}/crepe.css`, css);
const pkgs = collect(result.metafile);
check(pkgs);
fs.writeFileSync(`${DIR}/crepe.mjs`, banner('File Studio Markdown editor (Milkdown Crepe), bundled by scripts/build-crepe.mjs.', pkgs) + fs.readFileSync(`${DIR}/crepe.mjs`, 'utf8'));
fs.writeFileSync(`${DIR}/LICENSES.txt`, licenseText(pkgs));
const kb = (f) => Math.round(fs.statSync(`${DIR}/${f}`).size / 1024);
console.log('built', DIR, `crepe.mjs ${kb('crepe.mjs')} kB, crepe.css ${fs.existsSync(`${DIR}/crepe.css`) ? kb('crepe.css') : '-'} kB;`, pkgs.length, 'packages');
