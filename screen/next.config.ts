import type { NextConfig } from 'next';

const config: NextConfig = {
	output: 'export',
	// Relative, so the page also opens from a folder with a double click.
	assetPrefix: '.',
	// This folder has its own packages; the ones of the repository are for its tests.
	turbopack: { root: import.meta.dirname },
};

export default config;
