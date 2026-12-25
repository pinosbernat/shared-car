// Serves out/ as any static host would, for the tests and for a look: http://localhost:4173
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const out = new URL('../out/', import.meta.url);
const types = {
	'.css': 'text/css',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.wasm': 'application/wasm',
	'.woff2': 'font/woff2',
};

createServer(async (request, response) => {
	// A URL cannot climb out of the folder: `new URL` resolves the dots before this.
	const { pathname } = new URL(request.url ?? '/', 'http://localhost');
	try {
		const file = new URL(pathname === '/' ? 'index.html' : pathname.slice(1), out);
		if (!file.href.startsWith(out.href)) throw new Error('outside');
		const body = await readFile(file);
		response.writeHead(200, {
			'content-type': types[extname(file.pathname)] ?? 'application/octet-stream',
		});
		response.end(body);
	} catch {
		response.writeHead(404).end();
	}
}).listen(4173, () => console.log('http://localhost:4173'));
