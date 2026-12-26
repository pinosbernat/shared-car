import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { Screen } from './screen';

const migrations = path.join(import.meta.dirname, '..', '..', 'supabase', 'migrations');
const files = readdirSync(migrations)
	.sort()
	.map((name) => readFileSync(path.join(migrations, name), 'utf8'));

test('the owner and the guest see the same log, and the stranger nothing', async ({ page }) => {
	const elsewhere: string[] = [];
	const problems: string[] = [];
	page.on('request', (request) => {
		if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(request.url()))
			elsewhere.push(request.url());
	});
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(message.text());
	});

	const screen = await new Screen(page).open();
	for (const who of ['ana', 'ben'] as const) {
		await expect(screen.log(who)).toHaveCount(5);
		await expect(screen.average(who)).toHaveText('6.5');
	}
	await expect(screen.log('cleo')).toHaveCount(0);
	await expect(screen.panel('cleo')).toContainText('No Golf here.');
	await expect(page.locator('.engine')).toHaveText(/^PostgreSQL \d+/);

	expect(elsewhere).toEqual([]);
	expect(problems).toEqual([]);
});

test('the migrations are the ones in the repository, and Postgres has their rules', async ({
	page,
}) => {
	const screen = await new Screen(page).open();
	expect(await page.locator('.files pre').allTextContents()).toEqual(files);

	const policies = files.join('\n').match(/^create policy \w+/gm)!;
	await screen.write(
		`select policyname from pg_policies where schemaname = 'public' order by policyname`,
	);
	await expect(screen.said).toHaveText(`SELECT ${policies.length}`);
	await expect(page.locator('.table tbody tr')).toHaveText(
		policies.map((one) => one.replace('create policy ', '')).sort(),
	);
});

test('the buttons know nothing: Ben gets the one to delete Ana’s, and Postgres says no', async ({
	page,
}) => {
	const screen = await new Screen(page).open();

	await screen
		.row('ben', 'golf-5')
		.getByRole('button', { name: /^Delete/ })
		.click();
	await expect(screen.word).toHaveText('Refused');
	await expect(screen.laws).toHaveAttribute('data-rule', 'fillups_update');
	await expect(screen.row('ana', 'golf-5')).not.toHaveClass('deleted');

	await screen
		.row('ben', 'golf-4')
		.getByRole('button', { name: /^Delete/ })
		.click();
	await expect(screen.word).toHaveText('Allowed');
	await expect(screen.row('ana', 'golf-4')).toHaveClass('deleted');

	await screen.row('ben', 'golf-5').getByRole('button', { name: 'Correct' }).click();
	await page.getByLabel('Litres on 16 Dec').fill('45.5');
	await screen.button('Save').click();
	await expect(screen.word).toHaveText('Allowed');
	await expect(screen.row('ana', 'golf-5')).toContainText('45.5 L');
});

test('Cleo gets in with a link, and out when Ana removes her', async ({ page }) => {
	const screen = await new Screen(page).open();
	await screen.be('ana');
	await screen.button('Make a link').click();
	await expect(screen.panel('ana')).toContainText('A link, good until');

	await screen.be('cleo');
	await screen.button('Open the link').click();
	await expect(screen.log('cleo')).toHaveCount(5);
	await screen.button('Delete the car').click();
	await expect(screen.word).toHaveText('Refused');

	await screen.be('ana');
	await screen.button('Remove Cleo').click();
	await expect(screen.log('cleo')).toHaveCount(0);

	await screen.button('Start over').click();
	await expect(screen.panel('ana')).not.toContainText('A link');
});

test('opening your own link twice is not an error, and once you are out it is a spent one', async ({
	page,
}) => {
	const screen = await new Screen(page).open();
	await screen.be('ana');
	await screen.button('Make a link').click();
	await expect(screen.panel('ana')).toContainText('A link, good until');

	await screen.be('cleo');
	await screen.button('Open the link').click();
	await expect(screen.log('cleo')).toHaveCount(5);
	// Something refused in between, so that the next answer cannot be taken for this one.
	await screen.button('Delete the car').click();
	await expect(screen.word).toHaveText('Refused');
	await screen.button('Open the link').click();
	await expect(screen.word).toHaveText('Done');
	await expect(screen.said).toHaveText('SELECT 1');
	await expect(screen.panel('ana')).toContainText('In the car: Ana, Ben, Cleo.');

	await screen.be('ana');
	await screen.button('Remove Cleo').click();
	await expect(screen.log('cleo')).toHaveCount(0);
	await screen.be('cleo');
	await screen.button('Open the link').click();
	await expect(screen.word).toHaveText('Refused');
	await expect(screen.said).toContainText('invite_used');
	await expect(screen.log('cleo')).toHaveCount(0);
});

test('whatever somebody writes gets an answer', async ({ page }) => {
	const screen = await new Screen(page).open();

	// Who you are, and the setting that lets a car change owner, however it is asked.
	for (const sql of [
		'reset role',
		`set app.handover = 'on'`,
		`do $$ begin execute 'reset role'; end $$`,
		`select set_config('role', 'postgres', true)`,
		`select * from ts_stat('select to_tsvector(set_' || 'config(''role'', ''postgres'', true))')`,
		`update pg_settings set setting = 'on' where name = 'app.handover'`,
		`update vehicles set "userId" = auth.uid() where id = 'golf' and set_config('app.handover', 'on', true) = 'on'`,
		`create function public.f() returns int language sql as 'select 1'`,
	]) {
		await screen.write(sql);
		await expect(screen.word, sql).toHaveText('Stopped by this page');
	}
	await screen.write("select current_user, current_setting('app.handover', true) as handover");
	await expect(page.locator('.table tbody tr')).toHaveText(['authenticated']);

	const answers: [sql: string, word: string, rule?: string][] = [
		[`select * from`, 'An error, not a rule'],
		[`select * from auth.users`, 'Refused'],
		// Ben gets the five of the Golf. The one of Ana's Panda is not his to know about.
		[`select id from fillups`, 'Not all of it', 'fillups_select'],
		[`select id from fillups where id = 'golf-1'`, 'Done'],
		[`select id from fillups where id = 'no such thing'`, 'No rows'],
		// The app deletes with a mark, so nobody has a real DELETE.
		[`delete from fillups where id = 'golf-5'`, 'Refused', 'grant'],
		[
			`with gone as (delete from fillups where id = 'golf-5' returning id) select * from gone`,
			'Refused',
			'grant',
		],
		[
			`merge into fillups f using (values ('golf-5')) v(id) on f.id = v.id when matched then delete`,
			'Refused',
			'grant',
		],
		// What the app really sends: an upsert.
		[
			`insert into fillups select * from fillups where id = 'golf-5' on conflict (id) do update set "deletedAt" = 5`,
			'Refused',
			'fillups_update',
		],
		[`update stations set "deletedAt" = 5 where id = 'ring-road'`, 'Refused', 'stations_update'],
		[`select public.hand_over_cars('a0000000-0000-4000-8000-000000000001')`, 'Refused', 'revoke'],
		[`select ';' as a; -- ; one more\nselect 2 as b`, 'Done'],
	];
	for (const [sql, word, rule] of answers) {
		await screen.write(sql);
		await expect(screen.word, sql).toHaveText(word);
		await expect(screen.laws, sql).toHaveCount(rule ? 1 : 0);
		if (rule) await expect(screen.laws, sql).toHaveAttribute('data-rule', rule);
	}
	// Nothing of all that left a mark.
	await expect(screen.average('ana')).toHaveText('6.5');
});

test('a stranger who asks the functions is told nothing', async ({ page }) => {
	const screen = await new Screen(page).open();
	await screen.be('cleo');
	await screen.write(`select name from public.people_in_car('golf')`);
	await expect(screen.word).toHaveText('It doesn’t say');
	await expect(screen.laws).toHaveAttribute('data-rule', 'people_in_car');

	await page.getByRole('button', { name: 'Take this rule out' }).click();
	await expect(page.locator('.table tbody tr')).toHaveText(['Ana', 'Ben']);
});

test('when one rule hides another, both can be taken out', async ({ page }) => {
	const screen = await new Screen(page).open();
	await screen.write(`update fillups set "vehicleId" = 'polo' where "vehicleId" = 'golf'`);
	await expect(screen.laws).toHaveAttribute('data-rule', 'keep_in_place');

	await page.getByRole('button', { name: 'Take this rule out' }).click();
	await expect(screen.word).toHaveText('Still refused');
	await expect(screen.laws).toHaveAttribute('data-rule', 'fillups_update');
	await expect(screen.lit()).toContainText(['can_use_station']);

	await screen.button('Take this one out as well').click();
	await expect(screen.word).toHaveText('It gets through');
	await expect(screen.log('ana')).toHaveCount(0);

	// The next one starts with every rule in its place.
	await screen.be('cleo');
	await expect(screen.log('ana')).toHaveCount(5);
	await screen.write(`select id from fillups`);
	await expect(screen.word).toHaveText('Nothing there');
});

test('it opens from its folder with a double click', async ({ page }) => {
	const file = path.join(import.meta.dirname, '..', 'out', 'index.html');
	const screen = await new Screen(page).open(pathToFileURL(file).href);
	await expect(screen.log('ana')).toHaveCount(5);
});

test.describe('on a phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

	test('one person at a time, nothing wider than the screen, and the answer comes into sight', async ({
		page,
	}) => {
		const screen = await new Screen(page).open();
		await expect(screen.log('ben').first()).toBeVisible();
		await expect(screen.log('ana').first()).toBeHidden();
		await expect(screen.panel('cleo').locator('.be')).toContainText('0 fill-ups');

		for (const id of ['own', 'sign', 'zero'] as const) {
			await screen.attempt('ben', id);
			await expect(screen.word).toBeInViewport();
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
		}

		// What is written comes after the answer, so neither it nor the keyboard covers it.
		await screen.write(`select id from fillups where id = 'golf-1'`);
		await expect(screen.word).toHaveText('Done');
		await expect(screen.word).toBeInViewport();
		await expect(page.locator('textarea')).not.toBeFocused();
		const top = async (what: string) => (await page.locator(what).boundingBox())!.y;
		expect(await top('.sql')).toBeGreaterThan(await top('.verdict'));

		await screen.attempt('ben', 'zero');
		await screen
			.row('ben', 'golf-5')
			.getByRole('button', { name: /^Delete/ })
			.click();
		await expect(screen.panel('ben').locator('.result')).toContainText('Refused. See why');
	});
});
