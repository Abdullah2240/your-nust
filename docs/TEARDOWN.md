# Teardown — Your NUST

The checklist for shutting everything down once the project has been marked, so the account stops
costing money. **Nothing here should be run before marking is finished and the report is submitted.**

**Owner:** Saniya (list and verification). **Abdullah runs the AWS deletions** — they are
irreversible and some need account-level permissions.

Work top to bottom: the order matters, because some deletions destroy evidence we still need, and
one resource has to be disabled before it can be deleted.

---

## 0. Before deleting anything — save the evidence

Once these are gone they cannot be recovered, and the report cannot be re-made.

- [ ] Every screenshot the report needs is already saved **off** AWS: load-test runs, CloudWatch
      graphs, the alarm list, the log groups, the smoke test.
- [ ] The load-test results table in `Saniya_Tasks.md` (Task 5) is filled in and copied into the report.
- [ ] Any data needed for the report is exported from Atlas (collection counts, example documents).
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

- [ ] CloudFront → the distribution → **Disable**. Wait until its status is `Disabled`.
- [ ] CloudFront → the same distribution → **Delete**.
- [ ] S3 → the uploads bucket → **Empty** (a bucket with objects in it cannot be deleted).
- [ ] S3 → **Delete** the bucket.
- [ ] If versioning was ever on, confirm no old object versions remain — they are billed too.

## 3. Server — EC2

- [ ] Stop the containers, if the instance is still reachable:
      `docker compose --env-file .env -f docker-compose.prod.yml down`
- [ ] EC2 → Instances → **Terminate** the instance (terminate, not stop — a stopped instance keeps
      billing its disk).
- [ ] EC2 → Elastic IPs → **Release** the address.
      **An Elastic IP that is not attached to a running instance is charged by the hour.** This is the
      single most commonly forgotten item on this list.
- [ ] EC2 → Volumes → delete any EBS volume left behind as `available`.
- [ ] EC2 → Snapshots and AMIs → delete any created for this project.
- [ ] EC2 → Security Groups → delete the project's group (only after the instance is gone).

## 4. Monitoring — CloudWatch and SNS

Do this **after** the screenshots in step 0, not before.

- [ ] CloudWatch → Alarms → delete `your-nust-high-cpu`, `your-nust-disk-full`,
      `your-nust-instance-down`.
- [ ] CloudWatch → Log groups → delete `/your-nust/app` and `/your-nust/nginx`.
      (Log data is billed for storage, and ours has no retention limit set.)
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
- [ ] Switch the region selector through every region we **might** have touched and confirm EC2,
      S3 and CloudWatch are empty. A resource created in the wrong region by mistake is invisible
      from the region we normally use, and goes on billing quietly.
- [ ] Atlas shows no cluster (step 1 — easy to assume it was covered by the AWS work).
- [ ] Record the teardown date here: `<TBD: date completed>`

## Deliberately kept

- [ ] This GitHub repository, including `docs/` — the report and these documents are the deliverable.
- [ ] Screenshots and the filled-in load-test table, stored outside AWS.

## Related documents

- [`RUNBOOK.md`](RUNBOOK.md) — how the system was operated while it was live
- [`INCIDENT_LOG.md`](INCIDENT_LOG.md) — what went wrong and how it was handled
