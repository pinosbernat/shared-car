-- Who can do what in a shared car.
--
-- Anyone in the car corrects any fill-up. Only its author or the car's owner deletes it, and only
-- the owner deletes the car.

-- ---------------------------------------------------------------------------------------
-- The questions the policies ask
--
-- They are `security definer` because a policy on fillups that reads vehicle_members sets off that
-- table's own policy, which reads it again, and Postgres stops the recursion with an error. The
-- empty search_path keeps anyone from putting their own schema in front.
-- ---------------------------------------------------------------------------------------

create function public.is_member(vehicle text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.vehicle_members m
		where m."vehicleId" = vehicle and m."userId" = (select auth.uid())
	);
$$;

create function public.is_owner(vehicle text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.vehicles v
		where v.id = vehicle and v."userId" = (select auth.uid())
	);
$$;

create function public.is_station_of_my_cars(station text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1
		from public.fillups f
		join public.vehicle_members m on m."vehicleId" = f."vehicleId"
		where f."stationId" = station and m."userId" = (select auth.uid())
	);
$$;

-- Using a station in one of your cars lets you see it, so which ones you can use has to be limited
-- too: yours, or one this same car has already used. Anybody with an account can call this through the
-- API, so it says nothing about a car you are not in.
create function public.can_use_station(station text, vehicle text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.stations s
		where s.id = station and s."userId" = (select auth.uid())
	) or exists (
		select 1 from public.fillups f
		where f."stationId" = station and f."vehicleId" = vehicle
			and public.is_member(vehicle)
	);
$$;

-- ---------------------------------------------------------------------------------------
-- The owner is added by the server
--
-- If the phone did it, a dropped connection between the two inserts would leave a car nobody can
-- see, not even whoever created it.
-- ---------------------------------------------------------------------------------------

create function public.add_owner_as_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	insert into public.vehicle_members ("vehicleId", "userId", role, "createdAt")
	values (new.id, new."userId", 'owner', new."createdAt")
	on conflict do nothing;
	return new;
end;
$$;

create trigger vehicles_add_owner
	after insert on public.vehicles
	for each row execute function public.add_owner_as_member();

-- ---------------------------------------------------------------------------------------
-- The server signs, and the signature does not change
--
-- A trigger, because `with check` cannot see the old row. Without it the delete rule falls in two
-- steps: a guest makes the car theirs, then deletes it.
--
-- A new row is signed by whoever sends it. That is also what lets a guest correct someone else's car
-- or station: the app writes with an upsert, and Postgres checks the insert policy on the row it is
-- sent even when it ends up updating the one that was there.
--
-- The one legitimate change is handing a car over when its owner closes the account (0004). That
-- function turns `app.handover` on for its own transaction. A client only reaches the functions in
-- `public`, and no other one sets it.
-- ---------------------------------------------------------------------------------------

create function public.keep_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if tg_op = 'INSERT' then
		new."userId" := coalesce((select auth.uid()), new."userId");
	elsif current_setting('app.handover', true) is distinct from 'on' then
		new."userId" := old."userId";
	end if;
	return new;
end;
$$;

create trigger vehicles_keep_author before insert or update on public.vehicles
	for each row execute function public.keep_author();
create trigger stations_keep_author before insert or update on public.stations
	for each row execute function public.keep_author();
create trigger fillups_keep_author before insert or update on public.fillups
	for each row execute function public.keep_author();

-- Nor does the car of a fill-up, nor its id. Moving it to another car is one more way of deleting it
-- from this one, and so is giving it another id: the row is gone and no phone gets the mark that says
-- so. The app does neither. Cars and other people's stations need no check for the id, because their
-- policies look the new one up. One of your own keeps it by the foreign key, while a fill-up uses it.
create function public.keep_in_place()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if new."vehicleId" <> old."vehicleId" then
		raise exception 'fillup_cannot_change_car';
	end if;
	if new.id <> old.id then
		raise exception 'fillup_cannot_change_id';
	end if;
	return new;
end;
$$;

create trigger fillups_keep_in_place before update on public.fillups
	for each row execute function public.keep_in_place();

-- ---------------------------------------------------------------------------------------
-- What the phone sends and the server corrects
--
-- Corrects, and does not refuse. The phone uploads up to a hundred rows in one upsert, and an error
-- in one of them leaves the other ninety-nine waiting. So whatever an honest phone could send,
-- because it was offline or its clock is fast, has to go in without one.
-- ---------------------------------------------------------------------------------------

-- The counter goes up by one with each write. If the phone's figure were kept, a guest could leave it
-- at the highest an integer holds, and the next thing to add one to it, closing the owner's account,
-- would fail for good.
create function public.count_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if tg_op = 'INSERT' then
		new.version := 1;
	else
		new.version := old.version + 1;
	end if;
	return new;
end;
$$;

create trigger vehicles_count_version before insert or update on public.vehicles
	for each row execute function public.count_version();
create trigger stations_count_version before insert or update on public.stations
	for each row execute function public.count_version();
create trigger fillups_count_version before insert or update on public.fillups
	for each row execute function public.count_version();

-- Nothing is written after now. Each phone asks for what changed since the latest date it has seen,
-- so one row dated in the year 3000 leaves everyone in the car without news for good. A clock two
-- minutes fast does the same for two minutes, and that is an honest phone: it is put right, not
-- refused. An old date stays, because it is what a phone that was offline sends.
create function public.no_later_than_now()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	new."updatedAt" := least(
		new."updatedAt",
		(extract(epoch from clock_timestamp()) * 1000)::bigint
	);
	return new;
end;
$$;

create trigger vehicles_no_later_than_now before insert or update on public.vehicles
	for each row execute function public.no_later_than_now();
create trigger stations_no_later_than_now before insert or update on public.stations
	for each row execute function public.no_later_than_now();
create trigger fillups_no_later_than_now before insert or update on public.fillups
	for each row execute function public.no_later_than_now();

-- A station is one row for everyone who uses it. While its owner is in the car that is the idea: one
-- of them corrects the name and it is right for all. Once they are out, it would let them write in a
-- log they can no longer see, and the ones who stay write in theirs. So it stays as it was. Returning
-- nothing skips the row without an error, and the cascades and `hand_over_cars` run with nobody
-- signed in.
create function public.keep_station_of_the_absent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if (select auth.uid()) is not null and exists (
		select 1 from public.fillups f
		where f."stationId" = old.id and not exists (
			select 1 from public.vehicle_members m
			where m."vehicleId" = f."vehicleId" and m."userId" = old."userId"
		)
	) then
		return null;
	end if;
	return coalesce(new, old);
end;
$$;

create trigger stations_keep_of_the_absent before update or delete on public.stations
	for each row execute function public.keep_station_of_the_absent();

-- The mark of a deleted row only comes off by whoever could put it: its author, or the car's owner.
-- Someone else's phone sends the row without the mark whenever it corrected it before hearing that it
-- was deleted, so this is not an error either: the row is skipped, and dated again so that their phone
-- does hear.
create function public.keep_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if (select auth.uid()) is null
		or (select auth.uid()) = old."userId"
		or public.is_owner(to_jsonb(old) ->> 'vehicleId')
	then
		return new;
	end if;
	execute format('update public.%I set "updatedAt" = $1 where id = $2', tg_table_name)
	using (extract(epoch from clock_timestamp()) * 1000)::bigint, old.id;
	return null;
end;
$$;

create trigger vehicles_keep_deleted before update on public.vehicles
	for each row when (old."deletedAt" is not null and new."deletedAt" is null)
	execute function public.keep_deleted();
create trigger stations_keep_deleted before update on public.stations
	for each row when (old."deletedAt" is not null and new."deletedAt" is null)
	execute function public.keep_deleted();
create trigger fillups_keep_deleted before update on public.fillups
	for each row when (old."deletedAt" is not null and new."deletedAt" is null)
	execute function public.keep_deleted();

-- ---------------------------------------------------------------------------------------
-- Policies
--
-- Deleting from the app is an UPDATE that sets "deletedAt". That is why the delete rule sits in the
-- `with check` of the update policies. Taking the mark off is up to `keep_deleted`, because a
-- `with check` only sees the row as it will be.
--
-- A real DELETE is not granted at all (0001). The app never sends one, and it would be a delete with
-- no mark: the other phones never hear, and a station deleted that way leaves everyone's fill-ups
-- without it and with their dates as they were. A phone that still has it and corrects one of those
-- fill-ups is then refused, and the rest of its upload with it.
-- ---------------------------------------------------------------------------------------

-- The owner's part is not redundant: an upsert also has to pass this policy with the new row, before
-- the trigger above has made its creator a member.
create policy vehicles_select on public.vehicles
	for select using ((select auth.uid()) = "userId" or (select public.is_member(id)));
create policy vehicles_insert on public.vehicles
	for insert with check ((select auth.uid()) = "userId");
create policy vehicles_update on public.vehicles
	for update using ((select public.is_member(id)))
	with check (
		(select public.is_member(id))
		and ("deletedAt" is null or (select auth.uid()) = "userId")
	);

create policy fillups_select on public.fillups
	for select using ((select public.is_member("vehicleId")));
create policy fillups_insert on public.fillups
	for insert with check (
		(select public.is_member("vehicleId"))
		and ("stationId" is null or (select public.can_use_station("stationId", "vehicleId")))
	);
create policy fillups_update on public.fillups
	for update using ((select public.is_member("vehicleId")))
	with check (
		(select public.is_member("vehicleId"))
		and (
			"deletedAt" is null
			or (select auth.uid()) = "userId"
			or (select public.is_owner("vehicleId"))
		)
		and ("stationId" is null or (select public.can_use_station("stationId", "vehicleId")))
	);

-- Your stations, plus the ones a shared car has used. Not the whole list: sharing one car must not
-- tell where the others fill up the rest of the time.
create policy stations_select on public.stations
	for select using (
		(select auth.uid()) = "userId" or (select public.is_station_of_my_cars(id))
	);
create policy stations_insert on public.stations
	for insert with check ((select auth.uid()) = "userId");
create policy stations_update on public.stations
	for update using (
		(select auth.uid()) = "userId" or (select public.is_station_of_my_cars(id))
	)
	with check (
		(select auth.uid()) = "userId"
		or ("deletedAt" is null and (select public.is_station_of_my_cars(id)))
	);

create policy vehicle_members_select on public.vehicle_members
	for select using ((select public.is_member("vehicleId")));
-- You can leave and the owner can remove you. The owner cannot leave: the car would still be theirs,
-- and they could not read its log, delete it or remove anybody. It is a policy and not a `before
-- delete` trigger so that deleting the car still cascades here; cascades do not go through policies.
create policy vehicle_members_delete on public.vehicle_members
	for delete using (
		role <> 'owner'
		and ((select auth.uid()) = "userId" or (select public.is_owner("vehicleId")))
	);

-- ---------------------------------------------------------------------------------------
-- Who can call what
--
-- Supabase grants execute on every new function in `public` to anon and authenticated by name, so
-- `revoke … from public` alone leaves the door open.
-- ---------------------------------------------------------------------------------------

revoke all on function
	public.is_member(text),
	public.is_owner(text),
	public.is_station_of_my_cars(text),
	public.can_use_station(text, text),
	public.add_owner_as_member(),
	public.keep_author(),
	public.keep_in_place(),
	public.count_version(),
	public.no_later_than_now(),
	public.keep_station_of_the_absent(),
	public.keep_deleted()
from public, anon, authenticated;

-- A policy runs its functions as whoever is asking.
grant execute on function
	public.is_member(text),
	public.is_owner(text),
	public.is_station_of_my_cars(text),
	public.can_use_station(text, text)
to authenticated;
