import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const html = readFileSync(path.join(import.meta.dirname, '..', 'dist', 'shared-car.html'), 'utf8');

/**
 * The page inside somebody else's: a frame with no permissions but running scripts, so without an
 * origin or anywhere to store anything, and a policy that lets nothing in from the network.
 */
async function framed(page: Page, scripts: string) {
	const asked: string[] = [];
	await page.route('**/*', (route) => {
		const url = route.request().url();
		if (url === 'http://private.test/') {
			const body =
				'<iframe sandbox="allow-scripts" src="/page.html" style="width:100%;height:95vh">';
			return route.fulfill({ contentType: 'text/html', body });
		}
		if (url === 'http://private.test/page.html') {
			const policy = `default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; font-src data:; img-src data:`;
			return route.fulfill({
				contentType: 'text/html',
				headers: { 'content-security-policy': policy },
				body: html,
			});
		}
		asked.push(url);
		return route.abort();
	});
	await page.goto('http://private.test/');
	return { frame: page.frameLocator('iframe'), asked };
}

test('the one-file version runs in a frame with no permissions and no network', async ({
	page,
}) => {
	// The first answer may take a minute on a slow runner, and the whole test has to fit it.
	test.setTimeout(120_000);
	const { frame, asked } = await framed(page, `'unsafe-inline' 'wasm-unsafe-eval'`);
	await expect(frame.locator('.word')).toHaveText('Refused', { timeout: 60_000 });
	await expect(frame.locator('.panel.ana .log li')).toHaveCount(5);

	await frame.getByRole('button', { name: 'Take this rule out' }).click();
	await expect(frame.locator('.word')).toHaveText('It gets through');
	await expect(frame.locator('.panel.ana .log li')).toHaveCount(0);

	// It was really alone.
	const inside = page.frames()[1]!;
	expect(await inside.evaluate(() => self.origin)).toBe('null');
	const storage = inside.evaluate(() => localStorage.length);
	await expect(storage).rejects.toThrow(/sandboxed/);
	expect(asked.filter((url) => !url.endsWith('favicon.ico'))).toEqual([]);
});

test('where WebAssembly is not allowed, it says so', async ({ page }) => {
	const { frame } = await framed(page, `'unsafe-inline'`);
	await expect(frame.locator('.engine')).toContainText('allowed to run WebAssembly', {
		timeout: 60_000,
	});
});
