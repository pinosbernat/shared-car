# Shared car

**Try it:** https://pinosbernat.github.io/shared-car/

Three people share one car in a fuel log app. Ana owns it, Ben shares it, and Cleo has nothing to do with it. The database decides what each of them can see and change.

On this page you can be any of the three and try to get past those rules: move the log to another car, delete someone else's fill-up, come back with an old invite link, or write your own SQL. You see what Postgres answers and the line of the rule that stopped you. Then you can take that rule out, send the same thing again, and see what it was there for.

It is real Postgres ([PGlite](https://pglite.dev), compiled to WebAssembly), running in your browser tab. Nothing you type is sent anywhere. The first visit downloads 6 to 10 MB, and on a phone Postgres can take 20 to 30 seconds to start.

![The same car as the owner, the guest and the stranger see it, and Postgres refusing what the guest just tried](screen/docs/screen.webp)

## What is in here

- [`supabase/migrations`](supabase/migrations): the rules. Row-level security policies, triggers and functions for Supabase, in four files. Start with [`0002_access.sql`](supabase/migrations/0002_access.sql).
- [`screen`](screen): the page. A static Next.js site. How it works out which rule it was is in [its README](screen/README.md).
- [`tests/support/supabase-stub.sql`](tests/support/supabase-stub.sql): the parts of Supabase the migrations expect, such as `auth.uid()` and its roles.

The rules come from an app of mine. The people, cars and stations are made up.

## Running it yourself

```
cd screen
npm ci
npm run build   # out/ is the whole site
npm start       # http://localhost:4173
```

You need Node 22.18 or later. The published site is the `gh-pages` branch: the `out/` folder and an empty `.nojekyll` file.
