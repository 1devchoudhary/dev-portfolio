# Devendra Choudhary — Portfolio

Portfolio of a backend-focused full stack developer, built with Next.js and Tailwind CSS. A dark, warm-orange design with a glowing CSS orb, a scroll-told "journey" from first code to production, and project case studies drawn as animated data-flow diagrams — rich to look at, but fast and readable on any device.

**🔗 Live site → [devendra-choudhary.vercel.app](https://devendra-choudhary.vercel.app)**

![Portfolio preview](public/preview.png)

## Highlights

- **Story-driven** — a "My Journey" timeline runs from first programs (BCA, 2020) to shipping production systems, and its line fills in as you scroll.
- **Data-flow case studies** — client work is under NDA, so each project shows how its data moves (e.g. cron → Xero invoice → payment → split → landlord bill) instead of screenshots.
- **Zero-JS visuals** — the hero orb, orbits, glows and flow animations are pure CSS/SVG: no WebGL, no animation libraries, and they work on phones.
- **Motion that never blocks** — no loader, scroll-jacking or custom cursor; content is readable instantly, and every animation turns off under `prefers-reduced-motion`.
- **Mostly server-rendered** — only the navbar, the scroll-reveal observer and the contact form ship client JavaScript.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) · React 19 · TypeScript |
| Styling | Tailwind CSS v4 · Sora / Inter / JetBrains Mono |
| Icons | lucide-react |
| Content & auth | MongoDB Atlas · server actions · jose (JWT) · zod |
| Forms | Web3Forms |
| Hosting | Vercel |

## Running locally

```bash
git clone https://github.com/1devchoudhary/dev-portfolio.git
cd dev-portfolio
npm install
```

Create a `.env.local` with a free [Web3Forms](https://web3forms.com) key (only needed for the contact form):

```bash
NEXT_PUBLIC_WEB3FORMS_KEY=your_access_key_here
```

Then:

```bash
npm run dev     # http://localhost:3000
npm run build   # production build
```

## Editing content — the admin panel

Everything on the site (profile, stats, journey, projects, skills, links) and the résumé PDF can be edited at **`/admin`** — no code, commit, or deploy. Saving writes to MongoDB and regenerates the homepage within seconds; the Résumé button (`/resume`) serves the latest uploaded PDF.

- **Login:** a single admin password, checked with scrypt; session is a signed JWT in an httpOnly cookie (8 h). 5 failed attempts per IP lock logins for 15 minutes.
- **Safety:** every save is validated server-side (zod), uploads must be real PDFs ≤ 2 MB, and every server action re-checks the session.
- **Fallback:** without a database (or before the first save) the site renders the built-in content in `src/data/content.ts` and the PDF in `public/`.

### One-time setup

1. **MongoDB Atlas** (free M0): create a cluster and a database user; under *Network Access* allow `0.0.0.0/0` (Vercel has no fixed IPs); copy the connection string.
2. **Admin password:**
   ```bash
   npm run hash-password -- "a-long-password-you-will-remember"
   ```
   It prints `ADMIN_PASSWORD_HASH` and `SESSION_SECRET`.
3. **Environment variables** — add to `.env.local` for local use, and in Vercel → *Settings → Environment Variables* for production, then redeploy once:
   ```bash
   MONGODB_URI=mongodb+srv://...
   ADMIN_PASSWORD_HASH=...
   SESSION_SECRET=...
   # optional, defaults to "portfolio"
   MONGODB_DB=portfolio
   ```
4. Open `/admin`, sign in, press **Save changes** once to copy the built-in content into the database, and upload your résumé under the **Résumé** tab.

To change the password later, run `npm run hash-password` again, update `ADMIN_PASSWORD_HASH` (and `SESSION_SECRET` to sign out all sessions) in Vercel, and redeploy.

## Job inbox — `/admin/jobs`

A private, admin-only page that collects job openings into one list, scores them against my skills and tracks HR contacts. It **never logs into or scrapes Naukri, LinkedIn or the other platforms**. It only reads the job-alert emails they already send me, plus free public job APIs.

- **Sources:** alert emails from Naukri, LinkedIn, Wellfound, Instahyre and Cutshort (read from Gmail over IMAP, read-only), Remotive, RemoteOK, and the Greenhouse / Lever / Ashby boards of companies listed in *Settings*.
- **Scoring:** keyword rules that are editable in *Settings*. Points for Node.js, Express, MERN, MySQL, MongoDB and preferred cities; points against Java, PHP, .NET and so on. +15 if the job needs ≤ 2 years, −30 if it needs more. Titles containing words like "Senior" or "Intern" are hidden.
- **De-duplication:** the same job seen on two platforms appears once and shows both sources.
- **HR contacts:** emails written in a job description are picked up automatically. Contacts can be added by hand, LinkedIn-note / email / follow-up templates are filled in with one click, and follow-ups show up 6 days after messaging. Nothing is ever sent automatically.
- **Runs:** daily via Vercel Cron, every 15 minutes via an external pinger (optional), or with **Run now**.

### Setup (free)

1. **Gmail app password:** turn on 2-Step Verification for the Google account, then create an app password at <https://myaccount.google.com/apppasswords>.
2. **Environment variables** (in `.env.local` and in Vercel), then redeploy:
   ```bash
   GMAIL_USER=you@gmail.com
   GMAIL_APP_PASSWORD=abcd efgh ijkl mnop
   CRON_SECRET=any-random-string-of-32-plus-characters
   # optional: read a different Gmail folder/label instead of INBOX
   GMAIL_MAILBOX=INBOX
   ```
3. **Job alerts:** switch on email job alerts in Naukri, LinkedIn, Wellfound, Instahyre and Cutshort for searches like "Node.js Developer".
4. **Every 15 minutes (optional):** Vercel's free plan runs crons only once a day. For faster checks, create a free job at <https://cron-job.org>:
   - URL: `https://<your-domain>/api/cron/jobs`
   - Schedule: every 15 minutes
   - Advanced → Headers: `Authorization: Bearer <CRON_SECRET>`

### Job Saver browser extension (`extension/`)

A private Chrome extension that saves the job page you are looking at into this inbox with one click. It shows the score, which résumé to attach (Backend or MERN, Pune or Indore) and the LinkedIn note / email / follow-up ready to copy.

**Account safety rules.** LinkedIn's User Agreement (§8.2) bans browser add-ons that scrape or copy its pages, and LinkedIn scans browsers for known extensions. Naukri's terms ban crawlers and scrapers too. So the extension:

- **Never reads pages on job platforms** (LinkedIn, Naukri, Indeed, foundit, Instahyre, Wellfound, Cutshort, Internshala, Glassdoor and others; list in `extension/blocked.js`). On those sites it injects nothing and uses only the tab's URL and title, which Chrome provides. You type or paste the rest.
- Reads a page only on company career sites and ATS pages (Lever, Greenhouse, Workable, Keka, …), and only when you click it. It uses the page's schema.org `JobPosting` data or your selected text.
- Has **no content scripts** and **no `web_accessible_resources`**, does nothing in the background, never clicks, fills forms or applies, and sends data only to this site.
- LinkedIn and Naukri jobs still arrive through the alert-email reader above, which never contacts those sites.

**Hiring posts and copied text.** Many roles are posted as LinkedIn posts or shared on WhatsApp. Copy the post text (Ctrl+C), open the extension and click **Paste copied post / job text**: it fills the description and guesses the title, company, city and years from the copied text (`extension/parse.js`). It reads the clipboard only when you click that button, never the page. A LinkedIn search or feed link is refused (the server checks this too), because every post on that page would share it; use the post's ⋯ → *Copy link to post*.

Sources: [LinkedIn: prohibited software and extensions](https://www.linkedin.com/help/linkedin/answer/a1341387), [BleepingComputer: LinkedIn scans for 6,000+ extensions](https://www.bleepingcomputer.com/news/security/linkedin-secretely-scans-for-6-000-plus-chrome-extensions-collects-data), [Naukri terms](https://www.naukri.com/termsconditions).

**Setup**

1. Generate a token: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
2. Add it to `.env.local` and to Vercel, then redeploy:
   ```bash
   EXTENSION_TOKEN=the-64-character-token
   # optional: chrome-extension://<id>, shown on the extension's Settings page
   EXTENSION_ORIGIN=
   ```
3. Chrome → `chrome://extensions` → turn on *Developer mode* → *Load unpacked* → pick the `extension/` folder.
4. Open the extension's *Settings*, enter the site URL and the token.
5. If the site moves to another domain, add it to `host_permissions` in `extension/manifest.json` and reload the extension.

The endpoint is `POST /api/jobs/capture` (`Authorization: Bearer <EXTENSION_TOKEN>`), limited to 60 saves per 10 minutes.

## Project structure

```
src/
├─ app/
│  ├─ admin/         # login, editor page, server actions (save, upload, auth)
│  │  └─ jobs/       # job inbox page + its server actions
│  ├─ api/cron/jobs/ # GET — one collection run, needs the CRON_SECRET header
│  ├─ resume/        # GET /resume — serves the uploaded PDF
│  └─ page.tsx       # homepage, reads content from the database
├─ components/
│  ├─ Admin/         # editor UI: tabs, list/chip editors, login form
│  ├─ Hero/          # intro, CSS orb, stats strip
│  ├─ Experience/    # "My Journey" story timeline
│  ├─ Projects/      # case studies + animated flow diagrams
│  ├─ Skills/ Contact/ Layout/ UI/
├─ data/content.ts   # built-in fallback content
├─ lib/              # db, store, schema (zod), session (jose), password, rate limit
│  └─ jobs/          # job inbox: Gmail reader, per-platform email parsers, public APIs, scoring, storage
└─ proxy.ts          # redirects /admin pages to login when signed out
scripts/hash-password.mjs
```

## Deployment

Deployed on Vercel; pushes to `main` deploy automatically. Set `NEXT_PUBLIC_WEB3FORMS_KEY` (and optionally `NEXT_PUBLIC_SITE_URL`) in the Vercel project's environment variables.

---

Built by [Devendra Choudhary](https://github.com/1devchoudhary) · [LinkedIn](https://www.linkedin.com/in/devendra-choudhary-2a538a1b3/)
