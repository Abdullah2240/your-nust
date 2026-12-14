# Deployment

How Your NUST runs in production: three services and an Nginx proxy on one EC2 instance, started with Docker Compose.

| File | What it is |
|---|---|
| `docker-compose.prod.yml` | The three services (`core`, `campus`, `matching`) and the Nginx proxy |
| `nginx/default.conf` | HTTPS, and which service answers which path |

Not in this repository, on purpose: the server's `.env` file (it holds secrets), the Let's Encrypt certificates (certbot keeps them on the host) and the backup script.

## Services

| Service | Answers | Log group | Copies |
|---|---|---|---|
| `core` | `/api/auth`, `/api/users`, `/api/notifications`, `/api/reports`, `/api/admin`, and the website | `/your-nust/core` | Keep **one**: its sign-in rate limits are counted in memory |
| `campus` | `/api/cafeterias`, `/api/lost-found` (photo uploads go to S3) | `/your-nust/campus` | Can be scaled |
| `matching` | `/api/projects`, `/api/carpool`, `/api/requests` | `/your-nust/matching` | Can be scaled |
| `proxy` | Nginx on ports 80 and 443, the only thing reachable from the internet | `/your-nust/nginx` | One |

All three services are built from the same image (`Dockerfile` in the repository root). The `SERVICE` setting picks which one a container runs. They call each other over the private Docker network with a shared `INTERNAL_TOKEN`:

- `matching` asks `core` to create notifications (`POST /internal/notifications`).
- `core` asks `campus` and `matching` for the admin dashboard numbers (`GET /internal/counts`).

Nginx never forwards `/internal` paths, so these calls cannot be made from the internet.

## Settings

The compose file reads these from the `.env` file next to it and gives each service only what it needs. A required setting that is missing stops `docker compose` with a message naming it.

| Setting | core | campus | matching | What it is |
|---|---|---|---|---|
| `MONGO_URI` | yes | yes | yes | MongoDB Atlas connection string |
| `JWT_SECRET` | yes | yes | yes | Signs and checks sign-in cookies; must be the same everywhere |
| `CLIENT_URL` | yes | yes | yes | The site address, exactly as in the browser, no trailing slash |
| `INTERNAL_TOKEN` | yes | yes | yes | Long random value shared by the services for calls between them |
| `S3_BUCKET` | | yes | | Bucket for photo uploads |
| `AWS_REGION` | logs | yes | logs | Region; also used by the log driver for every container |
| `ASSET_BASE_URL` | optional | yes | | CloudFront address photos are shown from |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | optional | | | Outgoing email; only `core` sends mail |

Set directly in the compose file, not in `.env`: `SERVICE`, `NODE_ENV`, `PORT`, `CORE_URL`, `CAMPUS_URL`, `MATCHING_URL`.

AWS access keys are never set anywhere. Photo uploads use the instance's IAM role.

## Folder layout on the server

```
~/your-nust/app/          a clone of this repository (the Dockerfile is here)
~/your-nust/deployment/   docker-compose.prod.yml, .env and nginx/ (copy this folder's files here)
```

Run every command below from `~/your-nust/deployment`. In a Session Manager terminal you arrive as `ssm-user`, who cannot open `/home/ubuntu`: put `sudo` in front, or use `sudo sh -c 'cd ... && ...'`.

## Commands

```bash
# Check the compose file against .env without printing any secret
docker compose --env-file .env -f docker-compose.prod.yml config -q

# Start, or apply a changed compose file or code (rebuilds the image)
docker compose --env-file .env -f docker-compose.prod.yml up -d --build --remove-orphans

# What is running, and is it healthy?
docker compose --env-file .env -f docker-compose.prod.yml ps

# Update one service on its own (the others keep serving)
docker compose --env-file .env -f docker-compose.prod.yml up -d --build --no-deps --force-recreate matching

# Run more copies of a service, then go back to one
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-recreate --scale campus=2
docker compose --env-file .env -f docker-compose.prod.yml up -d --no-recreate --scale campus=1
```

After editing `.env`, use `up -d`, not `restart`: a restart keeps the old values.

## Releasing and rolling back

1. Run the backup script and wait for `RESTORE TEST PASSED`.
2. Pull the code: `git -C ../app fetch origin main && git -C ../app merge --ff-only origin/main`.
3. If the compose file changed, copy the new one here and run the `config -q` check.
4. `up -d --build --remove-orphans`, then check `https://<your site>/api/health`.

To roll back, check the code out at the previous tag and put the previous compose file back, then run the same `up -d --build --remove-orphans`. Code and compose file must go back together, because a newer compose file passes settings an older version of the code does not know about, and the other way round.

## Things that catch people out

- **Nginx does not reload by itself.** Compose does not recreate the proxy when only `nginx/default.conf` changes. Restart it: `docker restart deployment-proxy-1`.
- **`docker kill` counts as a manual stop**, so the `restart: unless-stopped` policy does not bring the container back. The policy covers crashes, out-of-memory kills and a restart of Docker or the machine. A container stopped by hand is started with `docker start <name>`.
- **Never run the seed script in production.** It empties the database first.
- **Starting the stack while Atlas is unreachable leaves the site offline.** `core` never becomes healthy, and the proxy only starts once `core` is healthy. Fix the database first, then run `up -d` again.
- Container names follow the folder name: `deployment-core-1`, `deployment-campus-1`, `deployment-matching-1`, `deployment-proxy-1`.
