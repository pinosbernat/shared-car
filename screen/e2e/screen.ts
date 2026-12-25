import { expect, type Locator, type Page } from '@playwright/test';
import type { AttemptId } from '../content/texts';
import type { Viewer } from '../lib/people';

/** The page as somebody uses it. */
export class Screen {
	readonly word: Locator;
	readonly said: Locator;
	readonly then: Locator;
	readonly laws: Locator;
	readonly page: Page;

	constructor(page: Page) {
		this.page = page;
		this.word = page.locator('.word');
		this.said = page.locator('.answer > .said');
		this.then = page.locator('.then');
		this.laws = page.locator('.law');
	}

	/** Ready means that Postgres has started and answered once. */
	async open(url = '/'): Promise<this> {
		await this.page.goto(url);
		await expect(this.word).toHaveText('Refused', { timeout: 60_000 });
		return this;
	}

	panel = (who: Viewer) => this.page.locator(`.panel.${who}`);
	log = (who: Viewer) => this.panel(who).locator('.log li');
	row = (who: Viewer, id: string) => this.panel(who).locator(`[data-id="${id}"]`);
	average = (who: Viewer) => this.panel(who).locator('.average b');
	lit = () => this.page.locator('.law li[data-lit="true"]');
	button = (name: string) => this.page.getByRole('button', { name, exact: true });

	async be(who: Viewer): Promise<void> {
		await this.panel(who).locator('.be').click();
		await expect(this.panel(who)).toHaveAttribute('data-active', 'true');
	}

	async attempt(who: Viewer, id: AttemptId): Promise<void> {
		await this.be(who);
		await this.page.locator(`[data-attempt="${id}"]`).click();
		await expect(this.page.locator(`[data-attempt="${id}"]`)).toHaveAttribute(
			'aria-pressed',
			'true',
		);
	}

	async write(sql: string): Promise<void> {
		await this.page.getByLabel('SQL to send').fill(sql);
		await this.button('Send').click();
	}
}
