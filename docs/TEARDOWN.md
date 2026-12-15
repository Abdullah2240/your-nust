# Teardown — Your NUST

The checklist for shutting everything down once the project has been marked, so the account stops
costing money. **Nothing here should be run before marking is finished and the report is submitted.**

**Owner:** Saniya (list and verification). **Abdullah runs the AWS deletions** — they are
irreversible and some need account-level permissions.

**Everything below lives in `ap-south-1` (Mumbai).** Set the region selector there first, then use
the identifiers in this table — deleting the wrong resource is not recoverable.

| Resource | Identifier |
|---|---|
| EC2 instance | `i-073f80d829c459073` (`your-nust-server`, IP `13.201.208.155`) |
| S3 bucket | `your-nust-uploads-k7q3` |
| CloudFront distribution | `E1P8489MTV0Y4K` (`d3pkzuwdrai0xn.cloudfront.net`) |
| Log groups | `/your-nust/core`, `/your-nust/campus`, `/your-nust/matching`, `/your-nust/nginx` — **plus `/your-nust/app`**, which is retired but still holds data and still bills |
| Alarms | `your-nust-high-cpu`, `your-nust-disk-full`, `your-nust-instance-down` |
| SNS topic | `your-nust-alerts` |
| Elastic IP | `13.201.208.155` — **confirmed Elastic**, must be disassociated *and* released |
| Site DNS | `yournust.duckdns.org` (DuckDNS — free, outside AWS) |

Work top to bottom: the order matters, because some deletions destroy evidence we still need, and
one resource has to be disabled before it can be deleted.

---

## 0. Before deleting anything — save the evidence

Once these are gone they cannot be recovered, and the report cannot be re-made.

- [ ] Every screenshot the report needs is already saved **off** AWS: load-test runs, CloudWatch
      graphs, the alarm list, the log groups, the smoke test.
- [ ] The load-test results table in `Saniya_Tasks.md` (Task 5) is filled in and copied into the report.
- [ ] Any data needed for the report is exported from Atlas (collection counts, example documents).
- [ ] **The latest backup is copied off the server.** `~/backup.sh` writes to `~/backups` on the
      instance, so every backup dies with the instance. Download the newest one before step 3.
- [ ] The report and all deliverables are **submitted**, not just written.
- [ ] The team has agreed, in writing, that teardown can start.

> If you are unsure whether something is still needed: screenshot it now. It costs nothing.

## 1. Database — MongoDB Atlas

Atlas is **not** AWS. Separate console, separate login, separate bill — deleting the AWS resources
leaves the cluster running and billable.

- [ ] Export anything the report still needs.
- [ ] Delete the cluster (Atlas console → cluster → **Terminate**).
- [ ] Delete the database user and the IP access-list entries.
- [ ] Confirm the Atlas project shows no running cluster.

## 2. Images — S3 and CloudFront

CloudFront must be **disabled first, then deleted** — AWS refuses to delete an enabled
distribution, and the disable takes roughly 15 minutes to propagate. Start it early.

- [ ] CloudFront → `E1P8489MTV0Y4K` → **Disable**. Wait until its status is `Disabled`.
- [ ] CloudFront → the same distribution → **Delete**.
- [ ] S3 → `your-nust-uploads-k7q3` → **Empty** (a bucket with objects in it cannot be deleted).
- [ ] S3 → **Delete** the bucket.
- [ ] If versioning was ever on, confirm no old object versions remain — they are billed too.

## 3. Server — EC2

- [ ] Stop the containers, if the instance is still reachable:
      `docker compose --env-file .env -f docker-compose.prod.yml down`
- [ ] EC2 → Instances → **Terminate** `i-073f80d829c459073` (terminate, not stop — a stopped
      instance keeps billing its disk).
- [ ] EC2 → Elastic IPs → **Disassociate**, then **Release** `13.201.208.155`.
      **Confirmed by Abdullah on 2026-12-14: this IS an Elastic IP**, allocated and associated to
      the instance. Both steps are needed — disassociating alone still leaves it allocated to the
      account and billed. **An Elastic IP not attached to a running instance is charged by the
      hour**, which makes this the single most commonly forgotten item on this list.
- [ ] DuckDNS → delete the `yournust` subdomain. It is free and outside AWS, so it costs nothing
      to leave, but it will point at a dead address.
- [ ] EC2 → Volumes → delete any EBS volume left behind as `available`.
- [ ] EC2 → Snapshots and AMIs → delete any created for this project.
- [ ] EC2 → Security Groups → delete the project's group (only after the instance is gone).

## 4. Monitoring — CloudWatch and SNS

Do this **after** the screenshots in step 0, not before.

- [ ] CloudWatch → Alarms → delete `your-nust-high-cpu`, `your-nust-disk-full`,
      `your-nust-instance-down`.
- [ ] CloudWatch → Log groups → delete **all five**: `/your-nust/core`, `/your-nust/campus`,
      `/your-nust/matching`, `/your-nust/nginx`, and the retired `/your-nust/app`.
      Log data is billed for storage and ours has no retention limit set, so the retired group keeps
      costing until it is deleted — it is the easy one to miss, because nothing writes to it.
- [ ] CloudWatch → delete any dashboard created for the project.
- [ ] SNS → Topics → delete `your-nust-alerts`. Its subscriptions go with it.

## 5. Email — SES

- [ ] SES → delete the SMTP credentials (they are an IAM user underneath — deleting the IAM user is
      what actually revokes them).
- [ ] SES → remove the verified sender identity / domain.

## 6. Access — IAM

Last, because you need to be signed in to do everything above.

- [ ] Delete the EC2 instance role and its S3 policy.
- [ ] Delete the three team IAM users (**Abdullah's last** — he needs access to finish the list).
- [ ] Confirm no access keys remain anywhere in the account.

## 7. Verify — the day after

The bill lags by up to a day, so this step cannot be done at the same time as the rest.

- [ ] Billing → **Bills**: the current month shows no new charges accruing.
- [ ] Billing → **Cost Explorer**, grouped by service: every service reads zero for yesterday.
- [ ] Confirm EC2, S3 and CloudWatch are empty in **`ap-south-1`**, then switch the region selector
      through any other region we might have touched by mistake and check again. A resource created
      in the wrong region is invisible from `ap-south-1` and goes on billing quietly.
      (CloudFront and IAM are global — they have no region selector.)
- [ ] Atlas shows no cluster (step 1 — easy to assume it was covered by the AWS work).
- [ ] Record the teardown date here: `<TBD: date completed>`

## Deliberately kept

- [ ] This GitHub repository, including `docs/` — the report and these documents are the deliverable.
- [ ] Screenshots and the filled-in load-test table, stored outside AWS.

## Related documents

- [`RUNBOOK.md`](RUNBOOK.md) — how the system was operated while it was live
- [`INCIDENT_LOG.md`](INCIDENT_LOG.md) — what went wrong and how it was handled
