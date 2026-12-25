// A page opened from a folder may not fetch, so for that case the engine also goes in a script.
// Nobody who opens the page from a server downloads it.
import { readdir, writeFile } from 'node:fs/promises';
import { packEngine } from './pack-engine.mjs';

const out = new URL('../out/', import.meta.url);
const media = new URL('_next/static/media/', out);
const names = await readdir(media);
const file = (pattern) => {
	const name = names.find((one) => pattern.test(one));
	if (!name) throw new Error(`The build has nothing like ${pattern}`);
	return new URL(name, media);
};

const script = await packEngine({
	pglite: file(/^pglite\..*wasm$/),
	initdb: file(/^initdb\..*wasm$/),
	data: file(/^pglite\..*data$/),
});
await writeFile(new URL('engine.js', out), script);
console.log(
	`engine.js, ${(script.length / 1e6).toFixed(1)} MB, only for opening out/index.html with a double click`,
);
