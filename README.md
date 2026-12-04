# EventsNxt

Live at **eventsnxt.com**.

An online events platform for enterprises, research institutes and media firms. Each customer gets a workspace
where they can run events end to end: registration, webinars, panel discussions, keynotes and breakout rooms.

Built to launch on about **$13/month** (Render Starter web service + Basic Postgres) and scale up when customers sign.

## What's included

| Area | Features |
|---|---|
| Workspaces & plans | Sign-up creates a workspace; plan limits on events and attendees; Razorpay checkout upgrades the plan |
| Registration & acquisition | Branded public event page, capacity limits, manual approval, duplicate protection, UTM + `?ref=` tracking, join emails, CSV export |
| Webinars & talks | LiveKit stage: hosts and speakers present (camera, mic, screen share); attendees watch and chat |
| Panel discussions | Same stage with several speakers via **speaker invite links** (no account needed) |
| Keynotes | Main-stage talks, ideally in broadcast mode |
| Broadcast mode | Any webinar, panel or keynote: speakers stay on the LiveKit stage, the host clicks **Start broadcast** and attendees watch through **Mux** at any audience size (no 1,000-connection cap); attendees send questions, which hosts see beside the stage |
| Recordings & replays | Every broadcast is recorded by Mux; organizers publish a replay that registered attendees watch from their lobby until it expires (plan setting); expired recordings can be deleted from Admin |
| Breakout rooms | Any number of rooms per session; attendees pick a room, everyone can talk, switch rooms anytime |
| Attendee lobby | Personal join link per attendee; attendance is recorded when they join |
| Analytics | Registered, pending, attended, attendance rate, registrations by source |

## Stack

- **Next.js 15** (App Router, server actions) + TypeScript + Tailwind CSS
- **Postgres** with Drizzle ORM (SQL migrations in `drizzle/`)
- **LiveKit Cloud** for interactive video (free Build plan to start)
- **Mux** for keynote broadcast (pay as you go)
- **Email** through your own mailbox over SMTP (e.g. GoDaddy) or Resend; without either, emails are printed to the logs
- **Razorpay** for payments in INR (optional until you start charging)

## Run locally

```bash
cp .env.example .env.local      # fill in DATABASE_URL at minimum
npm install
npm run db:migrate              # creates the tables
npm run dev                     # http://localhost:3000
```

Without LiveKit keys everything works except joining video rooms, which shows a "not configured" message.

## Deploy to Render (GitHub + Render)

1. Push this folder to a new GitHub repository.
2. In Render: **New → Blueprint**, choose the repo. Render reads `render.yaml` and creates:
   - `eventsphere` web service (Starter, $7/mo, Singapore region)
   - `eventsphere-db` Postgres (Basic-256mb, $6/mo)
   - `SESSION_SECRET` is generated automatically; `DATABASE_URL` is wired to the database.
3. When prompted, paste the keys you have (all can be added later under **Environment**):
   - `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`: from a free project at cloud.livekit.io
   - `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`: from dashboard.mux.com (access token with Mux Video read/write)
   - Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` for your mailbox (see **Email** below), or `RESEND_API_KEY`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`: start with **test mode** keys
   - `APP_URL`: leave empty to use the `onrender.com` address, or set your custom domain
4. Deploy. Migrations run automatically on every start (`npm run start:render`).

**To spend $0 while building:** change `plan: starter` to `plan: free` in `render.yaml` and use a free Postgres. Free
web services sleep after 15 minutes idle and free databases expire after 30 days, so switch back before demos.

**When your first customer signs:** move to the Pro workspace, a larger web service and a 1 GB+ Postgres from the
Render dashboard. No code changes needed.

## Domains

- **eventsnxt.com** is the main address. Set `APP_URL=https://eventsnxt.com` on Render so email links use it.
- `src/middleware.ts` permanently redirects www.eventsnxt.com, eventsnxt.in and eventsnext.in (with or without www)
  to eventsnxt.com, for any of them that point at Render.
- The Render service and database keep their original names (`eventsphere`, `eventsphere-db`); renaming them in
  `render.yaml` could make Render create a new, empty database.

## Email

The app sends registration confirmations and join links. It uses SMTP when `SMTP_HOST` is set, otherwise Resend,
otherwise it writes emails to the logs. After changing settings, use **Send me a test email** on the dashboard.

| Mailbox | SMTP_HOST | SMTP_PORT | Notes |
|---|---|---|---|
| GoDaddy Professional Email | `smtpout.secureserver.net` | `465` | Username and password of the mailbox |
| Microsoft 365 from GoDaddy | `smtp.office365.com` | `587` | Turn on **SMTP Authentication** for the user in GoDaddy's Email & Office Dashboard first |

Mailbox providers limit how many emails you can send per day, and reject messages whose "from" address differs from
the signed-in mailbox. That's fine for early events; move to a sending service (Resend, Amazon SES) before large ones.

## How a typical event runs

1. Organizer signs up → creates an event → adds sessions (keynote, panel, webinar, breakouts).
2. **Publish** → share the public page. Add `?utm_source=linkedin&utm_campaign=launch` to track channels, or `?ref=partner-name` for referrals.
3. Attendees register and get a personal join link by email.
4. Send each speaker their **Speaker invite link** from the session card.
5. For a keynote: **Enable broadcast** → stream from OBS (or any RTMP encoder) to the server URL and stream key shown.
6. On the day: **Go live** → attendees open their lobby and join sessions. Hosts use **Join as host**.
7. Afterwards: **End event**, export registrations as CSV, and check attendance.

## Project layout

```
src/
  app/
    actions.ts                  server actions: auth, events, sessions, registration
    dashboard/                  organizer area (events, event admin, billing, CSV export)
    e/[slug]/                   public event page, confirmation, attendee lobby, live stage
    api/livekit/token           issues LiveKit tokens with role-based permissions
    api/billing/razorpay/*      order creation and payment verification
  components/                   LiveStage (LiveKit), KeynotePlayer (Mux), CheckoutButton (Razorpay)
  db/schema.ts                  data model
  lib/                          auth, access rules, LiveKit, Mux, billing, email, plans
drizzle/                        SQL migrations
render.yaml                     Render Blueprint
```

## Team and roles

Each workspace has team seats by plan (Free 1, Starter 2, Growth 5, Pro 10, event pass 3, Enterprise custom;
pending invitations count). **Team** in the dashboard invites people by email; the link creates an account or adds
the workspace to an existing one (people in several teams get a workspace switcher).

| Role | Can do |
|---|---|
| Owner | Everything, incl. billing, settings and team roles |
| Organizer | Create and run events, registrations, emails, replays; invite the team |
| Producer | Join as host, start/stop broadcast, send questions to speakers |
| Moderator | Q&A moderation and help desk |
| Help desk | Reply to attendees' help requests |
| Analyst | View-only: events, registrations, exports |

Roles are defined in `src/lib/permissions.ts` and enforced in every page and action.

## Q&A and help desk

- Attendees (on the stage or in broadcast mode) ask questions, optionally anonymously, and **upvote** others'.
  A separate **Help** tab sends private requests to the help desk.
- Growth and above: questions wait for a moderator. Starter and Free: questions appear at once (moderators can
  still hide them).
- **Moderation console** (event page → *Moderate Q&A*): approve, hide, answer in text, merge duplicates (votes
  combine), and **send to speakers**. Help requests get private replies.
- Speakers see only a **Next question** card with an *Answered* button. Hosts also see the top questions.
- After the event, *Export questions (CSV)* lists everything for written follow-up.
- The public question list is cached for 3 seconds and attendees refresh every 7–10 seconds, so large audiences
  don't overload the database.

## Polls, reactions and raise hand

- **Polls** (event page → *Q&A and polls* → *Polls*): prepare drafts in 7 formats (single choice, multiple choice,
  1–5 rating, NPS, word cloud, open text, quiz). Launch and close them from the console, or from the stage panel
  (hosts and speakers). One poll is open at a time. Results show live, when closed, or never (organizers only);
  quiz answers and the leaderboard appear when the quiz closes; open-text answers are only for the team.
- **Reactions** 👏 ❤️ 😂 🎉 🙌 float over the video for attendees, broadcast viewers and speakers.
  Counts are kept in memory per server (move to Redis if you ever run several instances).
- **Raise hand**: attendees raise a hand on stage sessions; hosts see *Hands* on the stage panel, click
  *Bring on stage* (the attendee gets a "Join the stage" button and appears with camera and mic, even in broadcast
  mode) and *Remove* to take them off again.

## Broadcast mode

Use it for audiences above ~300 (cheaper per viewer) and always above 1,000 (LiveKit Ship's connection limit), or
whenever you want a recording.

1. On the session card: **Turn on broadcast mode** (needs `MUX_TOKEN_ID` / `MUX_TOKEN_SECRET`).
2. On the day, the host joins the stage and clicks **Start broadcast**. LiveKit sends the speakers (speaker layout)
   to Mux; attendees' pages switch to the stream within ~20 seconds. Questions appear in the panel on the right.
3. **Stop broadcast** when done. A few minutes later, click **Publish replay** on the session card.

Attendees in broadcast sessions never connect to LiveKit, so LiveKit carries only the speakers. Costs: LiveKit export
(~$0.02/min) + Mux input (~$0.031/min) per broadcast minute, Mux delivery per viewer-minute, and Mux storage
(~$0.003/min/month) for kept recordings. Replays need a plan with replay months (Growth, Pro, Single event pass,
Enterprise); Starter and the free trial don't include them.

Stand-in OBS streaming still works: the session card shows the Mux server and stream key.

## Who can do what on a stage

| Role | How they join | Webinar / panel / keynote | Breakout |
|---|---|---|---|
| Host | Organizer logged in → "Join as host" | Present + moderate | Present + moderate |
| Speaker | Speaker invite link (valid 30 days) | Present | Present |
| Attendee | Personal link from registration email, only while event is live | Watch + chat | Talk + chat |

## Platform admin

Set `ADMIN_EMAILS` on Render to your login email (comma-separate several). Those accounts:
- see an **Admin** link in the dashboard header, leading to `/admin`: every workspace with its owner, events,
  registrations and attendance, and a form to set any workspace's plan, limits and expiry by hand
  (useful for invoiced enterprise customers and free trials);
- can create unlimited events in their own workspace, for testing and demos.

Everyone else gets a plain 404 at `/admin`.

## Pricing model

Prices exclude 18% GST. Plans are defined in `src/lib/plans.ts`; the quote formula and cost figures live in
`src/lib/pricing.ts` (server-only, never sent to browsers).

| Plan | Price | Included |
|---|---|---|
| Free trial | ₹0 | 1 event, 50 attendees, 1 h |
| Starter | ₹9,999 / month | 3 events × 100 attendees × 1.5 h |
| Growth | ₹24,999 / month | 5 events × 150 attendees × 1.5 h |
| Pro | ₹59,999 / month | 6 events × 300 attendees × 1.5 h |
| Single event pass | ₹19,999 one-time | 1 event × 500 attendees × 2 h |
| Enterprise | custom | via quote |

**How it's worked out.** Video cost scales with attendee-hours (attendees × hours watched): about ₹8.55 per
attendee-hour on LiveKit and ₹5.70 on Mux broadcast, at ₹95/USD (`PRICING_INR_PER_USD` overrides it). Plans charge
about ₹20–22 per included attendee-hour, keeping ~55–60% margin if every attendee watches every minute and ~80%+
at typical attendance (half attend, watching three-quarters).

**Instant quotes** (`/pricing#quote`): visitors enter events, attendees, hours, billing, how long to keep
recordings and how many attendees will watch replays, and see a price. The formula assumes full attendance, charges
₹22.22 per attendee-hour up to 3,000 a month and ₹21 up to 10,000, with a ₹9,999 minimum; annual billing charges
10 months for 12. Recordings add ₹300 per recorded hour (covers broadcasting; first month of storage included),
₹50 per recorded hour for each extra month kept, and ₹15 per replay viewer-hour beyond 20% of live attendee-hours. If a standard plan covers the usage, that plan's price is
shown. Sessions over 1,000 attendees or more than 10,000 attendee-hours get "we'll quote you personally". Every
request is saved, and admins plus the customer get an email.

**Admin quote tool** (`/admin/quotes`): the same calculator with costs (live viewing, broadcasting, recording
storage, replay viewing), payment fees and margins for LiveKit and Mux, a discount or manual price, a warning below 55% margin, saving quotes from email/WhatsApp enquiries, and a
list of all requests with status (new / contacted / won / lost).

To change prices, edit `src/lib/plans.ts` (and the rate tiers in `src/lib/pricing.ts` to match). Limits are copied
onto a workspace when a plan is bought, so a single customer can also be adjusted in `/admin`.

## Suggested next steps

- Moderated Q&A with upvoting and live polls (LiveKit data messages)
- Razorpay Subscriptions for automatic renewal, GST invoices, and a Stripe option for international customers
- Team invitations and roles, custom branding (logo, colors) and custom domains per workspace
- Captions and AI session summaries for replays
- Track attendee-hours per workspace for overage billing
- Reminder emails (a Render cron job), calendar invites (.ics), and CRM export
- Enterprise SSO (e.g. WorkOS) and audit logs
