# Runbook — Your NUST

How to operate the live site: what runs where, how to start and stop it, how to check it is
healthy, how to back it up, how to release a new version, how to roll back, and where to look when
something breaks.

**Owner of this document:** Saniya (monitoring and operations).
Deployment facts confirmed by Abdullah on 2026-12-12 and verified against the live site the same day.

> ### ⚠️ A three-service split is in progress
> Abdullah is splitting the single application container into **three services (core, campus and
> matching)** for the final demo. The site address, server, bucket, CloudFront distribution and
> region all **stay the same**, and the CloudWatch alarms do **not** need redoing. What changes:
> the container names, the number of log groups, and the compose and nginx files.
> **Sections marked 🔄 are written against the current single-app deployment and must be updated
> when Abdullah sends the new compose and nginx files.**

## Deployment at a glance

| Setting | Value |
|---|---|
| AWS region (everything lives here) | **`ap-south-1`** (Mumbai) |
| Site address | **https://yournust.duckdns.org** |
| EC2 instance | `i-073f80d829c459073` — name `your-nust-server`, type `t3.small`, IP `13.201.208.155` |
| S3 bucket (uploads) | `your-nust-uploads-k7q3` |
| CloudFront | `https://d3pkzuwdrai0xn.cloudfront.net` (distribution `E1P8489MTV0Y4K`) |
| Repo on the server | `/home/ubuntu/your-nust/app` |
| Compose file | `/home/ubuntu/your-nust/deployment/docker-compose.prod.yml` |
| nginx config | `/home/ubuntu/your-nust/deployment/nginx/default.conf` |
| TLS | Let's Encrypt, auto-renewing. `http` 301-redirects to `https`. |
| CloudWatch log groups | `/your-nust/app`, `/your-nust/nginx` |
| SNS alert topic | `your-nust-alerts` |
| AWS console sign-in | https://se-315.signin.aws.amazon.com/console (user `saniya`, MFA on) |

**Check the region selector reads `ap-south-1` (Mumbai) every time you open a service.** In any
other region the instance list, the alarms and the log groups all look empty.

The compose file and the nginx config **are not in this repository** — they live only on the server.
Abdullah sent copies as `Saniya_Server_Files.zip`; keep them alongside this runbook when working on it.
Both were read and checked against this runbook on 2026-12-12.

---

## 1. What runs where

| Layer | What it is | Where |
|---|---|---|
| TLS + reverse proxy | nginx — terminates HTTPS, redirects `http`, forwards to the app | 🔄 container `deployment-proxy-1` |
| Application | One Node 24 container: Express API **and** the built React site, port `5000` | 🔄 container `deployment-app-1` |
| Database | MongoDB Atlas — managed, **not** AWS: separate console, separate bill | Atlas cloud |
| Image uploads | S3 `your-nust-uploads-k7q3`, served via CloudFront `E1P8489MTV0Y4K` | AWS `ap-south-1` |
| Email | SES over SMTP — sign-up verification, password reset | AWS |
| Metrics, logs, alarms | CloudWatch, plus the CloudWatch agent for memory and disk | AWS |
| Alert delivery | SNS `your-nust-alerts` → email to all three of us | AWS |

Notes that matter when operating it:

- The app image is built from `Dockerfile` in this repo: a two-stage build that compiles the client,
  then runs the server with production dependencies only. It `EXPOSE`s `5000` and carries its own
  `HEALTHCHECK` polling `/api/health` every 30s — so a **database** outage surfaces as an
  **unhealthy container**.
- The app serves the React site itself (SPA fallback) when `NODE_ENV=production`. There is no
  separate static-hosting layer.
- Production environment variables: [`AWS.md`](AWS.md). Two easy traps — `CLIENT_URL` must match the
  browser address **exactly** (`https://yournust.duckdns.org`, no trailing slash) or posting fails
  with "Cross-site request blocked"; and with `S3_BUCKET` set, `AWS_REGION` and `ASSET_BASE_URL`
  must be set too, or **the server refuses to start**.
- The app holds **no AWS access keys**. S3 permission comes from the EC2 instance role
  (`s3:PutObject`, `s3:DeleteObject` on `uploads/*`). Never add keys to `.env` to "fix" an upload error.
- The certificate renews itself. If HTTPS ever warns about expiry, that is a real incident — check
  the renewal timer on the server rather than waiting it out. certbot runs on the **host** (not in a
  container), writes its challenge files to `deployment/certbot/www`, and nginx mounts
  `/etc/letsencrypt` read-only.
- **The app container is not reachable from the internet.** Compose `expose`s port 5000 on the
  private Docker network only; nginx is the single published entry point (80 and 443). Keep it that
  way — the app trusts exactly one proxy hop, so putting anything else in front of it breaks client
  IP logging and rate limiting.
- **Container logs reach CloudWatch through Docker's `awslogs` driver, not the CloudWatch agent.**
  Both services declare it in the compose file with `awslogs-create-group: "true"`, which is why the
  log groups already exist. The CloudWatch agent you install (Task 2) is **only** for memory and
  disk metrics — the two things AWS cannot see from outside the instance.
- **`.env` must contain `AWS_REGION`.** The compose file passes it straight to the logging driver as
  `${AWS_REGION}`, so if it is missing or empty the containers fail to start with a logging-driver
  error that looks nothing like a config problem.
- nginx allows request bodies up to `3m` while the app caps images at 2 MB, so an oversized upload is
  rejected by the app with a proper message rather than by nginx with a bare 413.
- Verified live on 2026-12-12: HSTS (`max-age=31536000; includeSubDomains`), a CSP that whitelists
  the CloudFront origin for images, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`
  and `X-Frame-Options: SAMEORIGIN` are all being sent. Security headers come from the **app**
  (helmet), not from nginx — so they travel with the app container through the service split.

## 2. Getting a terminal on the server

**AWS console → EC2 → Instances → `your-nust-server` → Connect → Session Manager tab → Connect.**
No SSH key, no open port 22.

**Run these two lines first, every session — the docker commands fail without them:**

```bash
sudo su - ubuntu
cd ~/your-nust/deployment
```

Session Manager drops you in as `ssm-user`, which is not the user that owns the Docker setup.

## 3. 🔄 Start, stop and restart

Run from `~/your-nust/deployment`, after the two lines above.

```bash
# start, or pick up a changed .env or compose file
docker compose --env-file .env -f docker-compose.prod.yml up -d

# stop everything (the site goes fully offline)
docker compose --env-file .env -f docker-compose.prod.yml down

# restart just the application container
docker compose --env-file .env -f docker-compose.prod.yml restart app

# what is running, and is it healthy?
docker compose --env-file .env -f docker-compose.prod.yml ps
```

> **After editing `.env`, use `up -d` — not `restart`.** A restart reuses the old environment
> values, so the change silently does nothing and you end up debugging the wrong thing.

`down` stops nginx too, so prefer `restart app` for an app-only problem. Uploaded images and
database contents live in S3 and Atlas, so both survive either command.

> **If Atlas is down, `up -d` leaves the site completely offline.** The proxy declares
> `depends_on: app: condition: service_healthy`, and the app's health check fails while the database
> is unreachable — so nginx never starts, and visitors get a connection error rather than a page.
> Fix the database first, then `up -d` again. This is the one failure mode where "the site is
> totally gone" does **not** mean the server is gone.

### 🚫 Never run the seeder against the live site

```
npm run seed        # DESTROYS THE PRODUCTION DATABASE
```

It wipes the database before inserting. It is a development command only. There is no undo beyond
the backup in section 5.

## 4. Health check

```bash
curl -fsS https://yournust.duckdns.org/api/health
```

| Response | Meaning | What to do |
|---|---|---|
| `{"ok":true,"data":{"status":"up","db":"up"}}` | Healthy | Nothing |
| HTTP **503** `UNAVAILABLE` "Database not connected" | App running, **Atlas unreachable** | Section 7, "Health returns 503" |
| Connection refused / timeout | App or proxy is down | `docker compose ps`, then section 7 |
| Certificate warning in the browser | Renewal has failed | Real incident — tell Abdullah, log it |

Verified 2026-12-12: `HTTP 200`, `status: up`, `db: up`, ~0.5s response; `http` → `https` 301.

## 5. Backups

```bash
~/backup.sh          # on the server, as ubuntu
```

It writes to `~/backups` and **also tests the restore**, so a clean run proves the backup is usable
rather than merely present.

- Run it **before** any release, any `.env` change, and before teardown.
- A backup whose restore test fails is an incident — log it.
- Backups live on the instance, so they disappear with it. Copy the latest one off the server
  before teardown (see [`TEARDOWN.md`](TEARDOWN.md) step 0).

## 6. 🔄 Release a new version, and roll back

> **Pending the three-service split.** The commands below are the current single-app procedure.
> Re-verify them against Abdullah's new compose file before relying on them for the demo.

Nothing is automatic; CI only runs tests and a build.

**Release:**

```bash
sudo su - ubuntu
~/backup.sh                                            # 1. back up first
cd ~/your-nust/app && git fetch --tags
git tag --list | tail -5                               # 2. note the tag you are coming FROM
git checkout <new tag>
cd ~/your-nust/deployment
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
curl -fsS https://yournust.duckdns.org/api/health      # 3. must read status "up"
```

Then run the smoke test (`Saniya_Tasks.md`, Task 7).

**Roll back** — the same thing with the tag you noted:

```bash
cd ~/your-nust/app && git checkout <previous tag>
cd ~/your-nust/deployment
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
curl -fsS https://yournust.duckdns.org/api/health
```

Record every rollback in [`INCIDENT_LOG.md`](INCIDENT_LOG.md).

## 7. When something breaks

In order:

1. **`/api/health`** — separates "app down" from "database down" in one request (section 4).
2. **Which alarm fired** tells you where to look:
   | Alarm | Means |
   |---|---|
   | `your-nust-high-cpu` | CPU over 70% for 10 minutes — real load, or a runaway process |
   | `your-nust-disk-full` | Disk over 80% — usually Docker images and logs piling up |
   | `your-nust-instance-down` | EC2 status check failing — the instance itself is unwell |
3. **CloudWatch log groups** — `/your-nust/app` for application errors and stack traces,
   `/your-nust/nginx` for request-level problems (which URL, which status).
   Note the difference in volume: **nginx records every request, the app records only startup and
   errors.** So a quiet `/your-nust/app` means no errors, not a broken logger — and anything needing
   per-request evidence (the load test) must come from the nginx group. Each app log stream
   corresponds to one container start, which makes the stream list a rough restart history.
4. **`docker compose ps`** — any container `exited` or `unhealthy`?
5. **`docker compose logs --tail=100 app`** on the server, if CloudWatch is lagging.

| Symptom | Likely cause | Fix |
|---|---|---|
| Health returns 503 | Atlas unreachable: cluster paused, IP access list, or wrong `MONGO_URI` | Check the Atlas console. Database is **Anosh's** area. |
| Site loads, images broken | `ASSET_BASE_URL` wrong, or CloudFront/S3 permissions | Compare `.env` to `AWS.md`; check the URL the API actually returns |
| Posting fails, "Cross-site request blocked" | `CLIENT_URL` ≠ the browser address exactly | Fix `CLIENT_URL`, then **`up -d`** (not `restart`) |
| Container exits immediately | `S3_BUCKET` set without `AWS_REGION` or `ASSET_BASE_URL` | Set both — the server refuses to start otherwise |
| A config change had no effect | `restart` was used instead of `up -d` | `up -d` |
| No verification or reset emails | SES SMTP settings, or sender not verified | Check `SMTP_*` and `MAIL_FROM`. **Known broken as of 2026-12-12 — Abdullah is fixing sign-up email.** |
| Disk alarm | Old Docker images and build layers | `docker system prune -f` (leaves running containers alone) |
| Certificate expired | Let's Encrypt renewal failed | Abdullah — do not re-issue it yourself |

If the instance itself is gone or unreachable, that is Abdullah's. Do not terminate or rebuild anything.

## 8. Who to contact

| Area | Person |
|---|---|
| Server, containers, deployment, releases, AWS account and IAM, the service split | **Abdullah** |
| Database (Atlas), S3 storage, backups | **Anosh** |
| Monitoring, alarms, logs, load testing, this runbook | **Saniya** |

Never post AWS passwords, SMTP credentials or the Atlas connection string in the group chat or in
GitHub. Send them privately.

## 9. Related documents

- [`AWS.md`](AWS.md) — production environment variables
- [`INCIDENT_LOG.md`](INCIDENT_LOG.md) — record of what went wrong
- [`TEARDOWN.md`](TEARDOWN.md) — shutting everything down after marking
