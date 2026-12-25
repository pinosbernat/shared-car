import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

/** The three files of Postgres as one script, for when they cannot be fetched. See lib/engine.ts. */
export async function packEngine(files) {
	const packed = {};
	for (const [part, file] of Object.entries(files)) {
		packed[part] = gzipSync(await readFile(file), { level: 9 }).toString('base64');
	}
	return `globalThis.packedEngine = ${JSON.stringify(packed)};\n`;
}
