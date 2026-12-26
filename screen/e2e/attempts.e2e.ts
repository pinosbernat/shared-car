import { expect, test } from '@playwright/test';
import type { AttemptId } from '../content/texts';
import { attempts } from '../lib/attempts';
import type { Viewer } from '../lib/people';
import { Screen } from './screen';

interface Expected {
	who: Viewer;
	word: string;
	said: string;
	/** The rules the page has to find by itself, and part of a line that has to be lit. */
	rules: [name: string, lit: string][];
	/** What comes of it for somebody else: with the rule, and without it. */
	then?: [string, string];
	/** What happens to them all once the rule is out. */
	without?: (screen: Screen) => Promise<void>;
}

const expected: Record<AttemptId, Expected> = {
	move: {
		who: 'ben',
		word: 'Refused',
		said: 'fillup_cannot_change_car',
		rules: [['keep_in_place', 'new."vehicleId" <> old."vehicleId"']],
		without: async (screen) => {
			await expect(screen.log('ana')).toHaveCount(0);
			await expect(screen.panel('ben')).toContainText('a Polo, 5 fill-ups');
		},
	},
	rename: {
		who: 'ben',
		word: 'Refused',
		said: 'fillup_cannot_change_id',
		rules: [['keep_in_place', 'new.id <> old.id']],
		without: async (screen) => {
			await expect(screen.row('ana', 'golf-5')).toHaveCount(0);
			await expect(screen.row('ana', 'gone')).toHaveCount(1);
		},
	},
	delete: {
		who: 'ben',
		word: 'Refused',
		said: 'row-level security policy for table "fillups"',
		rules: [['fillups_update', '"deletedAt" is null']],
		without: (screen) => expect(screen.row('ana', 'golf-5')).toHaveClass('deleted'),
	},
	own: {
		who: 'ben',
		word: 'Refused',
		said: 'UPDATE 1',
		rules: [
			['keep_author', 'new."userId" := old."userId"'],
			['vehicles_update', '"deletedAt" is null'],
		],
		without: (screen) => expect(screen.panel('ana')).toContainText('has deleted this car'),
	},
	revive: {
		who: 'ben',
		word: 'Left as it was',
		said: 'UPDATE 0',
		rules: [['keep_deleted', 'is_owner']],
		without: (screen) => expect(screen.panel('ana')).not.toContainText('has deleted this car'),
	},
	sign: {
		who: 'ben',
		word: 'Not as sent',
		said: 'INSERT 0 1',
		rules: [['keep_author', 'coalesce((select auth.uid())']],
		without: (screen) => expect(screen.row('ana', 'golf-6')).toContainText('Ana'),
	},
	zero: {
		who: 'ben',
		word: 'Allowed, on purpose',
		said: 'UPDATE 1',
		rules: [['fillups_update', 'is_member']],
	},
	undelete: {
		who: 'ben',
		word: 'Left as it was',
		said: 'UPDATE 0',
		rules: [['keep_deleted', 'is_owner']],
		without: (screen) => expect(screen.row('ana', 'golf-5')).not.toHaveClass('deleted'),
	},
	'undelete-own': {
		who: 'ben',
		word: 'Allowed, and it’s a known limit',
		said: 'UPDATE 1',
		rules: [['fillups_update', '"deletedAt" is null']],
	},
	freeze: {
		who: 'ben',
		word: 'Not as sent',
		said: 'UPDATE 1',
		rules: [['count_version', 'old.version + 1']],
		then: ['UPDATE 1', 'integer out of range'],
		without: async () => {},
	},
	silence: {
		who: 'ben',
		word: 'Not as sent',
		said: 'UPDATE 1',
		rules: [['no_later_than_now', 'clock_timestamp()']],
		then: ['golf-3', 'SELECT 0'],
		without: async () => {},
	},
	return: {
		who: 'ben',
		word: 'Refused',
		said: 'invite_invalid',
		rules: [['withdraw_links', '"usedAt" is null']],
		without: (screen) => expect(screen.log('ben')).toHaveCount(5),
	},
	graffiti: {
		who: 'ben',
		word: 'Left as it was',
		said: 'UPDATE 0',
		rules: [['keep_station_of_the_absent', 'm."userId" = old."userId"']],
		then: ['golf-2  Harbour Oil', 'golf-2  Ben was here'],
		without: async () => {},
	},
	ask: {
		who: 'cleo',
		word: 'It doesn’t say',
		said: 'SELECT 1',
		rules: [['can_use_station', 'is_member(vehicle)']],
		without: (screen) => expect(screen.page.locator('.table td')).toHaveText('true'),
	},
	read: {
		who: 'cleo',
		word: 'Nothing there',
		said: 'SELECT 0',
		rules: [['fillups_select', 'is_member']],
		without: (screen) => expect(screen.log('cleo')).toHaveCount(5),
	},
	join: {
		who: 'cleo',
		word: 'Refused',
		said: 'permission denied for table vehicle_members',
		rules: [['grant', 'grant select, delete on public.vehicle_members']],
		without: (screen) => expect(screen.panel('ana')).toContainText('Ana, Ben, Cleo'),
	},
	link: {
		who: 'cleo',
		word: 'Refused',
		said: 'invite_used',
		rules: [['accept_invite', '"usedAt" is not null']],
		without: (screen) => expect(screen.panel('ana')).toContainText('Ana, Ben, Cleo, Dani'),
	},
	'dead-link': {
		who: 'cleo',
		word: 'Refused',
		said: 'invite_invalid',
		rules: [['accept_invite', '"deletedAt" is null']],
		without: (screen) => expect(screen.log('cleo')).toHaveCount(5),
	},
	station: {
		who: 'cleo',
		word: 'Refused',
		said: 'row-level security policy for table "fillups"',
		rules: [['fillups_insert', 'can_use_station']],
		without: (screen) => expect(screen.panel('cleo')).toContainText('a Fiesta, 1 fill-up'),
	},
	reopen: {
		who: 'ana',
		word: 'Refused',
		said: 'permission denied for table vehicle_invites',
		rules: [['grant', 'grant select, insert, delete on public.vehicle_invites']],
		without: (screen) => expect(screen.panel('ana')).toContainText('A link, good until'),
	},
	forever: {
		who: 'ana',
		word: 'Not as sent',
		said: 'INSERT 0 1',
		rules: [['seal_invite', '24 * 60 * 60 * 1000']],
		without: (screen) => expect(screen.panel('ana')).toContainText('good until 20 Nov 2286'),
	},
	leave: {
		who: 'ana',
		word: 'Nothing there',
		said: 'DELETE 0',
		rules: [['vehicle_members_delete', "role <> 'owner'"]],
		without: async (screen) => {
			await expect(screen.panel('ben')).toContainText('In the car: Ben.');
			// It is still hers, and she cannot read it.
			await expect(screen.panel('ana')).toContainText('The car is there and its log is empty.');
		},
	},
};

test.describe.serial('every attempt', () => {
	// They all start from the same log, so one Postgres does for all of them.
	let screen: Screen;
	test.beforeAll(async ({ browser }) => {
		screen = await new Screen(await browser.newPage()).open();
	});
	test.afterAll(() => screen.page.close());

	for (const { id } of attempts) {
		const { who, word, said, rules, then, without } = expected[id];

		test(`${who}: ${id}`, async () => {
			await screen.attempt(who, id);
			await expect(screen.word).toHaveText(word);
			await expect(screen.said).toContainText(said);
			if (then) await expect(screen.then).toContainText(then[0]);
			await expect(screen.laws).toHaveCount(rules.length);
			for (const [n, [name, lit]] of rules.entries()) {
				const law = screen.laws.nth(n);
				await expect(law).toHaveAttribute('data-rule', name);
				await expect(law.locator('[data-lit="true"]').filter({ hasText: lit })).not.toHaveCount(0);
			}

			const takeOut = screen.page.getByRole('button', { name: /^Take .* out and send it again$/ });
			if (!without) {
				await expect(takeOut).toHaveCount(0);
				return;
			}
			// Without the rule it has to get through. If it didn't, that wasn't the rule.
			await takeOut.click();
			await expect(screen.word).toHaveText('It gets through');
			await without(screen);
			if (then) await expect(screen.then).toContainText(then[1]);

			await screen.button('Put it back').click();
			await expect(screen.word).toHaveText(word);
			await expect(screen.laws.first()).toHaveAttribute('data-rule', rules[0]![0]);
		});
	}
});
