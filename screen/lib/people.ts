/** Invented, like the cars and the stations. */
export const people = {
	ana: { id: 'a0000000-0000-4000-8000-000000000001', name: 'Ana' },
	ben: { id: 'b0000000-0000-4000-8000-000000000002', name: 'Ben' },
	cleo: { id: 'c0000000-0000-4000-8000-000000000003', name: 'Cleo' },
	/** Only there to use a link before Cleo does. */
	dani: { id: 'd0000000-0000-4000-8000-000000000004', name: 'Dani' },
} as const;

export type Who = keyof typeof people;
/** The three with a place on the page. */
export type Viewer = 'ana' | 'ben' | 'cleo';
export const viewers: Viewer[] = ['ana', 'ben', 'cleo'];

const DELETED_ACCOUNT = '00000000-0000-4000-8000-000000000000';

export const nameOf = (id: string) =>
	Object.values(people).find((person) => person.id === id)?.name ?? '?';

/** The accounts. On Supabase, signing up is what creates them. */
export const accounts: string = `insert into auth.users (id, email, raw_user_meta_data) values
	${Object.values(people)
		.map(({ id, name }) => `('${id}', '${name.toLowerCase()}@example.com', '{"name": "${name}"}')`)
		.join(',\n\t')},
	('${DELETED_ACCOUNT}', 'deleted-account@example.invalid', null)`;

export interface Step {
	who: Who;
	sql: string;
}

const car = (who: Who, id: string, name: string): Step => ({
	who,
	sql: `insert into public.vehicles (id, name, "createdAt", "updatedAt", "userId")
		values ('${id}', '${name}', 1, 1, auth.uid())`,
});
const station = (who: Who, id: string, name: string): Step => ({
	who,
	sql: `insert into public.stations (id, name, "createdAt", "updatedAt", "userId")
		values ('${id}', '${name}', 1, 1, auth.uid())`,
});
const fillup = (
	who: Who,
	[id, vehicle, day, km, liters, euros, at]: [
		string,
		string,
		string,
		number,
		number,
		number,
		string,
	],
): Step => ({
	who,
	sql: `insert into public.fillups (id, "vehicleId", "dateTimeIso", "odometerKm", liters, "amountOrig",
			"currencyOrig", "isFull", "stationId", "createdAt", "updatedAt", "userId")
		values ('${id}', '${vehicle}', '${day}T18:00:00.000Z', ${km}, ${liters}, ${euros},
			'EUR', 1, '${at}', 1, 1, auth.uid())`,
});

/** How it all got there: each person did their part, through the same rules. */
export const story: Step[] = [
	car('ana', 'golf', 'Golf'),
	car('ana', 'panda', 'Panda'),
	station('ana', 'ring-road', 'Orbis, ring road'),
	station('ana', 'hillside', 'Hillside Fuels'),
	{
		who: 'ana',
		sql: `insert into public.vehicle_invites (id, "vehicleId", "createdBy") values ('for-ben', 'golf', auth.uid())`,
	},
	{ who: 'ben', sql: `select public.accept_invite('for-ben')` },
	car('ben', 'polo', 'Polo'),
	car('cleo', 'fiesta', 'Fiesta'),
	station('ben', 'harbour', 'Harbour Oil'),
	fillup('ana', ['golf-1', 'golf', '2026-11-02', 84120, 42.1, 66.9, 'ring-road']),
	fillup('ben', ['golf-2', 'golf', '2026-11-13', 84745, 40.3, 63.6, 'harbour']),
	fillup('ana', ['golf-3', 'golf', '2026-11-24', 85390, 41.7, 66.2, 'ring-road']),
	fillup('ben', ['golf-4', 'golf', '2026-12-05', 86010, 39.8, 62.4, 'harbour']),
	fillup('ana', ['golf-5', 'golf', '2026-12-16', 86655, 41.9, 65.7, 'ring-road']),
	fillup('ana', ['panda-1', 'panda', '2026-12-10', 31900, 28.4, 44.9, 'hillside']),
];
