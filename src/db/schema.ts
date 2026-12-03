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
} from "drizzle-orm/pg-core";

/* ---------- Enums ---------- */

export const roleEnum = pgEnum("member_role", ["owner", "organizer", "moderator"]);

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
  },
  (t) => [uniqueIndex("membership_unique").on(t.workspaceId, t.userId)],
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
    // Replay (Mux recording of the broadcast)
    replayAssetId: text("replay_asset_id"),
    replayPlaybackId: text("replay_playback_id"),
    replayUntil: timestamp("replay_until", { withTimezone: true }),
  },
  (t) => [index("sessions_event_idx").on(t.eventId)],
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

/** Questions sent by broadcast viewers, shown to hosts beside the stage. */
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
    answered: boolean("answered").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("questions_session_idx").on(t.sessionId)],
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
