# Evidence for Deliverable 3

Screenshots and records behind the Deliverable 3 report. All AWS resources are in ap-south-1 (Mumbai), account 480974848306.

## evidence/aws/

| Files | What they show |
|---|---|
| 01 | Containers healthy, `/api/health` up, HTTPS certificate valid (12 Dec, v1.0.0 layout) |
| 02 | EC2 t3.small `i-073f80d829c459073`, Elastic IP, instance role, IMDSv2 required |
| 03, 04 | Private S3 bucket `your-nust-uploads-k7q3` and the CloudFront distribution in front of it |
| 05 | IAM instance role `your-nust-ec2-role` |
| 06 | Budget `your-nust-monthly` (USD 90) |
| 07, 08 | Live site: home page and cafeterias |
| 09 | MongoDB Atlas IP access list (the Elastic IP only) |
| 10, 16, 17 | CloudWatch log groups and streams |
| 11, 24, 25 | Backup and restore test runs and the backup script (see `docs/BACKUP.md`) |
| 12 | The three CloudWatch alarms |
| 13–15 | CloudWatch agent metrics: `mem_used_percent`, `disk_used_percent`, CWAgent namespace |
| 18–23 | Photo upload end to end: bucket before, listing posted, new object in the private bucket, photo served by CloudFront |

The SNS subscription list and the test alert email are left out because they show team members' personal email addresses.

## Elsewhere in the repository

| What | Where |
|---|---|
| Experiment 1 (13 Dec, v1.1.0) | `experiment/loadtest.mjs`, `experiment/sampler.sh`, `experiment/poller.mjs`, `experiment/results/`, `experiment/EXPERIMENT_RESULTS.md` |
| Experiment 2 (18 Dec, v1.2.0, k6) | `docs/loadtest.js`, `experiment/results_2026-12-18_k6/` (summaries, k6 output, raw per-request results, `analyze.py`) |
| Smoke test (18 Dec) | `experiment/smoke_2026-12-18/` (`smoke.mjs`, `smoke_results.json`, screenshots) |
| Economic model | `assignment2/economics.py` (Assignment 2), `experiment/economics_validation.py` and `experiment/ECONOMICS_VALIDATION.md` |
| Deployment | `deployment/docker-compose.prod.yml`, `deployment/nginx/`, `deployment/iam/instance-role-policy.json`, `deployment/scripts/install-docker-ubuntu.sh` |
| Operations | `docs/RUNBOOK.md`, `docs/INCIDENT_LOG.md`, `docs/TEARDOWN.md`, `docs/BACKUP.md` |
