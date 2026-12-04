/**
 * Team roles and what each can do. Used by pages (to show controls) and actions (to enforce).
 *
 * owner      everything, including billing, settings and team roles
 * organizer  run events end to end; invite team members
 * producer   run the stage: join as host, broadcast, push questions to speakers
 * moderator  Q&A moderation and help desk
 * helpdesk   answer attendees' help requests
 * analyst    view-only: events, registrations, reports, exports
 */
export type Role = "owner" | "organizer" | "producer" | "moderator" | "helpdesk" | "analyst";

export type Capability =
  | "manage_events" // create/edit events and sessions, publish, go live, approvals, replays
  | "run_stage" // join as host, start/stop broadcast
  | "moderate" // Q&A queue: approve, hide, answer, merge, push to stage
  | "helpdesk" // reply to help requests
  | "view" // see events, registrations, reports, exports
  | "invite" // invite team members
  | "manage_team" // change roles, remove members
  | "billing" // plans and payments
  | "settings"; // workspace settings

const CAN: Record<Role, Capability[]> = {
  owner: ["manage_events", "run_stage", "moderate", "helpdesk", "view", "invite", "manage_team", "billing", "settings"],
  organizer: ["manage_events", "run_stage", "moderate", "helpdesk", "view", "invite"],
  producer: ["run_stage", "moderate", "view"],
  moderator: ["moderate", "helpdesk", "view"],
  helpdesk: ["helpdesk", "view"],
  analyst: ["view"],
};

export function can(role: string | null | undefined, cap: Capability) {
  return Boolean(role && CAN[role as Role]?.includes(cap));
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  organizer: "Organizer",
  producer: "Producer",
  moderator: "Moderator",
  helpdesk: "Help desk",
  analyst: "Analyst",
};

export const ROLE_HELP: Record<Exclude<Role, "owner">, string> = {
  organizer: "Creates and runs events, registrations, emails and replays; can invite the team",
  producer: "Runs the stage: joins as host, starts the broadcast, sends questions to speakers",
  moderator: "Moderates Q&A and answers help requests",
  helpdesk: "Answers attendees' help requests",
  analyst: "View-only: events, registrations, reports and exports",
};

export const INVITABLE_ROLES = ["organizer", "producer", "moderator", "helpdesk", "analyst"] as const;
