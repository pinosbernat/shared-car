-- Getting into someone's car: a link that works once and lasts 24 hours.
--
-- A link can be forwarded by mistake. One use and one day are what keep that from being a stranger
-- in the car for good.

-- Only the owner makes, sees and withdraws them. Nobody edits one: that would be reopening it.
create policy vehicle_invites_select on public.vehicle_invites
	for select using ((select public.is_owner("vehicleId")));
create policy vehicle_invites_insert on public.vehicle_invites
	for insert with check (
		"createdBy" = (select auth.uid()) and (select public.is_owner("vehicleId"))
	);
create policy vehicle_invites_delete on public.vehicle_invites
	for delete using ((select public.is_owner("vehicleId")));

-- The 24 hours are counted here. When the phone sent the dates, a patched client could make a link
-- that never expired and a phone with the wrong time made links that were born expired.
create function public.seal_invite()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
	now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
	new."createdAt" := now_ms;
	new."expiresAt" := now_ms + 24 * 60 * 60 * 1000;
	new."usedAt"    := null;
	new."usedBy"    := null;
	return new;
end;
$$;

create trigger vehicle_invites_seal
	before insert on public.vehicle_invites
	for each row execute function public.seal_invite();

-- Whoever accepts is not in the car yet, so no policy lets them read the invite or the car, and
-- writing one would open what has to stay closed. This function checks it all and gives back only
-- the id of the car.
create function public.accept_invite(token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	invite public.vehicle_invites%rowtype;
	people integer;
	now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
	-- Locked until this ends: two people opening the same link at once would both find it unused.
	select * into invite from public.vehicle_invites where id = token for update;

	if not found then raise exception 'invite_invalid'; end if;

	-- Already in: not an error, and it does not spend the link either. This goes before looking at
	-- whether it is spent, because whoever opens their own link twice has spent it themselves.
	if exists (
		select 1 from public.vehicle_members
		where "vehicleId" = invite."vehicleId" and "userId" = (select auth.uid())
	) then
		return invite."vehicleId";
	end if;

	if invite."usedAt" is not null then raise exception 'invite_used';    end if;
	if invite."expiresAt" < now_ms then raise exception 'invite_expired'; end if;

	-- The same for two links and one seat. This lock lets everyone go on logging fill-ups. And a car
	-- its owner has deleted takes nobody in, however good the link still is.
	perform 1 from public.vehicles
	where id = invite."vehicleId" and "deletedAt" is null
	for no key update;
	if not found then raise exception 'invite_invalid'; end if;

	select count(*) into people from public.vehicle_members where "vehicleId" = invite."vehicleId";
	if people >= 5 then raise exception 'car_full'; end if;

	insert into public.vehicle_members ("vehicleId", "userId", role, "createdAt")
	values (invite."vehicleId", (select auth.uid()), 'member', now_ms);

	update public.vehicle_invites
	set "usedAt" = now_ms, "usedBy" = (select auth.uid())
	where id = token;

	return invite."vehicleId";
end;
$$;

-- Whoever is removed may have a link that nobody has used: opening one while in the car does not spend
-- it. So removing someone withdraws the ones that are out. Leaving does not, or a guest could withdraw
-- the owner's by going, and neither does closing an account, where nobody is signed in.
create function public.withdraw_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if old."userId" <> (select auth.uid()) then
		delete from public.vehicle_invites
		where "vehicleId" = old."vehicleId" and "usedAt" is null;
	end if;
	return null;
end;
$$;

create trigger vehicle_members_withdraw_links
	after delete on public.vehicle_members
	for each row execute function public.withdraw_links();

-- What to call someone. Nothing from the email address: a link that reaches the wrong person would
-- hand over a way to contact everyone in the car, and the part before the @ is often enough.
-- Without a name it is a word and the start of their id, which the others in the car already have:
-- two people without one still tell apart, and leaving changes nobody's.
create function public.display_name(person auth.users)
returns text
language sql
immutable
set search_path = ''
as $$
	select case
		-- Signs for the accounts that were closed (0004). It has no name.
		when person.id = '00000000-0000-4000-8000-000000000000' then ''
		else coalesce(
			nullif(trim(person.raw_user_meta_data ->> 'name'), ''),
			nullif(trim(person.raw_user_meta_data ->> 'full_name'), ''),
			'Driver ' || upper(left(person.id::text, 4))
		)
	end;
$$;

-- The people in a car, and the ones who left but logged something: their fill-ups stay, and the
-- history has to say whose they are.
create function public.people_in_car(vehicle text)
returns table ("userId" uuid, name text, role text, "isMember" boolean)
language sql
stable
security definer
set search_path = ''
as $$
	select u.id, public.display_name(u), m.role, m."userId" is not null
	from auth.users u
	left join public.vehicle_members m on m."userId" = u.id and m."vehicleId" = vehicle
	where public.is_member(vehicle)
	  and (
		m."userId" is not null
		or exists (
			select 1 from public.fillups f
			where f."vehicleId" = vehicle and f."userId" = u.id
		)
	  );
$$;

revoke all on function
	public.seal_invite(),
	public.accept_invite(text),
	public.withdraw_links(),
	public.display_name(auth.users),
	public.people_in_car(text)
from public, anon, authenticated;

grant execute on function public.accept_invite(text), public.people_in_car(text) to authenticated;
