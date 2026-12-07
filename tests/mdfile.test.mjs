// Markdown files: the front matter set aside, names of new files, the PDF's name, the word count.

import { isMarkdown, splitFrontMatter, starterText, uniqueName, pdfNameOf, wordCount } from '../src/model/mdfile.js';

let pass = 0, fail = 0;
const eq = (n, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else { fail++; console.log(`  FAIL ${n}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); } };

eq('md and markdown, any case, with or without the dot', ['md', 'MD', '.markdown', 'txt', '', null].map(isMarkdown), [true, true, true, false, false, false]);

const fm = '---\ntitle: Note\ntags: [a, b]\n---\n# Hello\n';
eq('front matter is cut off and kept', splitFrontMatter(fm), { front: '---\ntitle: Note\ntags: [a, b]\n---\n', body: '# Hello\n' });
eq('front + body is the whole text', (({ front, body }) => front + body)(splitFrontMatter(fm)), fm);
eq('no front matter', splitFrontMatter('# Hello\n'), { front: '', body: '# Hello\n' });
eq('a rule in the middle is not front matter', splitFrontMatter('Intro\n\n---\n\ntext\n'), { front: '', body: 'Intro\n\n---\n\ntext\n' });
eq('a rule at the top with no closing one is not front matter', splitFrontMatter('---\nno end here\n'), { front: '', body: '---\nno end here\n' });
eq('empty front matter', splitFrontMatter('---\n---\nBody'), { front: '---\n---\n', body: 'Body' });
eq('front matter closed by three dots', splitFrontMatter('---\na: 1\n...\nBody'), { front: '---\na: 1\n...\n', body: 'Body' });
eq('front matter alone', splitFrontMatter('---\na: 1\n---'), { front: '---\na: 1\n---', body: '' });
eq('nothing', splitFrontMatter(''), { front: '', body: '' });

eq('starter text', starterText('Compte rendu'), '# Compte rendu\n\n');
eq('starter text keeps a title from doubling its #', starterText('# Already'), '# Already\n\n');
eq('no title, no text', starterText('  '), '');

eq('first free name', uniqueName('Note', 'md', []), 'Note.md');
eq('next free name', uniqueName('Note', 'md', ['Note.md', 'note 2.MD']), 'Note 3.md');
eq('other names do not matter', uniqueName('Note', 'md', ['Other.md']), 'Note.md');
eq('no extension', uniqueName('Note', '', ['Note']), 'Note 2');

eq('pdf name', [pdfNameOf('Notes.md'), pdfNameOf('a.b.markdown'), pdfNameOf('README'), pdfNameOf(''), pdfNameOf('v1.2 plan')], ['Notes.pdf', 'a.b.pdf', 'README.pdf', 'Document.pdf', 'v1.2 plan.pdf']);

eq('words', [wordCount(''), wordCount('# Title\n\nTwo words.'), wordCount("don't e-mail"), wordCount('Réunion à 15h : décisions'), wordCount('**bold** `code`')], [0, 3, 2, 4, 2]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
