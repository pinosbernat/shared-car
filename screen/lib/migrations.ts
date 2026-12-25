import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export interface SqlFile {
	name: string;
	text: string;
}

export interface Sources {
	/** The part of Supabase the migrations lean on. The same file the tests use. */
	stub: string;
	migrations: SqlFile[];
	/** What this page adds, and why: see the file. */
	console: string;
}

/**
 * Read while the page is built, from where they live. There is no copy of them in this folder, so
 * what runs in the browser cannot fall behind what the tests check.
 */
export async function readSources(): Promise<Sources> {
	const repository = path.join(process.cwd(), '..');
	const folder = path.join(repository, 'supabase', 'migrations');
	const names = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();

	return {
		stub: await readFile(path.join(repository, 'tests', 'support', 'supabase-stub.sql'), 'utf8'),
		migrations: await Promise.all(
			names.map(async (name) => ({ name, text: await readFile(path.join(folder, name), 'utf8') })),
		),
		console: await readFile(path.join(process.cwd(), 'lib', 'console.sql'), 'utf8'),
	};
}
