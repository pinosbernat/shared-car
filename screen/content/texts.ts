export interface AttemptTexts {
	/** Goes on from "Ben tries to". */
	title: string;
	/** What the others did before. */
	first?: string;
	/** Goes on from "Allowed". */
	allowed?: string;
	why: string;
	/** What comes of it for the others. */
	then?: string;
	/** What to look at once the rule is out, when it isn't the three logs. */
	without?: string;
}

/** Every word on the page, except the SQL and what Postgres says. */
export const texts = {
	title: 'Three people ask one database about the same car.',
	description:
		'Row-level security you can try to get past: be the owner, the guest or a stranger, on a Postgres that runs in the page.',
	todo: 'Pick something they try to do and see what Postgres answers. Then take out the rule that stopped it, and see what it was there for.',
	intro:
		'Ana owns it and shares it with Ben, and they log its fuel in one app. Cleo has nothing to do with it. The page doesn’t know the rules and gives everybody the same buttons: it sends what you choose, or the SQL you write, and shows what comes back.',
	engine: {
		starting: 'Starting Postgres in this tab…',
		download: 'About 6 MB the first time. After that, everything happens here.',
		running: (version: string) => `PostgreSQL ${version}, running in this tab`,
		broken:
			'Postgres didn’t start. It needs a recent browser, and a page that’s allowed to run WebAssembly.',
		stuck: 'That broke the database. It has been started again.',
		noScript: 'This page needs JavaScript: the database runs inside it.',
	},

	people: {
		ana: { name: 'Ana', role: 'owns the car' },
		ben: { name: 'Ben', role: 'shares the car' },
		cleo: {
			name: 'Cleo',
			role: 'isn’t in the car',
		},
	},

	panel: {
		car: 'Golf',
		consumption: 'L/100 km',
		noConsumption: 'no figure',
		rows: (count: number) => (count === 1 ? '1 fill-up' : `${count} fill-ups`),
		nothing: 'No Golf here. The database doesn’t say it’s hidden: for her there’s no such car.',
		nothingNow: 'No Golf here any more.',
		empty: 'The car is there and its log is empty.',
		deletedCar: 'The owner has deleted this car.',
		others: (cars: { name: string; fillups: number }[]) =>
			`Besides: ${cars.map(({ name, fillups }) => `a ${name}, ${fillups === 1 ? '1 fill-up' : `${fillups} fill-ups`}`).join('; ')}.`,
		inTheCar: 'In the car:',
		link: (used: boolean, until: string) =>
			used ? 'A link, already used.' : `A link, good until ${until}.`,
		deleted: 'deleted',
		noStation: 'no station',
		hiddenStation: 'station not shown',
		km: 'km',
		liters: 'L',
	},

	buttons: {
		correct: 'Correct',
		save: 'Save',
		cancel: 'Cancel',
		litersOf: (day: string) => `Litres on ${day}`,
		delete: 'Delete',
		deleteOf: (day: string) => `Delete the fill-up of ${day}`,
		restore: 'Bring back',
		log: 'Log a fill-up',
		link: 'Make a link',
		open: 'Open the link',
		remove: (name: string) => `Remove ${name}`,
		deleteCar: 'Delete the car',
		restoreCar: 'Bring the car back',
		why: 'See why',
	},

	console: {
		title: { ana: 'Ana tries to', ben: 'Ben tries to', cleo: 'Cleo tries to' },
		removed: 'Once Ana has removed him, he tries to',
		first: 'First:',
		sql: { ana: 'As Ana', ben: 'As Ben', cleo: 'As Cleo' },
		editor: 'SQL to send',
		hint: 'Change it, or write your own.',
		run: 'Send',
		startOver: 'Start over',
		says: 'Postgres says',
		more: (count: number) => `and ${count} more`,
		rules: 'Ask Postgres for the rules it has',
	},

	verdicts: {
		refused: 'Refused',
		unseen: 'Nothing there',
		some: 'Not all of it',
		rewritten: 'Not as sent',
		skipped: 'Left as it was',
		silent: 'It doesn’t say',
		done: 'Done',
		allowed: 'Allowed',
		error: 'An error, not a rule',
		none: 'No rows',
		stopped: 'Stopped by this page',
		without: 'It gets through',
		stillRefused: 'Still refused',
	},

	why: {
		title: {
			refused: 'What stopped it',
			closed: 'What stopped it',
			unseen: 'What left it out',
			rewritten: 'What changed it',
			skipped: 'What left it',
			earlier: 'What stopped it, before',
			silent: 'What keeps it quiet',
			accepted: 'What lets it',
		},
		/** For what somebody writes or does with a button, where there is nothing more to tell. */
		plain: {
			refused: 'The lines in bold are the ones that said no.',
			unseen: 'There’s no error. For whoever asks, the rows that are left out don’t exist.',
			some: 'The rest is left out without an error that says so.',
			rewritten: 'It went in, but not the way it was sent.',
			skipped:
				'The row was skipped without an error, so that a phone that didn’t know goes on uploading.',
			silent: 'Whoever isn’t in the car gets the same answer as if it had never happened.',
			allowed: 'The policy looked at the row and every condition was true.',
			done: 'No rule against it.',
		},
		line: (file: string, line: number) => `${file}, line ${line}`,
		unseenCount: (seen: number, all: number) =>
			`Without this policy it would be ${all === 1 ? '1 row' : `${all} rows`} instead of ${seen}.`,
		changed: (column: string, sent: string, kept: string) =>
			`“${column}” was sent as ${sent}. What’s written is ${kept}.`,
		grant: 'It isn’t in this list, so nobody with an account can do it.',
		without: 'Take this rule out and send it again',
		withoutMany: 'Take both rules out and send it again',
		withoutToo: 'Take this one out as well',
		another: 'That rule is out, and there’s another one behind it.',
		back: 'Put it back',
		out: (names: string) => `Without ${names}`,
		damage: 'Without the rule it goes in. Look at what each of them has left.',
		look: 'The three logs',
		stopped:
			'You can send select, insert, update, delete and merge. On Supabase a phone goes through an API that takes no more than that, so changing who you are or a setting is closed here by hand. That isn’t one of the rules.',
		error: 'Postgres didn’t understand it or couldn’t do it. The rules had no part in it.',
		forbidden:
			'An account has no permission for that, and it isn’t these four files that say so: it comes with Supabase.',
		none: 'No row matches, with the rules or without them.',
	},

	attempts: {
		move: {
			title: 'move the log to a car of his own',
			why: 'For Ana that would be deleting it, and a guest can’t delete hers. So a fill-up never changes car. In the first version this got through.',
		},
		rename: {
			title: 'give a fill-up another id',
			why: 'The row Ana’s phone knows would be gone, and nothing would tell it. This one got through too, until somebody tried it.',
		},
		delete: {
			title: 'delete one of Ana’s',
			why: 'Phones work offline, so deleting is an update that fills in “deletedAt”: that’s how the others find out. Once it’s filled in, the fill-up has to be yours, or the car.',
		},
		own: {
			title: 'make the car his, then delete it',
			why: 'The first one says 1 row, but a trigger keeps the owner the car had. So the second is still a guest deleting somebody else’s car.',
		},
		revive: {
			title: 'bring back the car Ana deleted',
			first: 'Ana deletes the car.',
			why: 'Whoever can’t put the mark can’t take it off. There’s no error: a phone that hasn’t heard yet would send the same, and an error would stop everything else it has to upload.',
		},
		sign: {
			title: 'log one in Ana’s name',
			why: 'It goes in, signed by Ben. Whoever sends a new row is its author, whatever the row says.',
		},
		undelete: {
			title: 'bring back a fill-up Ana deleted',
			first: 'Ana deletes her last fill-up.',
			why: 'The mark only comes off by whoever could put it: the author or the car’s owner. The row is dated again, so that Ben’s phone hears it was deleted. Found while building this page.',
		},
		freeze: {
			title: 'run out the counter, so nobody can change the car',
			why: 'Each phone adds one to the version it has, and this is the highest an integer holds. It used to be kept, and Ana could no longer even close her account. Now the server does the counting. Found while building this page.',
			then: 'Then Ana renames the car, and her phone adds one:',
			without: 'It goes in, and from then on nobody can change the car or delete it.',
		},
		silence: {
			title: 'leave the others without news',
			why: 'Each phone asks for what changed since the latest date it has seen, so one row from the year 3000 is the last thing it hears. Now nothing is written after today. A clock that’s a little fast is put right, not refused. Found while building this page.',
			then: 'Then Ana corrects another one, and the phones ask what’s new:',
			without: 'It goes in, and no phone hears of anything that comes after.',
		},
		zero: {
			title: 'set one of Ana’s to zero',
			allowed: 'on purpose',
			why: 'Anyone in the car can correct any fill-up: one wrong figure spoils the average for both, and it can’t wait for whoever typed it. The price is this. A guest can also ruin it, and nothing keeps what it said before. A history would solve it. There isn’t one yet.',
		},
		'undelete-own': {
			title: 'bring back one of his that Ana deleted',
			first: 'Ana deletes one of Ben’s.',
			allowed: 'and it’s a known limit',
			why: 'He logged it, so he can take the mark off as well as put it. The last to arrive wins, and Ana can delete it again.',
		},
		return: {
			title: 'come back with a link he kept',
			first:
				'Ana makes a link. Ben opens it while he’s in, so it isn’t spent. Then Ana removes him.',
			why: 'Whoever is removed may have a link that nobody has used, so removing somebody withdraws the ones that are out. Ana makes another for whoever it was for. Found while building this page.',
		},
		graffiti: {
			title: 'write in her log through the name of his station',
			first: 'Ana removes Ben.',
			why: 'The station is his, but two fill-ups in her log were made there. Once its owner is out of the car it stays as it was, for him and for the others. Found while building this page.',
			then: 'Where Ben filled up, in Ana’s log:',
			without: 'It goes in, and Ana reads it in her log.',
		},
		read: {
			title: 'read the log',
			why: 'The same question gives Ana and Ben five rows. Cleo gets none, and no error that would tell her there’s something to see.',
		},
		join: {
			title: 'add herself to the car',
			why: 'Nobody can write in this table, not even the owner. The only way in is a link.',
		},
		link: {
			title: 'use a link somebody already used',
			first: 'Ana makes a link, and Dani uses it.',
			why: 'One link, one person. Two opening it at the same moment both got in at first. The rules’ own tests cover that with two connections; this page only has one.',
		},
		'dead-link': {
			title: 'use a good link to a deleted car',
			first: 'Ana makes a link, and then deletes the car.',
			why: 'The link is still within its 24 hours and nobody has used it. In the first version it let her in, and she could read the whole log.',
		},
		station: {
			title: 'find out where else Ana fills up',
			why: 'Using a station in one of your cars lets you see it. So you can only use your own, or one that car has already been to.',
		},
		ask: {
			title: 'ask whether the car has been to a station',
			why: 'The policies use this function, so anybody with an account can call it. It used to answer that yes, it had. Now it only speaks of cars you’re in. Found while building this page.',
			without: 'Without that line, she gets a “true”.',
		},
		reopen: {
			title: 'reopen a link that’s been used',
			first: 'Ana makes a link, and Dani uses it.',
			why: 'She can make links and withdraw them. Nobody edits one, not even whoever made it.',
		},
		forever: {
			title: 'make a link that never expires',
			why: 'It goes in with the 24 hours the server counts. The dates the phone sends are ignored.',
		},
		leave: {
			title: 'leave her own car',
			why: 'She’d be locked out of a car that’s still hers: she couldn’t read its log or delete it. To go, she deletes the car or closes the account.',
		},
	} satisfies Record<string, AttemptTexts>,

	below: [
		{
			title: 'What the rules don’t stop',
			text: [
				'A guest can write nonsense over a good figure. No history is kept.',
				'If two phones change the same fill-up offline, the last to arrive wins, and one that uploads late may not be heard by the others.',
				'Somebody who has left can still change their own name, and the log shows it.',
			],
		},
		{
			title: 'What’s real here',
			text: [
				'It’s Postgres itself, compiled to WebAssembly (PGlite), and it only lives in this tab: nothing you write is sent anywhere. The page reads the migrations from the repository when it’s built and runs them as they are. The same files are tested on a Supabase database.',
				'Which rule stopped you isn’t written anywhere in the page. It asks Postgres.',
			],
		},
		{
			title: 'What isn’t',
			text: [
				'Signing in. On Supabase, who you are comes in a signed token; here it’s the panel you pick.',
				'A phone would send an upsert of the whole row. The buttons send a short update so that you can read it. The tests use the upsert.',
				'The people, the cars and the stations are invented. The rules come from a fuel log for Android that isn’t out yet.',
			],
		},
	],
	files: {
		title: 'The rules, whole',
		text: 'The four files this page has just run.',
		code: { text: 'They and the page are on GitHub.', href: 'https://github.com/pinosbernat/shared-car' },
		lines: (count: number) => `${count} lines`,
	},
};

export type AttemptId = keyof typeof texts.attempts;
