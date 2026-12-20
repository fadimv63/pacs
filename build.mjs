// Tiny build: bundles src/ with esbuild into dist/ (works on Cloudflare Pages: `npm run build`, output dir `dist`).
// `npm run build -- --inline` also writes dist/crumb.single.html (everything in one file).
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const inline = process.argv.includes('--inline');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const result = await build({
  entryPoints: { app: 'src/main.tsx' },
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  outdir: 'dist',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.png': 'file', '.webp': 'file', '.svg': 'file' },
  legalComments: 'none',
  write: true,
  logLevel: 'info',
});
if (result.errors.length) process.exit(1);

if (existsSync('public')) cpSync('public', 'dist', { recursive: true });

const shell = (head, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#140f0c" />
<title>CRUMB · Jar Cakes</title>
<meta name="claude:search" content="Proof of concept for a jar cake stall. A swipeable flavor showcase with a customizer, a cream menu grid, plus a counter POS for taking orders and a collection screen for handing them over. Dark chocolate, caramel biscuit and strawberry themes. Similar to a drink-shop landing page with a point-of-sale tool." />
${head}
</head>
<body>
<div id="root"></div>
${body}
</body>
</html>`;

writeFileSync(
  'dist/index.html',
  shell('<link rel="stylesheet" href="app.css" />', '<script type="module" src="app.js"></script>'),
);

if (inline) {
  const css = readFileSync('dist/app.css', 'utf8');
  const js = readFileSync('dist/app.js', 'utf8').replace(/<\/script/gi, '<\\/script');
  writeFileSync('dist/crumb.single.html', shell(`<style>${css}</style>`, `<script type="module">${js}</script>`));
}
