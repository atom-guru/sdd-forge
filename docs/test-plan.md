# A test suite for SDD Forge

This repository has **no tests**. Not few — none. The trust centre next door
has 280, and the difference is not diligence: it is that the trust centre
put its guarantees in the database, where they can be stated, and this one
put them in conventions, where they can only be remembered.

That is the thing to fix first, and tests alone will not fix it.

## What makes the trust centre's suite worth copying

Three habits, in order of how much they earn:

1. **The guarantee lives in the database.** Row-level security means "a
   client cannot read another client's documents" is enforced by Postgres on
   every query, including the one somebody writes next year in a hurry. The
   tests state the claim; the schema keeps it.
2. **Negative tests assert on outcomes, not exceptions.** A policy-filtered
   `DELETE` deletes nothing and raises nothing. A test written as
   `pytest.raises(...)` would pass against a schema with no policies at all.
   Every "cannot" test checks the row is still there.
3. **Mutation checks.** After writing a test, remove the thing it protects
   and confirm it fails. Several tests here looked fine and protected
   nothing until that was done.

## The gap, measured

| | SDD Forge | Trust centre |
|---|---|---|
| Tests | 0 | 280 |
| Tenant isolation | `requireOrg()`, by convention | Postgres RLS |
| Files in the route layer querying the database directly | 41 | n/a |
| Server actions (the write surface) | 57 | 25 POST routes |
| Page segments | 22 | 9 staff GETs |

`src/lib/tenant.ts` opens with "The only door into tenant data… so no route
ever has to remember to add `where org_id = ...` itself." That is a good
design and an accurate comment. It is also an honour system across 41 files.
One query that takes an id from the URL without going through the door, and
one customer reads another's system description — the document that says
exactly how their security works.

## Priority

Ordered by what it costs to be wrong, not by what is easy.

### 1. Tenant isolation — before anything else

The failure that ends the product. Write these as integration tests against
a real Postgres, seeding **two** organisations every time and asserting the
second cannot be reached:

- every route segment under `/o/[org]/` with another org's slug
- every one of the 57 server actions called with an id belonging to org B
  while authenticated as org A — the ids are in the arguments, which is
  precisely why this is reachable
- `requireProject()` with a project id from another org
- an invitation accepted by somebody who is already in a different org
- a signed-out caller on every action

**Then make it structural.** Add Postgres RLS and a non-owner role the way
`db/004_row_level_security.sql` does next door, so the convention becomes a
constraint. The tests above then protect a wall rather than a habit, and the
41 direct queries stop being 41 chances to forget.

### 2. The checks — cheapest coverage in the repository

`src/lib/checks/rules/` is four files of pure functions over a parsed
document: `documents.ts`, `language.ts`, `public.ts`, `structure.ts`. No
database, no network, no session. Each rule has an id like
`matrix.contradiction`, so each gets a table of inputs and the ids it should
and should not raise.

This is also where regressions are least visible to a human reader — a rule
that silently stops firing produces a clean report, which looks like good
news.

### 3. The fetcher — good code, undefended

`src/lib/public/fetch.ts` is the most security-sensitive file here and it is
carefully written: it resolves DNS itself, rejects private and reserved
ranges, connects to the resolved address rather than the hostname to close
the rebinding window, re-checks every redirect, and caps time and hops. All
of that reasoning is in comments and none of it is in a test.

The trust centre shipped the same class of bug — a domain check that
followed redirects with no private-address guard — and a review caught it.
Here there is nothing to catch it if a refactor drops a line. Test: literal
IPs, `localhost`, `*.internal`, a name resolving to `169.254.169.254`, a
public page redirecting into a private range, a redirect loop, a slow
server, an oversized body.

### 4. Sessions, roles and invitations

`currentUser()` rejects a session whose `tokenVersion` no longer matches —
that is the sign-everybody-out mechanism and nothing proves it works. Also:
role ranking in `roles.ts` (every action asserted at every role, including
the one below the one it needs), invitation expiry and reuse, and
`signup.ts`'s `maySignIn` — which already has careful logic and, until this
week, was not even switched on in production.

### 5. Parsers and export

`src/lib/parse/` and `src/lib/export/docx.ts` handle uploaded `.docx`,
`.xlsx` and PDF. Fixture-driven: a handful of small real files committed
under `tests/fixtures/`, plus the malformed cases — an empty file, a
password-protected one, a spreadsheet whose header row is not the first row,
a PDF that is a scan. Assert on extracted structure, not on exact strings.

## How to run it

Vitest, and a real Postgres rather than a mock. Copy the trust centre's
`conftest.py` arrangement: the suite applies `drizzle/` to a scratch database
at session start, so the tests run against the schema the migrations
actually produce. Mocking the database here would test the mock, and the
question being asked — does another org's row come back — is a question only
a database can answer.

Two fixtures carry most of the weight: one that seeds two orgs with a
project each, and one that returns a caller authenticated as a given user.

## Discipline

A test that has never failed has never been checked. After each of the
isolation tests above, remove the `where` clause it protects and confirm it
goes red. Where it does not, the test is describing something other than
what it claims.
