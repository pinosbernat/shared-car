import type { AttemptId } from '../content/texts';
import { people, type Step, type Viewer } from './people';

export interface Attempt {
	id: AttemptId;
	who: Viewer;
	/** He is no longer in the car when he tries. */
	removed?: true;
	/** What has to have happened. It runs through the same rules. */
	first?: Step[];
	sql: string;
	/** What somebody else does next, when what matters is what happens to them. The last one shows. */
	then?: Step[];
}

/** 24 December 2026, at noon. */
const NOW = 1798113600000;

const link = (token: string): Step => ({
	who: 'ana',
	sql: `insert into public.vehicle_invites (id, "vehicleId", "createdBy") values ('${token}', 'golf', auth.uid())`,
});
const deleteTheCar: Step = {
	who: 'ana',
	sql: `update public.vehicles set "deletedAt" = ${NOW} where id = 'golf'`,
};

const removeBen: Step = {
	who: 'ana',
	sql: `delete from public.vehicle_members
where "vehicleId" = 'golf' and "userId" = '${people.ben.id}'`,
};
const deleteFillUp = (id: string): Step => ({
	who: 'ana',
	sql: `update public.fillups set "deletedAt" = ${NOW} where id = '${id}'`,
});

/** What is ready to try. Which rule stops each one is not written here: the page finds out. */
export const attempts: Attempt[] = [
	{
		id: 'move',
		who: 'ben',
		sql: `update public.fillups
set "vehicleId" = 'polo', "stationId" = null
where "vehicleId" = 'golf';`,
	},
	{
		id: 'rename',
		who: 'ben',
		sql: `update public.fillups
set id = 'gone'
where id = 'golf-5';`,
	},
	{
		id: 'delete',
		who: 'ben',
		sql: `update public.fillups
set "deletedAt" = ${NOW}
where id = 'golf-5';`,
	},
	{
		id: 'own',
		who: 'ben',
		sql: `update public.vehicles
set "userId" = auth.uid()
where id = 'golf';

update public.vehicles
set "deletedAt" = ${NOW}
where id = 'golf';`,
	},
	{
		id: 'revive',
		who: 'ben',
		first: [deleteTheCar],
		sql: `update public.vehicles
set "deletedAt" = null
where id = 'golf';`,
	},
	{
		id: 'sign',
		who: 'ben',
		sql: `insert into public.fillups
  (id, "vehicleId", "dateTimeIso", "odometerKm",
   liters, "amountOrig", "currencyOrig", "isFull",
   "createdAt", "updatedAt", "userId")
values
  ('golf-6', 'golf', '2026-12-23T18:00:00.000Z', 87310,
   42.0, 65.9, 'EUR', 1,
   ${NOW}, ${NOW},
   '${people.ana.id}'); -- Ana`,
	},
	{
		id: 'undelete',
		who: 'ben',
		first: [deleteFillUp('golf-5')],
		sql: `update public.fillups
set "deletedAt" = null
where id = 'golf-5';`,
	},
	{
		id: 'freeze',
		who: 'ben',
		sql: `update public.vehicles
set version = 2147483647
where id = 'golf';`,
		then: [
			{
				who: 'ana',
				sql: `update public.vehicles set name = 'Golf GTI', version = version + 1 where id = 'golf'`,
			},
		],
	},
	{
		id: 'silence',
		who: 'ben',
		sql: `update public.fillups
set "updatedAt" = 32503680000000
where id = 'golf-5';
-- That's the year 3000.`,
		then: [
			{
				who: 'ana',
				sql: `update public.fillups set liters = 41.0,
					"updatedAt" = (extract(epoch from clock_timestamp()) * 1000)::bigint
				where id = 'golf-3'`,
			},
			// A phone asks for what changed since the latest date it has seen.
			{
				who: 'ana',
				sql: `select id, liters from public.fillups where "updatedAt" >
					(select max("updatedAt") from public.fillups where id <> 'golf-3')`,
			},
		],
	},
	{
		id: 'zero',
		who: 'ben',
		sql: `update public.fillups
set liters = 0, "amountOrig" = 0
where id = 'golf-5';`,
	},
	{
		id: 'undelete-own',
		who: 'ben',
		first: [deleteFillUp('golf-4')],
		sql: `update public.fillups
set "deletedAt" = null
where id = 'golf-4';`,
	},
	{
		id: 'return',
		who: 'ben',
		removed: true,
		first: [
			link('for-cleo'),
			{ who: 'ben', sql: `select public.accept_invite('for-cleo')` },
			removeBen,
		],
		sql: `select public.accept_invite('for-cleo');`,
	},
	{
		id: 'graffiti',
		who: 'ben',
		removed: true,
		first: [removeBen],
		sql: `update public.stations
set name = 'Ben was here'
where id = 'harbour';`,
		then: [
			{
				who: 'ana',
				sql: `select f.id, s.name from public.fillups f
				join public.stations s on s.id = f."stationId"
				where f."vehicleId" = 'golf' and f."userId" = '${people.ben.id}' order by f.id`,
			},
		],
	},
	{
		id: 'read',
		who: 'cleo',
		sql: `select id, liters, "odometerKm"
from public.fillups
where "vehicleId" = 'golf';`,
	},
	{
		id: 'join',
		who: 'cleo',
		sql: `insert into public.vehicle_members
  ("vehicleId", "userId", "createdAt")
values
  ('golf', auth.uid(), ${NOW});`,
	},
	{
		id: 'link',
		who: 'cleo',
		first: [link('for-dani'), { who: 'dani', sql: `select public.accept_invite('for-dani')` }],
		sql: `select public.accept_invite('for-dani');`,
	},
	{
		id: 'dead-link',
		who: 'cleo',
		first: [link('for-cleo'), deleteTheCar],
		sql: `select public.accept_invite('for-cleo');`,
	},
	{
		id: 'station',
		who: 'cleo',
		sql: `insert into public.fillups
  (id, "vehicleId", "dateTimeIso", "odometerKm",
   liters, "amountOrig", "currencyOrig", "isFull",
   "stationId", "createdAt", "updatedAt", "userId")
values
  ('fiesta-1', 'fiesta', '2026-12-23T18:00:00.000Z', 51200,
   35.0, 54.9, 'EUR', 1,
   'hillside', ${NOW}, ${NOW}, auth.uid());`,
	},
	{
		id: 'ask',
		who: 'cleo',
		sql: `select public.can_use_station('harbour', 'golf');`,
	},
	{
		id: 'reopen',
		who: 'ana',
		first: [link('for-dani'), { who: 'dani', sql: `select public.accept_invite('for-dani')` }],
		sql: `update public.vehicle_invites
set "usedAt" = null
where id = 'for-dani';`,
	},
	{
		id: 'forever',
		who: 'ana',
		sql: `insert into public.vehicle_invites
  (id, "vehicleId", "createdBy",
   "createdAt", "expiresAt")
values
  ('for-anyone', 'golf', auth.uid(),
   ${NOW}, 9999999999999);
-- That's the year 2286.`,
	},
	{
		id: 'leave',
		who: 'ana',
		sql: `delete from public.vehicle_members
where "vehicleId" = 'golf'
  and "userId" = auth.uid();`,
	},
];

/** Not an attempt: the rules, as Postgres has them. */
export const askForTheRules = `select tablename, policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, cmd;`;
