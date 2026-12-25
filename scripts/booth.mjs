// Runs after "vite build": writes booth/lasso-nine.html, which plays when double-clicked.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inline } from './inline.ts';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(`dist/${path}`, root), 'utf8');
const html = inline(read('index.html'), read);
mkdirSync(new URL('booth/', root), { recursive: true });
writeFileSync(new URL('booth/lasso-nine.html', root), html);
console.log(`booth/lasso-nine.html  ${(html.length / 1000).toFixed(1)} kB`);
