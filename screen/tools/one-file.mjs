// The whole page in one HTML file, for where there is no folder and nothing can be asked of the
// network: the styles, the letters, the code, the four migrations and Postgres, all inside.
// It has the same components as the other one and nothing of Next.js, which has no use for one page.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { texts } from '../content/texts.ts';
import { readSources } from '../lib/migrations.ts';
import { packEngine } from './pack-engine.mjs';

const here = new URL('../', import.meta.url);
const pglite = new URL('node_modules/@electric-sql/pglite/dist/', here);

const { outputFiles } = await build({
	stdin: {
		contents: `
			import { createRoot } from 'react-dom/client';
			import { Page } from './components/page';
			import './app/page.css';
			createRoot(document.getElementById('page')).render(<Page sources={SOURCES} />);`,
		loader: 'tsx',
		resolveDir: 'components/..',
	},
	bundle: true,
	minify: true,
	write: false,
	outdir: 'dist',
	format: 'iife',
	target: 'es2023',
	jsx: 'automatic',
	loader: { '.woff2': 'dataurl' },
	define: {
		SOURCES: JSON.stringify(await readSources()),
		'process.env.NODE_ENV': '"production"',
		// PGlite works out from here where its files are. It is given them instead.
		'import.meta.url': '"http://localhost/"',
	},
	// Only for when PGlite runs in Node.
	external: ['node:*', 'fs', 'fs/promises', 'stream', 'stream/promises', 'util', 'zlib'],
});
const [css, js] = ['.css', '.js'].map(
	(end) => outputFiles.find((one) => one.path.endsWith(end)).text,
);
const engine = await packEngine({
	pglite: new URL('pglite.wasm', pglite),
	initdb: new URL('initdb.wasm', pglite),
	data: new URL('pglite.data', pglite),
});

const script = (code) => `<script>${code.replaceAll('</script', '<\\/script')}</script>`;
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${texts.title}</title>
<meta name="description" content="${texts.description}">
<style>${css}</style>
</head>
<body>
<div id="page"><noscript>${texts.engine.noScript}</noscript></div>
${script(engine)}
${script(js)}
</body>
</html>
`;
await mkdir(new URL('dist/', here), { recursive: true });
await writeFile(new URL('dist/shared-car.html', here), html);
console.log(`dist/shared-car.html, ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB`);
