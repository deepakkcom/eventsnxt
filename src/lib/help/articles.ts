/**
 * Help centre articles. Plain text with light Markdown (see lib/help/markdown.ts):
 * ## heading, - bullets, 1. steps, **bold**, `code`, [link](/path), > tip.
 * Tokens like {plans:qaModeration} are filled in from lib/plans.ts so plan details stay correct.
 */

export type HelpCategory = "getting-started" | "on-the-day" | "broadcast" | "streaming" | "engagement" | "attendees" | "plans";

export const CATEGORIES: { id: HelpCategory; title: string; blurb: string }[] = [
  { id: "getting-started", title: "Getting started", blurb: "Create events, sessions, registration and your team" },
  { id: "on-the-day", title: "On the day", blurb: "Going live, speakers, layouts and ending well" },
  { id: "broadcast", title: "Broadcast and replays", blurb: "Large audiences, test broadcasts, recordings" },
  { id: "streaming", title: "YouTube, LinkedIn and more", blurb: "Stream your session to other platforms" },
  { id: "engagement", title: "Q&A, polls and hands", blurb: "Moderated questions, polls, raise hand" },
  { id: "attendees", title: "For attendees and speakers", blurb: "Joining, camera and microphone, speaking" },
  { id: "plans", title: "Plans and billing", blurb: "What's included, quotes and payments" },
];

export type HelpArticle = {
  slug: string;
  category: HelpCategory;
  title: string;
  summary: string;
  /** Extra words people might search for (synonyms, other languages, common misspellings). */
  keywords?: string;
  body: string;
};

export const ARTICLES: HelpArticle[] = [
  /* ---------------- Getting started ---------------- */
  {
    slug: "create-your-first-event",
    category: "getting-started",
    title: "Create your first event",
    summary: "From a blank workspace to a published event page people can register on.",
    keywords: "new event setup start begin publish",
    body: `
1. In the dashboard, fill in **Create an event**: title, start and end, and time zone. Tick **Approve registrations manually** if you want to vet who gets in.
2. Open the event and **add sessions**: give each a title, a format (webinar, panel, keynote or breakout) and its time. See [Which session format should I choose?](/help/session-formats).
3. Click **Publish & open registration**. Your public event page goes live and people can register.
4. Share the public link (shown at the top of the event page) by email, LinkedIn or your website.

> You can keep editing sessions after publishing. Registered attendees always see the latest times.

## What attendees receive
Each person who registers gets an email with their personal link to the **event lobby**, where they join sessions on the day. If you approve registrations manually, the email goes out when you approve them.
`,
  },
  {
    slug: "session-formats",
    category: "getting-started",
    title: "Which session format should I choose?",
    summary: "Webinar, panel, keynote or breakout room, and when to switch on broadcast mode.",
    keywords: "type webinar panel keynote breakout room discussion format",
    body: `
- **Webinar:** one or two presenters, the audience watches and asks questions.
- **Panel:** several speakers and a moderator on stage; the audience watches, chats and asks questions.
- **Keynote:** a single headline talk; works well with broadcast mode for large audiences.
- **Breakout room:** small-group discussion where **everyone** can turn on camera and mic.

On webinars, panels and keynotes only speakers appear on stage; attendees are counted as "watching" and take part through Q&A, polls, chat and reactions. Attendees can be brought on stage with [raise hand](/help/raise-hand).

## Large audiences
For more than a few hundred attendees, or when you also want to stream to YouTube or LinkedIn, turn on [broadcast mode](/help/broadcast-mode) for the session.
`,
  },
  {
    slug: "registration",
    category: "getting-started",
    title: "Registrations, approvals and exports",
    summary: "Approve or reject registrations and download the list as a spreadsheet.",
    keywords: "attendees list csv excel export approve reject pending signup",
    body: `
- **Open registration:** everyone who registers is approved straight away and gets their lobby link.
- **Manual approval:** registrations wait as **Pending approval** on the event page. Approve or reject each one; approved people get their lobby link by email.
- **Export:** the event page has a CSV download of all registrations, which opens in Excel or Google Sheets.

Each plan has a maximum number of attendees per event; see [Plans and what's included](/help/plans).
`,
  },
  {
    slug: "team-and-roles",
    category: "getting-started",
    title: "Invite your team and choose roles",
    summary: "Who can do what: organiser, producer, moderator, help desk and analyst.",
    keywords: "team members invite colleague permissions role seat user access",
    body: `
Go to **Team** in the dashboard, enter a colleague's email and pick a role. They get an email invitation.

{roles}

Your plan sets how many team seats you have ({plans:teamSeats}). Pending invitations count towards seats until they're accepted or revoked.
`,
  },

  /* ---------------- On the day ---------------- */
  {
    slug: "going-live",
    category: "on-the-day",
    title: "Going live on the day",
    summary: "A simple run-of-show checklist from 30 minutes before to the end.",
    keywords: "start event live run of show checklist host end",
    body: `
## 30 minutes before
1. Open the event and click **Go live**. Attendees can now enter the lobby.
2. Click **Join as host** on the session and check your camera and microphone.
3. Send your speakers their [invite link](/help/invite-speakers) if you haven't already.
4. In broadcast mode, press **Test broadcast** and **Preview** to check the picture ([how](/help/test-broadcast)).

## During the session
- Choose the [stage layout](/help/stage-layouts) for everyone.
- Your moderators handle [Q&A](/help/qa-moderation) and launch [polls](/help/polls).

## Afterwards
- Stop the broadcast (if any), then click **End event**.
- Publish the [replay](/help/replays) if your plan includes it.

> Platform updates are held back automatically while any event is live, so nothing changes under you mid-event.
`,
  },
  {
    slug: "invite-speakers",
    category: "on-the-day",
    title: "Invite speakers",
    summary: "Send the short speaker link; reset it if it reaches the wrong person.",
    keywords: "speaker link panelist presenter guest invite url copy reset",
    body: `
1. On the event page, open **Speaker invite link** under the session.
2. Click **Copy** and send the link to your speakers only. Anyone with it can speak on stage.
3. Speakers open it, enter their name and join the stage with camera and mic. No account is needed.

**Leaked or forwarded by mistake?** Click **Reset the link**. The old link stops working at once; send the new one to your speakers.

> Ask speakers to join 15 minutes early from a laptop with Chrome or Edge, and to read [Camera or microphone not working](/help/camera-microphone).

## Speaking from a phone
Phones work, but **turn on auto-rotate and hold the phone sideways** (landscape). Held upright, the picture is tall and narrow, so the stage shows it with dark bars at the sides. With rotation locked, the phone doesn't know it's sideways and your picture appears on its side. Prop the phone up rather than holding it, and use earphones for clearer sound.
`,
  },
  {
    slug: "stage-layouts",
    category: "on-the-day",
    title: "Stage layouts: Speaker focus, Grid and Spotlight",
    summary: "Choose how speakers appear for everyone, including the broadcast.",
    keywords: "layout grid spotlight speaker view focus screen share arrangement",
    body: `
The host sees **Layout for all** at the top right of the stage:

- **Speaker focus:** whoever is talking is shown large, the others in a strip.
- **Grid:** all speakers the same size.
- **Spotlight:** only one person you choose, for a keynote moment or a single answer.

The change happens instantly for everyone on stage **and in the broadcast**, without restarting it. A shared screen always takes the main area.

Attendees on the stage can pick their own **View** (Host's choice, Speaker focus or Grid). In broadcast mode everyone watches one video, so they always see the host's layout.
`,
  },

  /* ---------------- Broadcast ---------------- */
  {
    slug: "broadcast-mode",
    category: "broadcast",
    title: "Broadcast mode for large audiences",
    summary: "What broadcast mode does and when to switch it on.",
    keywords: "broadcast large audience thousands stream mux scale",
    body: `
In broadcast mode, speakers present on the stage as usual, and attendees watch a high-quality stream of it. This scales to very large audiences, and the stream is recorded.

- Turn it on per session: **Turn on broadcast mode** on the event page.
- The host starts and stops the broadcast from the stage.
- Attendees still ask questions, answer polls and react; questions reach speakers through moderators.
- Viewers see the stage a few seconds behind the speakers. That's normal for streaming.

Broadcast mode is also what lets you [stream to YouTube, LinkedIn or Facebook](/help/stream-youtube).
`,
  },
  {
    slug: "test-broadcast",
    category: "broadcast",
    title: "Test your broadcast before going live",
    summary: "Check picture and sound privately; attendees can't see a test.",
    keywords: "test rehearsal preview practice check dry run",
    body: `
1. Join the session as host.
2. Press **Test broadcast**. Attendees don't see it; it works even before the event is live.
3. Press **Preview** to see what viewers will see (muted, a few seconds behind).
4. When you're ready: **Go live now** turns the test into the real broadcast without a break. Or press **End test**.

Platforms you've added (YouTube, LinkedIn…) receive the test too. To keep it private there, turn off auto-start on YouTube and don't press Go live on LinkedIn or Facebook.

A test's recording is never used as the replay, and it's deleted when you publish one.
`,
  },
  {
    slug: "replays",
    category: "broadcast",
    title: "Recordings and replays",
    summary: "Publish the recording for registered attendees, and how long it's kept.",
    keywords: "recording replay video on demand watch later download keep delete",
    body: `
Every broadcast is recorded. After the broadcast, click **Publish replay** on the event page; registered attendees can then watch it from their lobby link.

- How long replays stay available depends on your plan: {plans:replayMonths}.
- **Remove replay and delete recording** takes it down and deletes the video.
- Test broadcasts are never published as the replay.

Need recordings on a plan that doesn't include them, or for longer? [Ask for a quote](/pricing#quote).
`,
  },
  {
    slug: "stream-from-obs",
    category: "broadcast",
    title: "Stream from OBS or a hardware encoder",
    summary: "Use your own production setup instead of the EventsNxt stage.",
    keywords: "obs encoder vmix wirecast rtmp external production studio",
    body: `
With broadcast mode on, open **Stream from OBS or an encoder instead** on the event page. It shows a **Server** and a **Stream key**.

1. In OBS: Settings → Stream → Service **Custom**.
2. Paste the Server and the Stream key, then **Start Streaming**.

Keep the stream key private: anyone with it can send video to your session. To get a new one, turn broadcast mode off and on again (this also clears any platforms you added).
`,
  },

  /* ---------------- Streaming ---------------- */
  {
    slug: "stream-youtube",
    category: "streaming",
    title: "Stream to YouTube",
    summary: "Find your YouTube stream key and avoid the vertical-stream trap.",
    keywords: "youtube stream key live control room studio encoder vertical shorts",
    body: `
## On YouTube
1. Open **YouTube Studio** → **Create** → **Go live**. The first time, YouTube may ask you to verify your channel with a phone number and can take up to 24 hours to switch live streaming on.
2. Choose **Encoder** (sometimes "Streaming software").
3. Fill in the details. Choose **No, it's not made for kids** unless it is (live chat is switched off for kids' streams).
4. In the **Live Control Room**, copy the box labelled **Stream key**, **not** the Stream URL.
5. **Switch the vertical stream off.** If YouTube shows "Set up your vertical stream to continue", open the vertical preview's **Vertical canvas** or **Encoder** menu and choose **Vertical stream off**. Otherwise YouTube waits forever for a second, vertical stream.

## In EventsNxt
1. On the event page, under the session: **Also stream to** → **YouTube**.
2. Paste the stream key and click **Add YouTube**.
3. Run a [test broadcast](/help/test-broadcast). YouTube's preview should show your stage within 10–20 seconds.

> Leave **Auto-start** on in YouTube to go live as soon as your broadcast starts, or turn it off to check the preview first and press Go live in YouTube yourself.

Set platforms up **before** the broadcast: see [why platforms lock during a broadcast](/help/platforms-locked).
`,
  },
  {
    slug: "stream-linkedin",
    category: "streaming",
    title: "Stream to LinkedIn",
    summary: "LinkedIn gives the stream URL and key only shortly before your scheduled start.",
    keywords: "linkedin live event custom stream rtmp company page profile",
    body: `
## Before you start
- Your LinkedIn profile or Page must have **LinkedIn Live access**; LinkedIn reviews eligibility.
- Create a **LinkedIn Live event** on LinkedIn for the same time as your session.

## Getting the URL and key
LinkedIn makes them available on the **Manage streams** page of LinkedIn's Live Studio: **1 hour before** the scheduled start, or **2 hours** for verified Pages. Click **Prepare to go live**, then **Get URL**, and copy both the **Stream URL** and the **Stream key**.

## In EventsNxt
1. **Also stream to** → **LinkedIn**. Paste the Stream URL and the Stream key, then **Add LinkedIn**.
2. Run a [test broadcast](/help/test-broadcast); LinkedIn shows a preview. Then go live.

> Because platforms can only be added while nothing is broadcasting, add LinkedIn in that window before your broadcast starts, and allow a minute between a test and the real broadcast.
`,
  },
  {
    slug: "stream-facebook",
    category: "streaming",
    title: "Stream to Facebook",
    summary: "Use a persistent stream key from Facebook Live Producer.",
    keywords: "facebook live producer meta page group stream key persistent",
    body: `
1. On a computer, go to **facebook.com/live/create** and choose where to post (your Page, profile or group).
2. Choose **Streaming software** as the video source.
3. Turn on **Use a persistent stream key** (under Advanced settings) so the key keeps working for future sessions.
4. Copy the **Stream key**.
5. In EventsNxt: **Also stream to** → **Facebook**, paste the key, **Add Facebook**.

> If Facebook shows a server URL other than \`rtmps://live-api-s.facebook.com:443/rtmp/\`, add it as **Other (RTMP)** with that URL instead.
`,
  },
  {
    slug: "stream-other-platforms",
    category: "streaming",
    title: "Vimeo, Twitch, X, Teams and other platforms",
    summary: "Any platform that accepts RTMP; what about Instagram?",
    keywords: "vimeo twitch x twitter teams town hall telegram restream kick instagram rtmp other",
    body: `
Choose **Other (RTMP)**, then pick the platform for a hint on where to find its details: Vimeo, Twitch, X (Twitter), Microsoft Teams town hall, Telegram, Restream or Kick. Paste the **Stream URL** and **Stream key** from that platform.

- **Restream** forwards one stream to many more platforms at once.
- **Instagram** isn't supported: it doesn't offer a stable stream key for outside tools.

Your plan sets how many platforms each session can stream to: {plans:streamTargets}.
`,
  },
  {
    slug: "platforms-locked",
    category: "streaming",
    title: "Why can't I add or remove platforms during a broadcast?",
    summary: "Platforms lock while broadcasting and for about a minute after.",
    keywords: "locked cannot remove add platform finishing up error",
    body: `
The streaming service only accepts changes to platforms while the session isn't broadcasting. That includes test broadcasts, and the minute or so after a broadcast stops (it keeps the stream open briefly in case of a short drop).

- Set up all platforms **before** the event, then run a test broadcast to check them.
- After stopping, the event page shows **Finishing up…** and the Remove buttons come back by themselves after about a minute.
`,
  },
  {
    slug: "stream-not-reaching",
    category: "streaming",
    title: "\"Not reaching YouTube\" or the platform shows nothing",
    summary: "The usual causes: the URL pasted as the key, an expired key, or the platform waiting.",
    keywords: "not reaching error check stream key black no video troubleshoot",
    body: `
1. **Key or URL mix-up:** the key box needs the **Stream key**, not the Stream URL. If the saved key ends in "live2", it's YouTube's URL. Remove it and add the key.
2. **Expired key:** LinkedIn and non-persistent Facebook keys work for one stream only. Get a fresh key.
3. **The platform is waiting for something:** on YouTube, switch the vertical stream off ([YouTube guide](/help/stream-youtube)); on LinkedIn and Facebook, press Go live on their page if auto-start isn't on.
4. Still stuck? Stop the broadcast, wait a minute, remove the platform and add it again.
`,
  },

  /* ---------------- Engagement ---------------- */
  {
    slug: "qa-moderation",
    category: "engagement",
    title: "Q&A and the moderation console",
    summary: "Approve, merge, answer in writing and push questions to the speakers.",
    keywords: "questions q&a moderate approve hide merge answer console upvote",
    body: `
Attendees ask questions beside the stage and upvote others' questions. Your team sees them in the **Q&A and polls** console (button on each session); it updates every few seconds.

- **Approve** to show a question to everyone, or **hide** it.
- **Merge** duplicates; their votes add up.
- **Answer in text** for quick factual replies.
- **Send to speakers** to put a question on the speakers' screen as "Next question".
- Download all questions as a spreadsheet afterwards.

Questions wait for approval on {plans:qaModeration}. On other plans they appear straight away.

Attendees can also send **help requests** (for example "I can't hear"); the help desk answers them privately.
`,
  },
  {
    slug: "polls",
    category: "engagement",
    title: "Polls, quizzes and word clouds",
    summary: "Seven poll types you can prepare ahead and launch live.",
    keywords: "poll survey quiz word cloud rating nps vote leaderboard",
    body: `
Prepare polls in the console's **Polls** tab, then launch them during the session. Types:

- Single choice, multiple choice
- Rating (stars) and NPS (0–10)
- Word cloud and open text
- Quiz, with correct answers and a leaderboard

Results update live; you choose when to show them to attendees, and when to close the poll.
`,
  },
  {
    slug: "raise-hand",
    category: "engagement",
    title: "Raise hand and bring attendees on stage",
    summary: "Let an attendee speak on camera, then send them back to the audience.",
    keywords: "raise hand request to speak bring on stage attendee audience member invite",
    body: `
1. An attendee clicks **Raise hand**.
2. The host sees them in the **Hands** tab beside the stage and clicks **Bring on stage**.
3. The attendee gets a pop-up, checks camera and mic, and clicks **Join the stage**.
4. When they're done, they click **Leave stage**, or the host moves them back. Either way they return to the audience with Q&A and polls intact.
`,
  },

  /* ---------------- Attendees and speakers ---------------- */
  {
    slug: "joining-as-attendee",
    category: "attendees",
    title: "How do I join the event?",
    summary: "Use the link in your registration email to open your lobby.",
    keywords: "join link email lobby attend register cannot find access",
    body: `
1. Open the email you received after registering ("You're in: …") and click the link to your **lobby**.
2. When the event is live, click **Join** on the session.
3. Use Chrome, Edge, Safari or Firefox, on a laptop or phone. No app or download is needed.

Can't find the email? Check your spam or promotions folder and search for the event's name. If registrations need approval, you first get "Registration received", and the link arrives once the organiser approves you. Still missing? Reply to any email about the event; it reaches the organiser.
`,
  },
  {
    slug: "camera-microphone",
    category: "attendees",
    title: "Camera or microphone not working",
    summary: "Browser permission, antivirus pop-ups and other apps using the camera.",
    keywords: "camera webcam microphone mic permission blocked allow kaspersky norton antivirus not working black",
    body: `
1. **Allow the browser:** when the browser asks to use your camera and microphone, choose **Allow**. If you blocked it, click the camera or lock icon in the address bar and set both to **Allow**, then reload.
2. **Antivirus pop-ups:** Kaspersky, Norton and similar software may show "Google Chrome is using the webcam". Choose **Allow**. In Kaspersky you can stop these pop-ups under **Settings → Privacy → Webcam protection**.
3. **Another app has the camera:** close Zoom, Teams or other video apps and try again.
4. **On a phone:** allow camera and microphone for your browser in the phone's settings.
5. Still nothing? Try another browser (Chrome or Edge work best), or restart the computer.
`,
  },
  {
    slug: "invited-to-speak",
    category: "attendees",
    title: "I've been invited to speak",
    summary: "What happens when the host brings you on stage, and how to leave.",
    keywords: "invited speak stage pop up join leave guest",
    body: `
- A pop-up says **You're invited to speak**. Click **Join the stage**, or **Not now**.
- Check your camera and microphone on the next screen, then **Join the stage**. Everyone can now see and hear you.
- A green bar shows you're on stage. Click **Leave stage** when you're done; you go back to the audience.
- On a phone, turn on auto-rotate and hold it sideways for a fuller picture; held upright, you appear with dark bars at the sides.
`,
  },

  /* ---------------- Plans ---------------- */
  {
    slug: "plans",
    category: "plans",
    title: "Plans and what's included",
    summary: "How plans differ, annual billing, and custom quotes for larger events.",
    keywords: "price pricing plan upgrade cost subscription annual quote invoice payment razorpay gst",
    body: `
See the [pricing page](/pricing) for current prices. In short:

- Plans differ in events per period, attendees per event, hours per event, team seats, Q&A moderation, replays and streaming platforms.
- **Annual billing** charges 10 months for 12.
- Prices exclude 18% GST.
- Payments are processed securely by Razorpay.

Bigger or unusual events (thousands of attendees, long recordings, many platforms)? [Get a custom quote](/pricing#quote).
`,
  },
  {
    slug: "contact-support",
    category: "plans",
    title: "Contact support",
    summary: "How to reach the EventsNxt team.",
    keywords: "help support contact email problem issue bug",
    body: `
Email **{supportEmail}** with your event name and what happened. Screenshots help.

During a live event, include "LIVE" in the subject line so we see it first.
`,
  },
];
