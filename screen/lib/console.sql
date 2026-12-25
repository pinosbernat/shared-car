-- A phone reaches Supabase through its API, which reads and writes rows, calls the functions in
-- `public` and does nothing else. The console writes straight into Postgres, where anyone can also
-- change a setting, and two settings matter here: who you are, and `app.handover`, the one that lets
-- a car change owner. So the limit the API puts has to be put by hand.
--
-- None of this touches the tables or the rules.

revoke execute on function pg_catalog.set_config(text, text, boolean) from public;
revoke update on pg_catalog.pg_settings from public;
revoke create, temporary on database postgres from public;
