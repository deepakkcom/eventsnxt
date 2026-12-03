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
| Keynotes | One click creates a **Mux** live stream; attendees watch HLS at any scale; recording saved for replay |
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

## Changing plans and prices

Edit `src/lib/plans.ts`. Limits are copied onto a workspace when a plan is bought, so you can also adjust a single
customer's limits directly in the `workspaces` table.

## Suggested next steps

- Moderated Q&A with upvoting and live polls (LiveKit data messages)
- Send the LiveKit panel stage to Mux automatically (LiveKit Egress → RTMP), so panels can also scale to big audiences
- Razorpay Subscriptions for automatic renewal, GST invoices, and a Stripe option for international customers
- Team invitations and roles, custom branding (logo, colors) and custom domains per workspace
- Replays page using Mux recordings, captions and AI session summaries
- Reminder emails (a Render cron job), calendar invites (.ics), and CRM export
- Enterprise SSO (e.g. WorkOS) and audit logs
