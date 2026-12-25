-- The log: cars, fill-ups, the stations they were made at, and who is in each car.
--
-- Ids are text because the phone creates them: a row is born offline and keeps its id. Times are
-- epoch milliseconds, what Date.now() gives, because sync compares them as they come.
-- Column names are the ones the phone uses in SQLite, hence the camelCase.

create table public.vehicles (
	id          text   primary key,
	name        text   not null,
	plate       text,
	"createdAt" bigint not null,
	"updatedAt" bigint not null,
	-- Nothing is deleted with DELETE. The mark is how the other phones find out.
	"deletedAt" bigint,
	version     integer not null default 1,
	-- The owner.
	"userId"    uuid   not null references auth.users (id) on delete cascade
);

create table public.stations (
	id          text   primary key,
	name        text   not null,
	brand       text,
	lat         double precision,
	lon         double precision,
	"createdAt" bigint not null,
	"updatedAt" bigint not null,
	"deletedAt" bigint,
	version     integer not null default 1,
	"userId"    uuid   not null references auth.users (id) on delete cascade
);

create table public.fillups (
	id             text   primary key,
	"vehicleId"    text   not null references public.vehicles (id) on delete cascade,
	"dateTimeIso"  text   not null,
	"odometerKm"   double precision not null,
	liters         double precision not null,
	"amountOrig"   double precision not null,
	"currencyOrig" text   not null,
	"isFull"       integer not null,
	"stationId"    text   references public.stations (id) on delete set null,
	note           text,
	"createdAt"    bigint not null,
	"updatedAt"    bigint not null,
	"deletedAt"    bigint,
	version        integer not null default 1,
	-- The author: whoever logged it, even if someone else corrects it later.
	"userId"       uuid   not null references auth.users (id) on delete cascade
);

create table public.vehicle_members (
	"vehicleId" text   not null references public.vehicles (id) on delete cascade,
	"userId"    uuid   not null references auth.users (id) on delete cascade,
	role        text   not null default 'member' check (role in ('owner', 'member')),
	"createdAt" bigint not null,
	primary key ("vehicleId", "userId")
);

create table public.vehicle_invites (
	-- The token in the link.
	id          text   primary key default gen_random_uuid()::text,
	"vehicleId" text   not null references public.vehicles (id) on delete cascade,
	"createdBy" uuid   not null references auth.users (id) on delete cascade,
	"createdAt" bigint not null,
	"expiresAt" bigint not null,
	"usedAt"    bigint,
	"usedBy"    uuid   references auth.users (id) on delete set null
);

create index idx_vehicles_user_updated on public.vehicles ("userId", "updatedAt");
create index idx_stations_user_updated on public.stations ("userId", "updatedAt");
create index idx_fillups_user_updated  on public.fillups  ("userId", "updatedAt");
create index idx_fillups_vehicle       on public.fillups  ("vehicleId");
create index idx_fillups_station       on public.fillups  ("stationId");
create index idx_vehicle_invites_vehicle on public.vehicle_invites ("vehicleId");
-- Read for every row of every table above.
create index idx_vehicle_members_user on public.vehicle_members ("userId", "vehicleId");

alter table public.vehicles        enable row level security;
alter table public.stations        enable row level security;
alter table public.fillups         enable row level security;
alter table public.vehicle_members enable row level security;
alter table public.vehicle_invites enable row level security;

-- Without an account the app never touches the server.
revoke all on public.vehicles, public.stations, public.fillups,
	public.vehicle_members, public.vehicle_invites from anon, authenticated;
-- No DELETE on these three: the app deletes by setting "deletedAt" (0002), and a real one takes the
-- row away without telling the other phones.
grant select, insert, update on public.vehicles, public.stations, public.fillups to authenticated;
grant select, insert, delete on public.vehicle_invites to authenticated;
-- People get in through accept_invite, never by writing here.
grant select, delete on public.vehicle_members to authenticated;
