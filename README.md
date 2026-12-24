# Your NUST

A community platform for the NUST campus: C1–C3 cafeteria menus and prices, Lost & Found, project teammates, and carpools around H-12. CS344 Web Engineering end-sem project, BESE-15A.

Built with MongoDB, Express 5, React 19 (Vite) and Node.js.

The Assignment 3 report (Website Implementation) is in [docs/Assignment-3-Report.pdf](docs/Assignment-3-Report.pdf), with an editable Word copy in [docs/Assignment-3-Report.docx](docs/Assignment-3-Report.docx).

## What the site has

Live at https://yournust.duckdns.org. Light and dark mode, a 3D campus behind every page, and a voice assistant (see [Libraries and fonts](#libraries-and-fonts)).

| Page | Who can use it | What it does |
|---|---|---|
| Home (`/`) | Everyone | Search a dish, the cheapest meal, and the latest open Lost & Found posts, projects and (for verified members) rides, with shortcuts to each section |
| Cafeterias (`/cafeterias`) | Everyone | C1 to C3 menus and prices. Filter by cafeteria, category and price range, search by dish name, sort by price. 30 dishes per page. Shows when prices were last updated |
| Lost & Found (`/lost-found`) | Browse: everyone. Post: verified members | Post a lost or found item with a photo, search and filter, mark it resolved, delete your own post, report a post |
| Projects (`/projects`) | Browse: everyone. Post and join: verified members | Find teammates by skill, school, status and team size. New posts wait for approval. Ask to join a project, and the owner accepts or declines. Contact details are shared only after acceptance |
| Carpool (`/carpool`) | Verified members | Offer or request one-off and recurring rides, with seats counting down as riders are accepted. One-off rides go live at once; recurring rides wait for approval |
| My requests (`/me/requests`) | Verified members | Requests you sent and received, accept, decline or withdraw |
| My posts and Profile (`/me/posts`, `/me/profile`) | Signed-in members | Your listings, and your name, department, batch, skills and phone number |
| Notifications (`/notifications`) | Signed-in members | Updates on your requests, approvals and reports, with an unread count |
| Sign up, sign in, verify email, forgot and reset password | Everyone | Sign-up is limited to the email domains an admin allows. Sign-in attempts are rate limited |
| About and Safety (`/about`, `/safety`) | Everyone | What the site is, and safety guidelines for meeting people |

Members' emails and phone numbers do not appear in listings or on post pages. They are shared only after a request is accepted. Admins can see emails in Users and roles.

## Admin and reviewer

The Admin panel is at `/admin` and appears in the menu for admins and reviewers.

**Admin** can use every section:

| Section | What an admin does there |
|---|---|
| Dashboard | See what is waiting for review (approvals and open reports) and the site totals, each linking to its section |
| Reports | Review reported posts and either remove the post or dismiss the report |
| Cafeteria menus | Add, edit and delete dishes, set prices and categories |
| Project approvals | Approve or reject new projects before they go public |
| Ride approvals | Approve or reject recurring rides before they go public |
| Users and roles | Search members and set each one to member, reviewer or admin. You cannot remove your own admin role, and the site always keeps at least one admin |
| Email domains | Choose which email domains can sign up |

**Reviewer** is a smaller role that sees only Project approvals and Reports.

**Getting the first admin.** Nobody is an admin by default on the live site, and the test accounts below exist only in a local database. Sign up and verify your email like any member. The first admin is then set in the database. After that, admins promote others from Users and roles.

## Run it locally

You need **Node.js 20 or newer** and **Git**. You don't need to install MongoDB.

```bash
git clone https://github.com/Abdullah2240/your-nust.git
cd your-nust
npm install
npm run dev        # starts the database, the API (port 5000) and the website (port 5173)
```

Open a second terminal in the same folder and load the test data:

```bash
npm run seed
```

Then open **http://localhost:5173**.

The first `npm run dev` downloads a local MongoDB (about 300 MB), so it can take a few minutes. After that it starts in seconds. Your data is saved in `server/.data/` and stays between runs. Running `npm run seed` again wipes the data and reloads the test data.

### Test accounts

These exist only in your local database after `npm run seed`, not on the live site. All four use the password `Password123!`.

| Email | What it is |
|---|---|
| `admin@seecs.edu.pk` | Admin, which unlocks the admin panel |
| `ayesha@seecs.edu.pk` | Verified member |
| `bilal@smme.edu.pk` | Verified member |
| `unverified@seecs.edu.pk` | Member who hasn't verified their email yet |

### Emails (verification, password reset)

Emails are **printed in the terminal** running `npm run dev`. Look for `--- EMAIL to ...` and copy the link into your browser. No email setup is needed.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Database + API + website, with auto-reload |
| `npm run seed` | Wipe the database and load test data |
| `npm test` | Run all server tests. It uses its own temporary database, so your data is safe. |
| `npm run build` | Build the website into `client/dist` |
| `npm start` | Production mode: the API serves the built website |

## Settings (optional)

It works with no settings file. To change something, create `server/.env` (it is git-ignored, so never commit it) with any of these:

```
PORT=5000
# Default is the built-in local database. Paste a MongoDB Atlas string to use Atlas instead.
MONGO_URI=mongodb://127.0.0.1:27017/your-nust
JWT_SECRET=change-me-to-a-long-random-string
CLIENT_URL=http://localhost:5173
NODE_ENV=development
# Leave SMTP_HOST empty to print emails in the terminal instead of sending them.
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM="Your NUST <no-reply@yournust.local>"
```

## Project layout

```
server/src/lib/          shared helpers (responses, pagination, uploads, mailer)
server/src/middleware/   auth guards, validation, errors
server/src/modules/      one folder per feature: model, validation, controller, routes
server/src/modules/index.js   where each feature's routes are switched on
server/tests/            node:test + supertest; helpers.js has createUser / agentFor
client/src/components/   shared UI kit (see /dev/ui while running dev)
client/src/modules/      one folder per feature: pages + routes.jsx
client/src/routes.jsx    where each feature's pages are switched on
client/src/styles/       design tokens and styles from the Assignment 2 prototype
```

While `npm run dev` is running, open **http://localhost:5173/dev/ui** to see every shared component.

## Libraries and fonts

- [three.js](https://threejs.org) draws the 3D campus behind every page (`client/src/components/campus`). It loads after the page has drawn. Visitors who ask for reduced motion or less data get a still picture, as do inner pages on phones.
- Voice uses the browser's own Web Speech API, so there is no extra service or key. Chrome, Edge and Safari can listen; in other browsers the mic buttons are hidden and the assistant takes typed requests. The browser may send speech to its maker's service to turn it into text.
- Fraunces, Inter and IBM Plex Mono (Open Font License, files from Fontsource) are served from this site, in `client/src/styles/fonts`.
- The still pictures in `client/public/campus` are rendered from the same 3D scene.

## Putting it online

The site is deployed on AWS: three services in Docker containers on EC2 (core, campus and matching, all from this one codebase) behind Nginx, MongoDB Atlas for data, S3 and CloudFront for images, and SMTP through a project Gmail account for email.

- [deployment/README.md](deployment/README.md) is the deployment guide, with the compose file and Nginx config.
- [docs/AWS.md](docs/AWS.md) lists the environment variables.
- [docs/RUNBOOK.md](docs/RUNBOOK.md) covers running, releasing and rolling back. [docs/INCIDENT_LOG.md](docs/INCIDENT_LOG.md) and [docs/TEARDOWN.md](docs/TEARDOWN.md) cover problems and shutdown.

Never run `npm run seed` against the live database: it empties it first.

## Team workflow

- Never push to `main`. Work on a branch such as `saniya/cafeterias-api`, then open a Pull Request.
- Before opening a PR, run `git pull origin main`, `npm test` and `npm run build`. All three must pass.
- GitHub runs the same tests and build automatically on every PR (the **CI** check). Don't merge a PR with a red ✗.
- Only edit the folders your part owns. The three registry files (`server/src/modules/index.js`, `client/src/routes.jsx` and `client/src/modules/admin/adminTabs.jsx` / `profile/myPostsTabs.jsx`) are the exception: in those, you only uncomment your own lines.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Could not connect to MongoDB` | Start everything with `npm run dev` from the repo root, not inside `server/`. |
| Port 5000, 5173 or 27017 already in use | An old run is still open. Close that terminal, or restart your PC. |
| `npm run seed` hangs | `npm run dev` must be running in another terminal first. |
| Login works but other requests return 403 "Cross-site request blocked" | Open the site at http://localhost:5173, not 127.0.0.1. |
