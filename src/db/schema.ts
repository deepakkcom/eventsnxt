import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  uniqueIndex,
  index,
  primaryKey,
  jsonb,
} from "drizzle-orm/pg-core";

/* ---------- Enums ---------- */

export const roleEnum = pgEnum("member_role", ["owner", "organizer", "moderator", "producer", "helpdesk", "analyst"]);

export const planEnum = pgEnum("plan_tier", ["free", "starter", "pro", "enterprise", "one_time", "growth"]);

export const eventStatusEnum = pgEnum("event_status", ["draft", "published", "live", "ended"]);

export const sessionTypeEnum = pgEnum("session_type", [
  "webinar", // one or a few presenters, large audience
  "panel", // several speakers + moderator on stage
  "keynote", // broadcast to many via Mux (HLS)
  "breakout", // parallel small rooms
]);

export const regStatusEnum = pgEnum("registration_status", ["pending", "approved", "rejected", "cancelled"]);

/* ---------- Tenancy ---------- */

/** A customer account: an enterprise, research institute or media firm. */
export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  brandColor: text("brand_color").default("#4f46e5").notNull(),
  /** Where attendees' replies go (Reply-To on event emails); shown on event pages. */
  contactEmail: text("contact_email"),
  plan: planEnum("plan").default("free").notNull(),
  // Plan limits are copied onto the workspace so they can be changed per customer.
  maxEvents: integer("max_events").default(1).notNull(),
  maxAttendeesPerEvent: integer("max_attendees_per_event").default(50).notNull(),
  /** How long published replays stay available (months). */
  replayMonths: integer("replay_months").default(0).notNull(),
  /** Team members allowed, including the owner (pending invitations count too). */
  maxSeats: integer("max_seats").default(1).notNull(),
  /** Other platforms (YouTube, LinkedIn…) a broadcast session can also stream to. */
  maxStreamTargets: integer("max_stream_targets").default(0).notNull(),
  planRenewsAt: timestamp("plan_renews_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").default("organizer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("membership_unique").on(t.workspaceId, t.userId)],
);

/** Pending team invitations, accepted through an emailed link. */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: roleEnum("role").notNull(),
    token: text("token").notNull().unique(),
    invitedBy: text("invited_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (t) => [index("invitations_workspace_idx").on(t.workspaceId)],
);

/* ---------- Events ---------- */

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").default("").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    timezone: text("timezone").default("Asia/Kolkata").notNull(),
    status: eventStatusEnum("status").default("draft").notNull(),
    requiresApproval: boolean("requires_approval").default(false).notNull(),
    capacity: integer("capacity"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("events_workspace_idx").on(t.workspaceId)],
);

/** An agenda item: a webinar, panel, keynote or a set of breakout rooms. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    type: sessionTypeEnum("type").default("webinar").notNull(),
    track: text("track").default("Main stage").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    speakers: text("speakers").default("").notNull(), // comma-separated names for the MVP
    // Broadcast mode (Mux): attendees watch an HLS stream instead of joining the LiveKit room.
    // Enabled when muxLiveStreamId is set.
    muxLiveStreamId: text("mux_live_stream_id"),
    muxStreamKey: text("mux_stream_key"),
    muxPlaybackId: text("mux_playback_id"),
    /** LiveKit egress sending the stage to Mux while the broadcast is running. */
    egressId: text("egress_id"),
    broadcastStartedAt: timestamp("broadcast_started_at", { withTimezone: true }),
    /** A test broadcast: the host and the platforms' previews see it, attendees don't. */
    broadcastTest: boolean("broadcast_test").default(false).notNull(),
    /** When the last broadcast stopped: Mux keeps the stream open ~1 minute after, locking platform changes. */
    broadcastStoppedAt: timestamp("broadcast_stopped_at", { withTimezone: true }),
    /** Stage layout chosen by the host/producer: speaker | grid | spotlight. Also drives the broadcast. */
    stageLayout: text("stage_layout").default("speaker").notNull(),
    /** LiveKit identity of the person in the spotlight (layout "spotlight"). */
    spotlightIdentity: text("spotlight_identity"),
    /** Short code for the speaker invite link (/s/<code>); reset it to cut off an old link. */
    speakerCode: text("speaker_code").unique(),
    /** Mux recordings made by test broadcasts, never offered as replays. */
    testAssetIds: jsonb("test_asset_ids").$type<string[]>().default([]).notNull(),
    // Replay (Mux recording of the broadcast)
    replayAssetId: text("replay_asset_id"),
    replayPlaybackId: text("replay_playback_id"),
    replayUntil: timestamp("replay_until", { withTimezone: true }),
  },
  (t) => [index("sessions_event_idx").on(t.eventId)],
);

export const streamPlatformEnum = pgEnum("stream_platform", ["youtube", "linkedin", "facebook", "custom"]);

/** "Also stream to": a Mux simulcast target that copies a broadcast session to another platform. */
export const streamTargets = pgTable(
  "stream_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    platform: streamPlatformEnum("platform").notNull(),
    label: text("label").default("").notNull(),
    url: text("url").notNull(),
    /** Secret: shown masked in the dashboard. */
    streamKey: text("stream_key").notNull(),
    muxTargetId: text("mux_target_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stream_targets_session_idx").on(t.sessionId)],
);

/** A LiveKit room. Webinars/panels have one; breakouts have several. */
export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    capacity: integer("capacity").default(25).notNull(),
  },
  (t) => [index("rooms_session_idx").on(t.sessionId)],
);

/* ---------- Audience ---------- */

export const questionStatusEnum = pgEnum("question_status", ["pending", "approved", "answered", "hidden"]);
export const questionKindEnum = pgEnum("question_kind", ["question", "help"]);

/**
 * Audience questions (kind "question") and help-desk requests (kind "help").
 * Questions flow: pending → approved (visible, votable) → answered (live or in text), or hidden.
 * Help requests are private between the attendee and the help desk.
 */
export const sessionQuestions = pgTable(
  "session_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id"),
    name: text("name").notNull(),
    body: text("body").notNull(),
    kind: questionKindEnum("kind").default("question").notNull(),
    status: questionStatusEnum("status").default("pending").notNull(),
    anonymous: boolean("anonymous").default(false).notNull(),
    votes: integer("votes").default(0).notNull(),
    answerText: text("answer_text"),
    answeredBy: text("answered_by"),
    /** Set when a moderator pushes the question to the speakers' "Next question" card. */
    onStageAt: timestamp("on_stage_at", { withTimezone: true }),
    mergedIntoId: uuid("merged_into_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("questions_session_idx").on(t.sessionId), index("questions_registration_idx").on(t.registrationId)],
);

/* ---------- Polls ---------- */

export const pollKindEnum = pgEnum("poll_kind", ["single", "multiple", "rating", "nps", "word_cloud", "open_text", "quiz"]);
export const pollStatusEnum = pgEnum("poll_status", ["draft", "open", "closed"]);
export const pollResultsEnum = pgEnum("poll_results", ["live", "after_close", "hidden"]);

/** A poll on a session. Prepared as a draft, opened live, then closed. */
export const polls = pgTable(
  "polls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    kind: pollKindEnum("kind").notNull(),
    /** Choices for single / multiple / quiz. */
    options: jsonb("options").$type<string[]>().default([]).notNull(),
    /** Index of the right answer (quiz only). */
    correctIndex: integer("correct_index"),
    showResults: pollResultsEnum("show_results").default("live").notNull(),
    status: pollStatusEnum("status").default("draft").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("polls_session_idx").on(t.sessionId)],
);

/** One answer per attendee per poll. Shape depends on the poll kind (see lib/polls.ts). */
export const pollResponses = pgTable(
  "poll_responses",
  {
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id").notNull(),
    name: text("name").notNull(),
    answer: jsonb("answer").$type<number[] | number | string>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.pollId, t.registrationId] })],
);

/* ---------- Raise hand ---------- */

export const handStatusEnum = pgEnum("hand_status", ["raised", "invited", "lowered"]);

/** Attendees asking to speak. "invited" lets them join the stage with camera and mic. */
export const handRaises = pgTable(
  "hand_raises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id").notNull(),
    name: text("name").notNull(),
    status: handStatusEnum("status").default("raised").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("hand_session_registration").on(t.sessionId, t.registrationId)],
);

/** One upvote per attendee per question. */
export const questionVotes = pgTable(
  "question_votes",
  {
    questionId: uuid("question_id")
      .notNull()
      .references(() => sessionQuestions.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.registrationId] })],
);

export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    organization: text("organization").default("").notNull(),
    jobTitle: text("job_title").default("").notNull(),
    status: regStatusEnum("status").default("approved").notNull(),
    /** Secret token in the attendee's personal join link. */
    accessToken: text("access_token").notNull().unique(),
    // Audience-acquisition attribution
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    referredBy: text("referred_by"),
    attendedAt: timestamp("attended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("registration_event_email").on(t.eventId, t.email)],
);

/* ---------- Billing ---------- */

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(), // "razorpay" | "stripe"
  providerRef: text("provider_ref").notNull().unique(),
  plan: planEnum("plan").notNull(),
  amountMinor: integer("amount_minor").notNull(), // paise / cents
  currency: text("currency").default("INR").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ---------- Sales ---------- */

export const quoteStatusEnum = pgEnum("quote_status", ["new", "contacted", "won", "lost"]);

/** Price requests from the public quote calculator, and quotes made by admins. */
export const quoteRequests = pgTable("quote_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  company: text("company").notNull(),
  phone: text("phone").default("").notNull(),
  billing: text("billing").notNull(), // "monthly" | "annual" | "one_time"
  eventsPerMonth: integer("events_per_month").notNull(),
  attendeesPerEvent: integer("attendees_per_event").notNull(),
  hoursPerEvent: integer("hours_per_event_x10").notNull(), // hours × 10, e.g. 15 = 1.5 h
  recordingMonths: integer("recording_months").default(1).notNull(),
  replayPercent: integer("replay_percent").default(20).notNull(),
  /** Other platforms each session is also streamed to (YouTube, LinkedIn…). */
  streamPlatforms: integer("stream_platforms").default(0).notNull(),
  notes: text("notes").default("").notNull(),
  /** Price shown to the customer (INR, excl. GST); null when it needs a manual quote. */
  quotedInr: integer("quoted_inr"),
  source: text("source").default("website").notNull(), // "website" | "admin"
  status: quoteStatusEnum("status").default("new").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Workspace = typeof workspaces.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
