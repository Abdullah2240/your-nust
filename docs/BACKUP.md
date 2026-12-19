# Your NUST: Backup and Restore Test

Owner: Anosh

## Why we back up by hand

Our database is on the free Atlas tier (M0). The free tier has no automatic backups, so we take backups ourselves with MongoDB's own tool, `mongodump`. A backup is only useful if it can be restored, so the same script also proves each backup works.

## What `~/backup.sh` does

The script lives on the server (`your-nust-server`) in the `ubuntu` user's home folder. It does these steps:

1. **Dump:** runs `mongodump` inside a temporary `mongo:8` Docker container. It connects to the live database using `MONGO_URI` from `~/your-nust/deployment/.env`, so no password is typed or stored in the script.
2. **Save:** writes one compressed archive to `~/backups/yournust-YYYY-MM-DD-HHMM.gz` and prints its path and size. The file is created with `umask 077`, so only the `ubuntu` user can read it.
3. **Restore test:** starts a second, throwaway MongoDB container (`restoretest`) and runs `mongorestore` into it from the archive. The live Atlas database is never written to.
4. **Check:** prints every restored collection with its document count.
5. **Clean up:** removes the throwaway container automatically (`trap ... EXIT`), even if something fails.
6. Prints `RESTORE TEST PASSED` at the end. If any step fails, the script stops (`set -euo pipefail`) and this line does not appear.

## How to run it

1. AWS console, region **Asia Pacific (Mumbai) ap-south-1**.
2. **EC2 > Instances > your-nust-server > Connect > Session Manager > Connect**.
3. In the terminal:

```bash
sudo su - ubuntu
~/backup.sh
```

4. Wait for `RESTORE TEST PASSED`.

## Where backups are stored

- On the server, in `~/backups` (the `ubuntu` user's home folder).
- **Not in the S3 bucket.** Everything in the bucket can be opened through CloudFront, so a backup there would not be private.

To list them:

```bash
ls -lh ~/backups
```

## Result of my test runs

### Run 2 (after the site had real users): 14 December 2026, 20:34

| Item | Value |
|---|---|
| Backup file | `~/backups/yournust-2026-12-14-2034.gz` |
| File size | 10474 bytes |
| Restore test | PASSED |

| Collection | Documents |
|---|---|
| alloweddomains | 5 |
| interestrequests | 0 |
| lostitems | 2 |
| menuitems | 328 |
| notifications | 0 |
| projects | 0 |
| reports | 0 |
| rides | 0 |
| users | 3 |

The backup grew from 9681 to 10474 bytes and the restored copy now holds real data (3 users, 2 lost items), which shows the backup captures live data and the restore brings it back.

### Run 1 (first test, empty site): 12 December 2026, 18:08

| Item | Value |
|---|---|
| Backup file | `~/backups/yournust-2026-12-12-1808.gz` |
| File size | 9681 bytes |
| Restore test | PASSED |

Restored counts: alloweddomains 5, menuitems 328, and 0 in every other collection (users, lostitems, interestrequests, notifications, projects, reports, rides), because nobody had signed up yet.

### Screenshot: running the backup (run 1)

Run from Session Manager on `your-nust-server`. It shows the backup file, the restored collections with counts, and `RESTORE TEST PASSED`.

![Backup run output](screenshots/backup-run.png)

### Screenshot: the backup script

`cat ~/backup.sh` on the server.

![Contents of backup.sh](screenshots/backup-script.png)

## Notes

- The free tier does not allow the `--oplog` or `--dumpDbUsersAndRoles` options, and the `admin` database must not be dumped or restored. The script does none of these.
- Never put the connection string or password in chat, GitHub or this file. It stays only in the server's `.env` file.
- A real recovery (restoring into the live database) should only be done together with Abdullah, because it changes live data.
