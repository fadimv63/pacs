// Tiny build: bundles src/ with esbuild into dist/ (works on Cloudflare Pages: `npm run build`, output dir `dist`).
// Reads SUPABASE_URL, SUPABASE_ANON_KEY and STAFF_EMAIL from the environment (Cloudflare Pages build variables).
// `--stubs` is for offline testing only: swaps framer-motion and supabase-js for tiny local stand-ins.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const stubs = process.argv.includes('--stubs');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const result = await build({
  entryPoints: { app: 'src/main.tsx' },
  bundle: true,
  minify: !stubs,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  outdir: 'dist',
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.SUPABASE_URL': JSON.stringify(process.env.SUPABASE_URL ?? ''),
    'process.env.SUPABASE_ANON_KEY': JSON.stringify(process.env.SUPABASE_ANON_KEY ?? ''),
    'process.env.STAFF_EMAIL': JSON.stringify(process.env.STAFF_EMAIL ?? ''),
  },
  alias: stubs
    ? { 'framer-motion': './test/stubs/framer-motion.tsx', '@supabase/supabase-js': './test/stubs/supabase.ts' }
    : {},
  loader: { '.png': 'file', '.webp': 'file', '.svg': 'file' },
  legalComments: 'none',
  write: true,
  logLevel: 'info',
});
if (result.errors.length) process.exit(1);

if (existsSync('public')) cpSync('public', 'dist', { recursive: true });

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#140f0c" />
<meta name="robots" content="noindex" />
<title>CRUMB · Jar Cakes</title>
<link rel="stylesheet" href="/app.css" />
</head>
<body>
<div id="root"></div>
<script type="module" src="/app.js"></script>
</body>
</html>`;
writeFileSync('dist/index.html', html);
