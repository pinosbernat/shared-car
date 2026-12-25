import { people, type Viewer } from './people';

/**
 * What each button sends. No button asks who you are before being pressed, and none is hidden: the
 * answer has to come from the database.
 *
 * The app sends an upsert of the whole row. These are plain statements so that they can be read.
 */
export const moves = {
	correct: (id: string, liters: number) =>
		`update public.fillups\nset liters = ${liters}, "updatedAt" = ${Date.now()}\nwhere id = '${id}';`,
	remove: (id: string) =>
		`update public.fillups\nset "deletedAt" = ${Date.now()}\nwhere id = '${id}';`,
	restore: (id: string) => `update public.fillups\nset "deletedAt" = null\nwhere id = '${id}';`,
	log: (km: number) => `insert into public.fillups
  (id, "vehicleId", "dateTimeIso", "odometerKm",
   liters, "amountOrig", "currencyOrig", "isFull",
   "createdAt", "updatedAt", "userId")
values
  ('golf-${km}', 'golf', '2026-12-24T18:00:00.000Z', ${km},
   40.6, 63.7, 'EUR', 1,
   ${Date.now()}, ${Date.now()}, auth.uid());`,
	link: () => `insert into public.vehicle_invites
  ("vehicleId", "createdBy")
values
  ('golf', auth.uid());`,
	open: (token: string) => `select public.accept_invite('${token}');`,
	leave: (id: string, who: Viewer) => `delete from public.vehicle_members
where "vehicleId" = 'golf'
  and "userId" = ${people[who].id === id ? 'auth.uid()' : `'${id}'`};`,
	removeCar: () => `update public.vehicles\nset "deletedAt" = ${Date.now()}\nwhere id = 'golf';`,
	restoreCar: () => `update public.vehicles\nset "deletedAt" = null\nwhere id = 'golf';`,
};
