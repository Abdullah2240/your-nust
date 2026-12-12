# Runbook — Your NUST

How to operate the live site: what runs where, how to start and stop it, how to check it is
healthy, how to release a new version, how to roll back, and where to look when something breaks.

**Owner of this document:** Saniya (monitoring and operations).
**Values marked `<TBD>` are filled in once Abdullah confirms them** — they are deployment facts, not guesses.

| Setting | Value |
|---|---|
| AWS region (everything lives in this one region) | `<TBD: region>` |
| Site address | `<TBD: https://…>` |
| EC2 instance ID | `<TBD: i-…>` |
| S3 bucket (uploads) | `<TBD: bucket name>` |
| CloudFront address (serves the bucket) | `<TBD: https://….cloudfront.net>` |
| SNS alert topic | `your-nust-alerts` |

---

## 1. What runs where

| Layer | What it is | Where it lives |
|---|---|---|
| Web server / reverse proxy | nginx container — terminates HTTPS and forwards to the app | EC2, `docker compose` service `nginx` |
| Application | One Node 24 container: Express API **and** the built React site, on port `5000` | EC2, `docker compose` service `app` |
| Database | MongoDB Atlas (managed, **not** AWS — separate console and separate bill) | Atlas cloud |
| Image uploads | S3 bucket, served through CloudFront | AWS |
| Email | SES over SMTP (sign-up verification, password reset) | AWS |
| Metrics, logs, alarms | CloudWatch — plus the CloudWatch agent on the instance for memory and disk | AWS |
| Alert delivery | SNS topic `your-nust-alerts` → email to all three of us | AWS |

Notes that matter when operating it:

- The app image is built from `Dockerfile` in this repo: a two-stage build that compiles the client
  with `npm run build`, then runs the server with production dependencies only. It `EXPOSE`s `5000`
  and carries its own `HEALTHCHECK` that polls `/api/health` every 30s.
- The app serves the React site itself (SPA fallback) when `NODE_ENV=production` and
  `client/dist` exists. There is no separate static-hosting layer.
- Production environment variables are documented in [`AWS.md`](AWS.md). Two rules from it are easy
  to trip over: `CLIENT_URL` must match the browser address **exactly** or posting fails with
  "Cross-site request blocked"; and if `S3_BUCKET` is set then `AWS_REGION` and `ASSET_BASE_URL`
  must be too — **the server refuses to start otherwise**.
- The app holds **no AWS access keys**. It gets S3 permission from the EC2 instance role
  (`s3:PutObject`, `s3:DeleteObject` on `uploads/*`). Never add keys to `.env` to "fix" an upload error.

## 2. Getting a terminal on the server

Use Session Manager — no SSH key, no open port 22:

**AWS console → EC2 → Instances → select the instance → Connect → Session Manager tab → Connect.**

Check the region in the top-right corner first. In the wrong region the instance list looks empty.

## 3. Start, stop and restart

Run from the directory holding `docker-compose.prod.yml` on the server.

```bash
# start (or pick up a changed .env / compose file)
docker compose --env-file .env -f docker-compose.prod.yml up -d

# stop everything
docker compose --env-file .env -f docker-compose.prod.yml down

# restart just the application container
docker compose --env-file .env -f docker-compose.prod.yml restart app

# what is running, and is it healthy?
docker compose --env-file .env -f docker-compose.prod.yml ps
```

`down` stops nginx too, so the site goes **fully offline** — prefer `restart app` for an app-only
problem. Uploaded images and database contents live in S3 and Atlas, so they survive either.

## 4. Health check

```bash
# on the server
curl -fsS http://localhost/api/health
```

Or open `<TBD: site address>/api/health` in a browser.

| Response | Meaning | What to do |
|---|---|---|
| `{"ok":true,"data":{"status":"up","db":"up"}}` | Healthy | Nothing |
| HTTP **503** `UNAVAILABLE` — "Database not connected" | App is running, **Atlas is unreachable** | Go to section 6, "Database unreachable" |
| Connection refused / timeout | App or nginx is down | `docker compose ps`, then section 6 |

The endpoint deliberately reports unhealthy while the database is unreachable, which is also what
the container's own `HEALTHCHECK` watches — so a database outage shows up as an unhealthy container.

## 5. Release a new version, and roll back

The deploy is "check out a tag and rebuild". Nothing is automatic; CI only runs tests and a build.

**Release:**

```bash
cd <TBD: repo directory on the server>
git fetch --tags
git checkout <new tag>
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
curl -fsS http://localhost/api/health          # must return status "up"
```

Then run the smoke test (`Saniya_Tasks.md`, Task 7) against the live site.

**Roll back** — same thing with the previous tag:

```bash
git checkout <previous tag>
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
curl -fsS http://localhost/api/health
```

Record what happened in [`INCIDENT_LOG.md`](INCIDENT_LOG.md) whenever a rollback is needed.

Before releasing: note the tag you are coming **from**, so the rollback target is never in doubt.

## 6. When something breaks

Start here, in order:

1. **`/api/health`** — distinguishes "app down" from "database down" in one request (section 4).
2. **Alarm email** — which of the three alarms fired tells you where to look:
   | Alarm | Means |
   |---|---|
   | `your-nust-high-cpu` | CPU above 70% for 10 minutes — real load, or a runaway process |
   | `your-nust-disk-full` | Disk above 80% — usually Docker images and logs piling up |
   | `your-nust-instance-down` | EC2 status check failing — the instance itself is unwell |
3. **CloudWatch log groups** — `/your-nust/app` for application errors and stack traces,
   `/your-nust/nginx` for request-level problems (which URL, which status code).
4. **`docker compose ps`** — is a container `exited` or `unhealthy`?
5. **`docker compose logs --tail=100 app`** on the server, if CloudWatch is behind.

Common cases:

| Symptom | Likely cause | Fix |
|---|---|---|
| Health check returns 503 | Atlas unreachable: cluster paused, IP access list, or wrong `MONGO_URI` | Check the Atlas console (cluster running? IP allowed?). Contact Anosh — database is his area. |
| Site loads, images are broken | `ASSET_BASE_URL` wrong, or CloudFront/S3 permissions | Compare `.env` against `AWS.md`; check the image URL actually returned by the API |
| Posting fails, "Cross-site request blocked" | `CLIENT_URL` does not exactly match the browser address | Fix `CLIENT_URL` in `.env`, then `up -d` |
| Container won't start, exits immediately | `S3_BUCKET` set without `AWS_REGION` or `ASSET_BASE_URL` | Set both; the server refuses to start without them |
| No verification or reset emails | SES SMTP settings, or sender not verified in SES | Check `SMTP_*` and `MAIL_FROM`; an empty `SMTP_HOST` just prints mail to the log |
| Disk alarm | Old Docker images and build layers | `docker system prune -f` (removes unused images, not running containers) |

If the instance itself is gone or unreachable, that is Abdullah's — do not terminate or
rebuild anything.

## 7. Who to contact

| Area | Person |
|---|---|
| Server, containers, deployment, releases, AWS account and IAM | **Abdullah** |
| Database (Atlas), S3 storage, backups | **Anosh** |
| Monitoring, alarms, logs, load testing, this runbook | **Saniya** |

Never post AWS passwords, SMTP credentials or the Atlas connection string in the group chat or in
GitHub. Send them privately.

## 8. Related documents

- [`AWS.md`](AWS.md) — production environment variables
- [`INCIDENT_LOG.md`](INCIDENT_LOG.md) — record of things that went wrong
- [`TEARDOWN.md`](TEARDOWN.md) — shutting everything down after marking, so we stop paying
