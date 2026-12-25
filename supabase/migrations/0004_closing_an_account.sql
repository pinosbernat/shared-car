-- When someone closes their account, the shared car stays with the others.
--
-- Every table hangs from auth.users with `on delete cascade`, so deleting the owner used to take
-- the car and everyone's fill-ups with it. A cascade can delete but it cannot hand over, so this
-- runs first and the user is deleted after. If this fails, the account is not deleted.
--
-- The car goes to whoever has been in it longest. Its history stays whole: the fill-ups of the
-- person leaving are signed by a "deleted account" user with no name. Null would not do: the phone
-- signs any row that has no author, so the next person to correct one would become its author.
--
-- That user is created once with the Auth admin API, with the id below.

-- Takes the user as an argument because the server function that deletes accounts calls it with the
-- service key, where auth.uid() is null. That function gets the id from the caller's session, never
-- from the request body.
create function public.hand_over_cars(leaving uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	deleted_account constant uuid := '00000000-0000-4000-8000-000000000000';
	now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
	car    record;
	heir   uuid;
begin
	perform set_config('app.handover', 'on', true);

	for car in
		select id from public.vehicles where "userId" = leaving and "deletedAt" is null
	loop
		-- The id breaks the tie: two people can join in the same millisecond.
		select m."userId" into heir
		from public.vehicle_members m
		where m."vehicleId" = car.id and m."userId" <> leaving
		order by m."createdAt", m."userId"
		limit 1;

		-- Nobody else in it: it goes with its owner.
		continue when heir is null;

		-- Phones only ask for what changed since last time, so without a new "updatedAt" none of
		-- them would hear about the new owner.
		update public.vehicles
		set "userId" = heir, "updatedAt" = now_ms
		where id = car.id;

		update public.vehicle_members set role = 'owner'
		where "vehicleId" = car.id and "userId" = heir;
	end loop;

	-- What is left in other people's cars stays there: the ones just handed over, and the ones the
	-- person leaving was a guest in. The stations go to the owner of the car that used them, and only
	-- those: the rest of the list is nobody else's business.
	update public.stations s
	set "userId" = v."userId", "updatedAt" = now_ms
	from public.fillups f
	join public.vehicles v on v.id = f."vehicleId"
	where f."stationId" = s.id and s."userId" = leaving and v."userId" <> leaving;

	update public.fillups f
	set "userId" = deleted_account, "updatedAt" = now_ms
	from public.vehicles v
	where v.id = f."vehicleId" and f."userId" = leaving and v."userId" <> leaving;
end;
$$;

revoke all on function public.hand_over_cars(uuid) from public, anon, authenticated;
grant execute on function public.hand_over_cars(uuid) to service_role;
