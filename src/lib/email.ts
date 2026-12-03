import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";

/**
 * Sends email through, in order of preference:
 *  1. Any SMTP mailbox (e.g. GoDaddy Professional Email or Microsoft 365) when SMTP_HOST is set
 *  2. Resend when RESEND_API_KEY is set
 *  3. Otherwise prints the email to the server log, so local dev and demos still work
 */

let smtp: Transporter | null = null;

function smtpTransport() {
  if (!process.env.SMTP_HOST) return null;
  if (!smtp) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    // 465 = SSL from the start; 587 = plain connection upgraded with STARTTLS. SMTP_SECURE overrides.
    const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465;
    smtp = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      requireTLS: !secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      // Give up quickly so a slow mail server never holds up a registration.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return smtp;
}

export function emailMode(): "smtp" | "resend" | "log" {
  if (process.env.SMTP_HOST) return "smtp";
  if (process.env.RESEND_API_KEY) return "resend";
  return "log";
}

/** The platform's sending address, e.g. noreply@eventsnxt.com. */
function senderAddress() {
  const configured = process.env.EMAIL_FROM;
  if (configured) {
    const m = /<([^>]+)>/.exec(configured);
    return m ? m[1] : configured.trim();
  }
  // Mailbox providers like GoDaddy only send "from" the signed-in address.
  return process.env.SMTP_USER || "onboarding@resend.dev";
}

/** Strips characters that could break or spoof an email header. */
function headerSafe(name: string) {
  return name.replace(/["<>\r\n,;]/g, "").trim().slice(0, 60);
}

/**
 * "Acme Research via EventsNxt <noreply@eventsnxt.com>" for organizer emails,
 * "EventsNxt <noreply@eventsnxt.com>" for platform emails.
 */
function fromHeader(fromName?: string) {
  const name = fromName ? `${headerSafe(fromName)} via EventsNxt` : "EventsNxt";
  return `"${name}" <${senderAddress()}>`;
}

/** Plain-text version of an email body for clients that don't show HTML. */
function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

export type EmailOptions = {
  /** Organizer name shown as "<name> via EventsNxt". */
  fromName?: string;
  /** Where replies go, normally the organizer's contact email. */
  replyTo?: string | null;
  /** Throw instead of logging failures (used by the test button). */
  throwOnError?: boolean;
};

/** Sends an email. Never throws unless `throwOnError` is set. */
export async function sendEmail(to: string, subject: string, html: string, opts: EmailOptions = {}) {
  const from = fromHeader(opts.fromName);
  const replyTo = opts.replyTo || undefined;
  const throwOnError = opts.throwOnError ?? false;
  try {
    const transport = smtpTransport();
    if (transport) {
      await transport.sendMail({ from, to, replyTo, subject, html, text: htmlToText(html) });
      return;
    }
    if (process.env.RESEND_API_KEY) {
      const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from, to, replyTo, subject, html });
      if (error) throw new Error(error.message);
      return;
    }
    console.log(`[email:dev] from=${from} to=${to} replyTo=${replyTo ?? "-"} subject="${subject}"\n${htmlToText(html)}`);
  } catch (err) {
    console.error("[email] send failed", err);
    // Never fail a registration because an email bounced.
    if (throwOnError) throw err;
  }
}
