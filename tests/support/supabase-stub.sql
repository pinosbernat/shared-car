-- The part of Supabase the migrations lean on, for running them on a plain Postgres.
-- In CI the same tests also run on a real Supabase database, without this file.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
	id                 uuid primary key,
	email              text,
	raw_user_meta_data jsonb
);

create function auth.uid() returns uuid
language sql stable
as $$
	select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;

-- The defaults that leave every new function open to anyone holding the public key.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public
	grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
	grant execute on functions to anon, authenticated, service_role;
