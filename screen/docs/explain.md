# Five questions

**1. Why are the rules in the database and not in the app?**
Because the app is on somebody else's phone and can be changed. Whatever it sends, Postgres has the last word, row by row. On the page everybody has the same buttons for that reason: Ben can press “Delete” on a fill-up of Ana's, and it's the database that says no.

**2. Why triggers, if there are policies?**
A policy sees the row as it was or as it will be, never both. “The owner can't change” and “only whoever could put the mark can take it off” need both. Without the trigger, a guest makes the car theirs and then deletes it, and each step on its own looks right.

**3. Why do some rules skip the row instead of raising an error?**
The phone works offline and uploads up to a hundred rows in one statement. If one is refused, none of them gets in, and they are retried until the phone gives up. A phone that hadn't heard that a fill-up was deleted, or with its clock two minutes fast, is honest and must not be stuck because of it. So those are put right or skipped. Errors are for what the app never sends.

**4. How does the page know which rule it was?**
It asks. Postgres gives the function and the line when one raises an error. For the rest, the statement runs again with something taken away (the policies, one trigger, one line of a function) and is undone, to see what makes the difference. The page has no list of what should happen. The tests do, and check it against the page.

**5. Why can a guest set a fill-up to zero?**
Because they can correct it. Consumption is measured from one full tank to the next, so one wrong figure spoils the average for everybody and can't wait for whoever typed it. The price is that they can also ruin it, and nothing keeps what it said before. The way out is a history: a table with each version, written only by a trigger, and an undo for the owner. It isn't built.
