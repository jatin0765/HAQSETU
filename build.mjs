// Local single-file build (esbuild only): node build.mjs  ->  index.html (the whole app in one file)
// Needs: esbuild, react, react-dom resolvable (npm i esbuild react react-dom).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
// D1 measured speech results, embedded only if tools/speech_eval/results.json exists (written by score.mjs --save).
import { existsSync as __exists, readFileSync as __read } from 'node:fs';
const __res = new URL('./tools/speech_eval/results.json', import.meta.url);
const speechResults = __exists(__res) ? JSON.stringify(__read(__res, 'utf8')) : 'null';
const r = await build({
    entryPoints: [path.join(root, 'src/main.tsx')],
    bundle: true, minify: true, write: false, format: 'iife', target: 'es2020',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', __SPEECH_RESULTS__: speechResults },
    alias: { '@root': path.join(root, 'src') },
    nodePaths: [process.env.NODE_PATH || ''].filter(Boolean),
    legalComments: 'none', logLevel: 'error',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8')
    .replace('<script type="module" src="/src/main.tsx"></script>', () => `<script>${js}</script>`);
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
