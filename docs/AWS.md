# Production settings

The production container reads these environment variables. Set them where the container runs, and never commit real values.

| Variable | What it is | Example |
|---|---|---|
| `NODE_ENV` | Must be `production` | `production` |
| `PORT` | Port the app listens on | `5000` |
| `MONGO_URI` | MongoDB Atlas connection string | `mongodb+srv://<user>:<password>@<cluster>/<database>` |
| `JWT_SECRET` | Long random string that signs sessions. Required. | `<random string>` |
| `CLIENT_URL` | The public address of the site, with `https://` and no trailing slash | `https://<site domain>` |
| `SMTP_HOST` | SES SMTP endpoint. Empty prints emails to the log instead. | `email-smtp.<region>.amazonaws.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_USER` | SES SMTP user name | `<smtp user>` |
| `SMTP_PASS` | SES SMTP password | `<smtp password>` |
| `MAIL_FROM` | Sender shown on emails. SES must have verified it. | `Your NUST <no-reply@<site domain>>` |
| `AWS_REGION` | Region of the S3 bucket | `<region>` |
| `S3_BUCKET` | Bucket for uploaded images. Empty keeps them on disk. | `<bucket name>` |
| `ASSET_BASE_URL` | CloudFront address that serves the bucket | `https://<distribution>.cloudfront.net` |

- When `S3_BUCKET` is set, also set `AWS_REGION` and `ASSET_BASE_URL`. The app does not serve `/uploads` itself in that mode, so image links break without the CloudFront address. The server refuses to start if either is missing.
- There are no AWS access keys among these settings. The app gets S3 permission from the EC2 instance role, which needs `s3:PutObject` and `s3:DeleteObject` on `uploads/*`.
- `CLIENT_URL` must match the address in the browser exactly, or posting fails with "Cross-site request blocked".
