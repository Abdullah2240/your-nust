# Incident log — Your NUST

Every time something goes wrong on the live site, add a row. An incident is anything users would
notice: the site down or erroring, images not loading, emails not arriving, logins failing — and
also anything that fired an alarm, even if users never noticed.

**Owner:** Saniya (monitoring). Anyone on the team may add a row; fill in what you know and leave
the rest blank rather than guessing.

## How to fill a row

| Column | What to write |
|---|---|
| **Date and time** | When it *started*, with the timezone (we use PKT). Approximate is fine — say so. |
| **What happened** | One plain sentence. "The site returned 503 for about 10 minutes." |
| **How it was noticed** | Alarm email (`your-nust-high-cpu`), a team member, a user, or the smoke test. This tells us whether our monitoring is actually working. |
| **Impact on users** | Who could not do what, and for how long. "Nobody could sign in for ~10 min." Write "none" if it was caught before users saw it. |
| **Fix** | What was actually done — not what should have been done. Include the command if there was one. |
| **Prevention** | The change that stops a repeat: an alarm, a config fix, a check added to the runbook. "Nothing yet" is an honest answer. |

Two rules: write the row **the same day**, while the detail is still fresh, and never write a
password, connection string or token into this file.

## Incidents

*No incidents recorded yet.*

| # | Date and time (PKT) | What happened | How it was noticed | Impact on users | Fix | Prevention |
|---|---|---|---|---|---|---|
| | | | | | | |

## What a filled row looks like

Illustration only — this is **not** a real incident, delete nothing above on its account:

> **1 · 2026-12-14 21:40 · Images stopped loading on Lost & Found.** Noticed by Saniya during the
> post-release smoke test (Task 7), not by an alarm. Impact: all uploaded photos showed as broken
> for ~15 minutes; the rest of the site worked. Fix: `ASSET_BASE_URL` in `.env` on the server was
> missing the `https://` prefix; corrected it and ran
> `docker compose --env-file .env -f docker-compose.prod.yml up -d`. Prevention: added the broken-image
> case to the runbook's troubleshooting table, and the smoke test now checks a photo renders before a
> release is called done.

Notice what makes that row useful: it says monitoring did **not** catch it, which is itself a
finding worth reporting.

## Related documents

- [`RUNBOOK.md`](RUNBOOK.md) — how to operate the site and what to check when it breaks
- [`TEARDOWN.md`](TEARDOWN.md) — shutting everything down after marking
