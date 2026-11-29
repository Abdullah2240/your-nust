# Putting Your NUST online

This takes about 20 minutes and costs nothing. The site runs as one free **Render** web service, which serves both the API and the website. The database is a free **MongoDB Atlas** cluster.

## 1. Database (MongoDB Atlas)

1. Sign up at https://www.mongodb.com/cloud/atlas/register.
2. Create a cluster: choose **M0 (Free)**, provider AWS, region **Mumbai (ap-south-1)** (it's the closest to Pakistan).
3. **Database Access** → Add user. Choose password authentication and click *Autogenerate Secure Password*. Copy the password somewhere safe.
4. **Network Access** → Add IP Address → **Allow access from anywhere** (`0.0.0.0/0`). Render's free tier has no fixed IP, so this is needed.
5. **Connect** → Drivers. Copy the connection string, put your password into it, and add the database name `your-nust` before the `?`:
   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/your-nust?retryWrites=true&w=majority
   ```

## 2. Website and API (Render)

1. Sign up at https://render.com with your GitHub account.
2. **New** → **Blueprint** → pick `Abdullah2240/your-nust`. Render reads `render.yaml` from the repo.
3. It asks for the secret values:
   | Setting | Value |
   |---|---|
   | `MONGO_URI` | The Atlas string from step 1.5 |
   | `CLIENT_URL` | Leave empty for now (see step 5) |
   | `SMTP_*`, `MAIL_FROM` | Leave empty to print emails in the Render logs (see "Emails" below) |

   `JWT_SECRET` is generated for you.
4. Click **Apply**. The first build takes about 5 minutes. When it's done, the site is live at `https://your-nust-XXXX.onrender.com`.
5. Copy that address. Go to Render → your service → **Environment**, set `CLIENT_URL` to it (no trailing slash), and save. Render redeploys automatically.

From now on, every merge to `main` deploys by itself.

## 3. Load the test data (once)

This **wipes the online database** and loads the seed accounts and data. Run it from your PC inside the repo, after the teammates' seed files are merged.

**Git Bash:**
```bash
cd server
MONGO_URI="mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/your-nust?retryWrites=true&w=majority" node seed/seed.js
```

**PowerShell:**
```powershell
cd server
$env:MONGO_URI = "mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/your-nust?retryWrites=true&w=majority"
node seed/seed.js
Remove-Item Env:MONGO_URI
```

Then sign in at the live address with `admin@seecs.edu.pk` / `Password123!`. **Change that password, or make your real account an admin and demote the seed admin, before sharing the link.**

## Emails

- **Default:** with `SMTP_HOST` empty, verification and reset emails are printed in Render → your service → **Logs**. Search for `--- EMAIL to`. That's enough for a demo.
- **Real emails with Gmail:** turn on 2-step verification on a Gmail account, then create an **App password** at https://myaccount.google.com/apppasswords. Set:
  ```
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=youraccount@gmail.com
  SMTP_PASS=<the 16-character app password>
  MAIL_FROM="Your NUST <youraccount@gmail.com>"
  ```

## Things to know about the free tier

| What | Effect | Fine for the demo? |
|---|---|---|
| The service sleeps after 15 min with no visits | The first visit after that takes about 50 seconds | Yes. Open the site a minute before presenting. |
| Uploaded photos are stored on the server's disk | They are lost when Render restarts or redeploys | Yes. Re-upload demo photos after the last deploy. |
| Atlas M0 gives 512 MB | Thousands of posts | Yes |

## If something goes wrong

| Symptom | Fix |
|---|---|
| Build fails with `vite: not found` | The build command must be `npm ci --include=dev && npm run build` (it's already set in `render.yaml`). |
| Logs say `Could not connect to MongoDB` | Check the password in `MONGO_URI`, and that Atlas Network Access allows `0.0.0.0/0`. |
| Sign-in works but posting gives "Cross-site request blocked" | `CLIENT_URL` must exactly match the address in the browser, with `https://` and no trailing slash. |
| Verification links point to localhost | Set `CLIENT_URL` (step 2.5). |
