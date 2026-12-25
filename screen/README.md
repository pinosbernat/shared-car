# The screen

Three people ask one database about the same car: Ana, who owns it, Ben, who shares it, and Cleo, who has nothing to do with it. You can be any of them and try to get past the rules, with the buttons or with your own SQL. The page shows what Postgres answers and the lines of the migration that decided, and it lets you take that rule out and send the same thing again.

```
npm ci
npm run build      out/, a static page: any host will do, in any folder
npm run one-file   dist/shared-car.html, the same in one file that asks nothing of the network
npm start          http://localhost:4173, or open out/index.html with a double click
npm test           every person and every attempt, in Chrome (after building both)
```

It needs Node 22.18 or later to build it, and nothing on a server to run it.

## How it works

Postgres is [PGlite](https://pglite.dev), Postgres itself compiled to WebAssembly. The page applies the migrations in [`../supabase/migrations`](../supabase/migrations), read when it is built. There is no copy of them here, and a test compares what the page has with the files.

- [`lib/shared-car.ts`](lib/shared-car.ts): the database, what is sent and what each person sees. Start here.
- [`lib/which-rule.ts`](lib/which-rule.ts): finds out which rule it was.
- [`lib/rules.ts`](lib/rules.ts): finds the policies, triggers and grants in the text of the migrations.
- [`lib/console.sql`](lib/console.sql): the one thing the page adds to the database, and why.
- [`lib/attempts.ts`](lib/attempts.ts): what is ready to try.
- [`content/texts.ts`](content/texts.ts): every word on the page.

**Everything happens in one transaction.** Each thing you send is a savepoint, so starting over, or putting back a rule that was taken out, is going back to one. `alter table` goes back too.

**Which rule it was isn't written down anywhere.** Postgres doesn't always say, so the page takes something away, sends the same again, looks at what changes and undoes it:

- If a function raised the error, Postgres gives its name and the line.
- If a policy refused the row, the error only names the table. The statement runs without policies and returns each condition as a column. The ones that come out false are the ones in bold.
- If a policy left rows out, there is no error, so it counts them with and without the policy.
- If a trigger changed the row or skipped it, it tries with each trigger off.
- If a trigger did its part before the attempt, like withdrawing a link when somebody is removed, it repeats what the others did with each trigger off.
- If a function answers but doesn't tell, it tries without each of its conditions about who asks.

More in [five questions](docs/explain.md).

## What it isn't

- Signing in. On Supabase, who you are comes in a signed token. Here it is the panel you pick.
- The API. A phone can't send SQL: it reads and writes rows and calls the functions in `public`. The console takes any select, insert, update, delete or merge. What it doesn't take is changing who you are or a setting, because in raw SQL that would be enough to become the owner.
- The app's upsert. The buttons send short updates that can be read. The rules' own tests, which are not in this repository, use the upsert.
- Two connections. Two people opening one link at the same moment is covered by those tests, on a server.

A query that never ends freezes the tab, because Postgres runs in it. Reload the page.

The first visit downloads about 6 MB, compressed. `engine.js` is only for the double click: a page opened from a folder can't fetch the files next to it. The one-file version is 8.6 MB, runs in a frame with no permissions, and needs the page around it to allow WebAssembly (`wasm-unsafe-eval`).

Made with AI coding agents.
