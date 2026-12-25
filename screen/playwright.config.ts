import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '*.e2e.ts',
	// Each page starts a Postgres, so one at a time.
	workers: 1,
	forbidOnly: !!process.env['CI'],
	reporter: 'list',
	use: {
		baseURL: 'http://localhost:4173',
		channel: 'chrome',
		viewport: { width: 1440, height: 900 },
	},
	webServer: { command: 'node tools/serve.mjs', url: 'http://localhost:4173' },
});
