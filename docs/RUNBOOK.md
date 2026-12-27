# Runbook — Your NUST

How to operate the live site: what runs where, how to start, stop, update and scale it, how to check
it is healthy, how to back it up, how to roll back, and where to look when something breaks.

**Owner of this document:** Saniya (monitoring and operations).
Current as of **v1.2.0**, the three-service deployment. Verified against
[`deployment/README.md`](../deployment/README.md), the compose file and the nginx config on main,
and against the live site.

## Deployment at a glance

| Setting | Value |
|---|---|
| AWS region (everything lives here) | **`ap-south-1`** (Mumbai) |
| Site address | **https://yournust.duckdns.org** |
| EC2 instance | `i-073f80d829c459073` — `your-nust-server`, `t3.small` (2 vCPU, 2 GB), Ubuntu 24.04 |
| Elastic IP | `13.201.208.155` (must be released at teardown) |
| S3 bucket (uploads) | `your-nust-uploads-k7q3` |
| CloudFront | `https://d3pkzuwdrai0xn.cloudfront.net` (distribution `E1P8489MTV0Y4K`) |
| Repo on the server | `/home/ubuntu/your-nust/app` |
| Deployment folder | `/home/ubuntu/your-nust/deployment` (compose file, `.env`, `nginx/`) |
| Containers | `deployment-core-1`, `deployment-campus-1`, `deployment-matching-1`, `deployment-proxy-1` |
| Log groups | `/your-nust/core`, `/your-nust/campus`, `/your-nust/matching`, `/your-nust/nginx` |
| TLS | Let's Encrypt, auto-renewing. `http` 301-redirects to `https`. |
| SNS alert topic | `your-nust-alerts` (three confirmed Gmail subscribers) |
| AWS console sign-in | https://se-315.signin.aws.amazon.com/console (user `saniya`, MFA on) |

**Check the region selector reads `ap-south-1` (Mumbai) every time you open a service.** In any other
region the instance, the alarms and the log groups all look like they do not exist.

> **`/your-nust/app` is dead.** It was the single-container log group before v1.1.0. It still exists
> and still holds old data (so teardown must delete it), but nothing writes to it any more.

---

## 1. What runs where

Four containers on one EC2 instance. The three services are built from the **same image**; the
`SERVICE` environment variable decides which role a container plays.

| Container | Role | Answers | Log group | Copies |
|---|---|---|---|---|
| `deployment-core-1` | Sign-in, users, notifications, reports, admin — **and the website itself** | `/api/auth`, `/api/users`, `/api/notifications`, `/api/reports`, `/api/admin`, and everything not listed below | `/your-nust/core` | **Keep one.** Its sign-in rate limits are counted in memory, so a second copy would let people around them |
| `deployment-campus-1` | Cafeterias and Lost & Found, photo uploads to S3 | `/api/cafeterias`, `/api/lost-found` | `/your-nust/campus` | Scalable |
| `deployment-matching-1` | Projects, carpool, requests | `/api/projects`, `/api/carpool`, `/api/requests` | `/your-nust/matching` | Scalable |
| `deployment-proxy-1` | nginx — HTTPS, routing, the only thing reachable from the internet | ports 80 and 443 | `/your-nust/nginx` | One |

Supporting pieces: **MongoDB Atlas** (managed, *not* AWS — separate console and separate bill),
**S3 + CloudFront** for images, **SMTP over a project Gmail account** for outgoing mail (only `core`
sends email), **CloudWatch** for metrics and logs, **SNS** for alerts.

### Things that matter when operating it

- **Only `core` can take the whole site down.** The proxy declares `depends_on: core:
  service_healthy` — deliberately only `core`, so a problem in `campus` or `matching` cannot stop
  nginx from starting.
- **A `campus` or `matching` outage is contained.** nginx has `error_page 502 504 = @unavailable`
  on those routes, so those paths return a clean JSON `503 UNAVAILABLE` — *"This part of the site is
  briefly unavailable"* — while the rest of the site keeps working. Measured: `core` and `matching`
  held 100% availability while `campus` was killed.
- **Services talk to each other privately.** `matching` asks `core` to create notifications;
  `core` asks `campus` and `matching` for admin dashboard counts. They authenticate with a shared
  `INTERNAL_TOKEN`, and **nginx returns 404 for any `/internal` path**, so these calls cannot be
  made from the internet.
- **No service is published to the internet.** All three only `expose` port 5000 on the private
  Docker network. nginx is the single entry point, and the services trust exactly one proxy hop —
  putting anything else in front of nginx breaks client-IP logging and rate limiting.
- **Each service gets only the settings it needs.** `campus` never sees the SMTP password; `core`
  never gets the S3 bucket. A missing required setting **stops `docker compose` with a message
  naming it**, rather than producing a half-working site.
- **`.env` must contain `AWS_REGION`** — every container passes it to the `awslogs` log driver, so a
  missing value fails container start with a logging error that looks unrelated to configuration.
- **nginx picks up scaled copies within ~5 seconds** via Docker's DNS resolver (`valid=5s`), so
  `--scale` needs no nginx change.
- Known bottleneck from the v1.1.0 experiment: **`campus`**, because `/api/cafeterias/items` returns
  ~62 KB (328 menu items) and one Node process is a single thread. Running `campus` at 2 copies cut
  its median response time by 38%.
- **A `t3.small` holds about six containers.** Two extra copies cost roughly 320 MB.
- Security headers (HSTS, CSP allowing the CloudFront origin, `nosniff`, `Referrer-Policy`,
  `X-Frame-Options`) come from the **app** via helmet, not from nginx — so they are identical on all
  three services.

## 2. Getting a terminal on the server

**AWS console → EC2 → Instances → `your-nust-server` → Connect → Session Manager tab → Connect.**
No SSH key, no open port 22.

Session Manager logs you in as **`ssm-user`**, who cannot read `/home/ubuntu`. Switch user first:

```bash
sudo su - ubuntu
cd ~/your-nust/deployment
```

(Alternatively put `sudo` in front of each command, or use `sudo sh -c 'cd … && …'`. Switching to
`ubuntu` once is less error-prone.)

**Every command in this runbook is run from `~/your-nust/deployment`.**

## 3. Start, stop, restart and scale

```bash
# Check the compose file against .env without printing any secret
docker compose --env-file .env -f docker-compose.prod.yml config -q

# Start, or apply a changed compose file or new code
docker compose --env-file .env -f docker-compose.prod.yml up -d --build --remove-orphans

# What is running, and is it healthy?
docker compose --env-file .env -f docker-compose.prod.yml ps

# Stop everything (the site goes fully offline)
docker compose --env-file .env -f docker-compose.prod.yml down

# Update ONE service, others keep serving
docker compose --env-file .env -f docker-compose.prod.yml up -d --build --no-deps --force-recreate matching

# Run more copies of a service, then go back to one
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-recreate --scale campus=2
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-recreate --scale campus=1
```

Run `config -q` **before** any `up` that follows an edit — it catches a missing setting in a second,
instead of halfway through a rebuild.

> **After editing `.env`, use `up -d` — not `restart`.** A restart reuses the old environment values,
> so the change silently does nothing and you debug the wrong thing.

> **`--force-recreate` is required when redeploying the same code.** Without it Docker sees an
> identical image and does nothing at all, which looks exactly like a deploy that worked.

> **If Atlas is unreachable, `up -d` leaves the site completely offline.** `core` never becomes
> healthy, so the proxy never starts and visitors get a connection error rather than a page. Fix the
> database first, then `up -d` again. This is the one case where "the whole site is gone" does not
> mean the server is gone.

### 🚫 Never run the seeder against the live site

```
npm run seed        # EMPTIES THE PRODUCTION DATABASE FIRST
```

Development only. There is no undo beyond the backup in section 5.

## 4. Health check

```bash
curl -fsS https://yournust.duckdns.org/api/health
```

| Response | Meaning | What to do |
|---|---|---|
| `{"ok":true,"data":{"status":"up","db":"up"}}` | `core` and the database are healthy | Nothing |
| HTTP **503** `UNAVAILABLE` on `/api/health` | `core` is up, **Atlas is unreachable** | Section 7, "Health returns 503" |
| HTTP **503** `UNAVAILABLE` on `/api/cafeterias` or `/api/lost-found` only | **`campus` is down**, rest of the site fine | Section 7, "One service is down" |
| HTTP **503** on `/api/projects`, `/api/carpool` or `/api/requests` only | **`matching` is down**, rest of the site fine | Same |
| Connection refused / timeout on everything | `core` or the proxy is down | `docker compose ps`, then section 7 |
| Certificate warning in the browser | Renewal has failed | Real incident — tell Abdullah, log it |

Because `/api/health` is served by `core`, **it does not prove `campus` and `matching` are up.** For
a full check, request one path per service:

```bash
curl -fsS -o /dev/null -w "core     %{http_code}\n" https://yournust.duckdns.org/api/health
curl -fsS -o /dev/null -w "campus   %{http_code}\n" https://yournust.duckdns.org/api/cafeterias/items
curl -fsS -o /dev/null -w "matching %{http_code}\n" https://yournust.duckdns.org/api/projects
```

## 5. Backups

```bash
~/backup.sh          # on the server, as ubuntu
```

Writes to `~/backups` and **also tests the restore** — a run that ends with `RESTORE TEST PASSED`
proves the backup is usable, not merely present.

- Run it **before** any release, any `.env` change, and before teardown.
- A backup whose restore test fails is an incident — log it.
- Backups live on the instance, so they die with it. Copy the newest one off the server before
  teardown (see [`TEARDOWN.md`](TEARDOWN.md) step 0).

## 6. Releasing and rolling back

CI runs tests and a build. Automatic deploy exists but is off unless the repository variable `DEPLOY_ENABLED` is `true` (see [`deployment/README.md`](../deployment/README.md)). The steps below are the release by hand.

**Release:**

```bash
sudo su - ubuntu
cd ~/your-nust/deployment

~/backup.sh                                    # 1. wait for RESTORE TEST PASSED
git -C ../app fetch origin main                # 2. pull the code
git -C ../app merge --ff-only origin/main
                                               # 3. if the compose file changed, copy the new one here
docker compose --env-file .env -f docker-compose.prod.yml config -q
docker compose --env-file .env -f docker-compose.prod.yml up -d --build --remove-orphans
curl -fsS https://yournust.duckdns.org/api/health     # 4. must read status "up"
```

Then run the smoke test (`Saniya_Tasks.md`, Task 7).

**Roll back:** check the code out at the previous tag **and** put the previous compose file back,
then run the same `up -d --build --remove-orphans`.

> **Code and compose file must move together.** A newer compose file passes settings that older code
> does not understand, and older code can be missing a setting the new compose file requires. Rolling
> back only one of the two produces a failure that looks like neither.

Record every rollback in [`INCIDENT_LOG.md`](INCIDENT_LOG.md).

## 7. When something breaks

In order:

1. **Which paths fail?** That names the service — see the table in section 4. One service failing
   while the rest works is the normal, contained case.
2. **Which alarm fired?**
   | Alarm | Means |
   |---|---|
   | `your-nust-high-cpu` | CPU over 70% for 10 minutes — real load, or a runaway process |
   | `your-nust-disk-full` | Root disk over 80% — usually Docker images and logs piling up |
   | `your-nust-instance-down` | EC2 status check failing — the instance itself is unwell |

   These three watch **instance** metrics, so they are unaffected by the service split. None of them
   fires when a single service dies — that shows up as 503s on that service's paths.
3. **The right log group:** `/your-nust/core`, `/your-nust/campus`, `/your-nust/matching` for
   application errors; `/your-nust/nginx` for which URL returned which status.
4. **`docker compose ps`** — anything `exited` or `unhealthy`?
5. **`docker compose logs --tail=100 <service>`** on the server, if CloudWatch is lagging.

| Symptom | Likely cause | Fix |
|---|---|---|
| **One service is down** (503 JSON on its paths only) | Container stopped or crashed | `docker compose ps`, then `docker start deployment-<service>-1`, or `up -d --no-deps --force-recreate <service>` |
| A stopped container did **not** come back by itself | **`docker kill` counts as a manual stop**, so `restart: unless-stopped` does not apply. The policy covers crashes, OOM kills and Docker/host restarts | Start it by hand: `docker start deployment-campus-1` |
| `/api/health` returns 503 | Atlas unreachable: cluster paused, IP access list, wrong `MONGO_URI` | Atlas console. Database is **Anosh's** area |
| Whole site unreachable | `core` unhealthy (so the proxy never started), or the proxy is down | Fix `core` / the database first, then `up -d` |
| nginx config edited but nothing changed | **Compose does not recreate the proxy when only `nginx/default.conf` changes** | `docker restart deployment-proxy-1` |
| Redeploy "worked" but the code is unchanged | Docker saw an identical image | Add `--force-recreate` |
| Compose refuses to start, naming a setting | That required variable is missing from `.env` | Add it, then `config -q`, then `up -d` |
| Site loads, images broken | `ASSET_BASE_URL` wrong, or CloudFront/S3 permissions | Check `campus`'s settings; check the URL the API actually returns |
| Posting fails, "Cross-site request blocked" | `CLIENT_URL` ≠ the browser address exactly | Fix it, then **`up -d`** (not `restart`) |
| A config change had no effect | `restart` was used instead of `up -d` | `up -d` |
| No verification or reset emails | SMTP settings on `core`, or the sender | Only `core` sends mail. Note: mail from **SES never reached any `@seecs.edu.pk` address**; the project now sends from a Gmail account. Test with Gmail before assuming the mailer is broken |
| Disk alarm | Old Docker images and build layers | `docker system prune -f` (leaves running containers alone) |
| Certificate expired | Let's Encrypt renewal failed | Abdullah — do not re-issue it yourself |

If the instance itself is gone or unreachable, that is Abdullah's. Do not terminate or rebuild anything.

## 8. Who to contact

| Area | Person |
|---|---|
| Server, containers, deployment, releases, AWS account and IAM | **Abdullah** |
| Database (Atlas), S3 storage, backups | **Anosh** |
| Monitoring, alarms, logs, load testing, this runbook | **Saniya** |

Never post AWS passwords, SMTP credentials or the Atlas connection string in the group chat or in
GitHub. Send them privately.

## 9. Related documents

- [`../deployment/README.md`](../deployment/README.md) — the authoritative deployment guide
- [`AWS.md`](AWS.md) — production environment variables
- [`INCIDENT_LOG.md`](INCIDENT_LOG.md) — record of what went wrong
- [`TEARDOWN.md`](TEARDOWN.md) — shutting everything down after marking
- [`../experiment/EXPERIMENT_RESULTS.md`](../experiment/EXPERIMENT_RESULTS.md) — the v1.1.0 load
  experiment and operational scenarios
- [`loadtest.js`](loadtest.js) — the k6 script for the second set of load measurements
