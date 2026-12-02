# ⏱️ Team Hours

A simple shared timesheet for a small team. Clock in/out with a live timer or
add hours manually, and everyone sees one combined timesheet in real time.

- **Live clock in / clock out** timer
- **Manual entry** (start–end times, or a total-hours number)
- **Daily hours grid** — each person's hours per day with a **5 h/day goal** (green = met, amber = under), a "days met" count, and weekly totals
- **Shared tasks** — daily and weekly to-do lists everyone can see
- **Shared team view** — see who worked what, with per-person and total summaries
- **Week / month / all-time** filters and **CSV export**
- No build step, no server to run. Just static files + a free Supabase backend.

---

## How it works

The app is plain HTML/CSS/JS. It stores data in **[Supabase](https://supabase.com)**
(a free hosted Postgres database with built-in accounts). Each teammate signs up
with an email + password. Row Level Security makes sure people can only edit
*their own* entries, while everyone can *read* the shared timesheet.

---

## Setup (one time, ~5 minutes)

### 1. Create the Supabase project
1. Go to <https://supabase.com> → sign up (free) → **New project**.
2. Give it a name and a database password (you won't need the password again).
3. Wait ~1 minute for it to provision.

### 2. Create the tables
1. In the project, open **SQL Editor** → **New query**.
2. Paste the contents of [`schema.sql`](schema.sql) and click **Run**.

### 3. Connect the app
1. In Supabase go to **Project Settings → API** (or **Data API**).
2. Copy the **Project URL** and the **anon / publishable** key.
3. Open [`config.js`](config.js) and paste both values in:
   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: "https://xxxx.supabase.co",
     SUPABASE_ANON_KEY: "eyJ...your-anon-key...",
   };
   ```
   > The anon key is **meant to be public** — it's safe to commit. Never put the
   > `service_role` secret key here.

### 4. Run it
- **Locally:** just open `index.html` in a browser, or serve the folder:
  ```bash
  python -m http.server 8000
  # then visit http://localhost:8000
  ```
- **Share it with your partners** — see Deploy below.

---

## Deploy (so partners can use it)

### Option A — GitHub Pages (free, easiest)
1. Push this repo to GitHub (already done if Claude set it up).
2. Repo → **Settings → Pages**.
3. Under **Build and deployment**, set **Source = Deploy from a branch**,
   **Branch = `main`**, folder **`/ (root)`**, then **Save**.
4. After a minute your app is live at
   `https://<your-username>.github.io/<repo-name>/`.
5. Send that link to your partners. Each person clicks **Sign up**, creates an
   account, and starts tracking.

### Option B — Netlify / Vercel / Cloudflare Pages
Drag-and-drop the folder, or connect the repo. No build command, publish
directory = the project root.

---

## Inviting your partners
Just share the deployed link. Anyone with the link can **Sign up** and will
immediately appear in the shared timesheet.

> **Note on open sign-up:** by default anyone who knows the URL can register.
> For a small trusted team that's usually fine. To lock it down, in Supabase go
> to **Authentication → Providers → Email** and turn on *Confirm email*, and/or
> under **Authentication → Settings** disable new sign-ups once everyone has an
> account.

---

## Files
| File | What it is |
|------|-----------|
| `index.html` | The page / UI |
| `styles.css` | Styling (light + dark) |
| `app.js` | All app logic (auth, timer, data, export) |
| `config.js` | **Your** Supabase URL + anon key (edit this) |
| `schema.sql` | Run once in Supabase to create the tables |

---

## Troubleshooting
- **"The app isn't connected yet" banner** — `config.js` still has the
  placeholder values. Paste in your real Supabase URL and anon key.
- **Can sign up but see no entries from others** — make sure you ran
  `schema.sql` (it sets the Row Level Security policies and realtime).
- **Tasks section shows an error or stays empty** — the `tasks` table is
  newer. Re-run the whole `schema.sql` in Supabase (SQL Editor → paste → Run);
  it's safe to run again and just adds the missing `tasks` table.
- **Email confirmation** — if sign-up says "check your email", confirm via the
  link, then sign in. You can disable this in Supabase → Authentication.
