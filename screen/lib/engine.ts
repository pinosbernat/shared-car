import type { PGlite } from '@electric-sql/pglite';

type Part = 'pglite' | 'initdb' | 'data';
declare global {
	var packedEngine: Record<Part, string> | undefined;
}

/** Postgres, compiled to WebAssembly. About 6 MB the first time. */
export async function startPostgres(): Promise<PGlite> {
	const { PGlite } = await import('@electric-sql/pglite');
	// tools/one-file.mjs leaves it packed inside the page. Opened with a double click, the page cannot
	// fetch the files next to it, but it can run them: tools/double-click.mjs packs them in a script.
	if (!globalThis.packedEngine) {
		if (location.protocol !== 'file:') return PGlite.create();
		await run('./engine.js');
	}
	const [pglite, initdb, data] = await Promise.all(
		(['pglite', 'initdb', 'data'] as const).map(unpack),
	);
	const wasm = { headers: { 'content-type': 'application/wasm' } };
	return PGlite.create({
		pgliteWasmModule: await WebAssembly.compileStreaming(new Response(pglite, wasm)),
		initdbWasmModule: await WebAssembly.compileStreaming(new Response(initdb, wasm)),
		fsBundle: data!,
	});
}

const run = (src: string) =>
	new Promise((loaded, failed) => {
		const script = document.createElement('script');
		script.src = src;
		script.onload = loaded;
		script.onerror = failed;
		document.head.append(script);
	});

async function unpack(part: Part): Promise<Blob> {
	const packed = Uint8Array.from(atob(globalThis.packedEngine![part]), (one) => one.charCodeAt(0));
	const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
	return new Response(stream).blob();
}
