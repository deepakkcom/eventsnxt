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

function fromAddress() {
  if (process.env.EMAIL_FROM) return process.env.EMAIL_FROM;
  // Mailbox providers like GoDaddy only send "from" the signed-in address.
  if (process.env.SMTP_USER) return `EventsNxt <${process.env.SMTP_USER}>`;
  return "EventsNxt <onboarding@resend.dev>";
}

/** Sends an email. Throws only when `throwOnError` is set (used by the test button). */
export async function sendEmail(to: string, subject: string, html: string, throwOnError = false) {
  const from = fromAddress();
  try {
    const transport = smtpTransport();
    if (transport) {
      await transport.sendMail({ from, to, subject, html, text: html.replace(/<[^>]+>/g, " ") });
      return;
    }
    if (process.env.RESEND_API_KEY) {
      const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from, to, subject, html });
      if (error) throw new Error(error.message);
      return;
    }
    console.log(`[email:dev] to=${to} subject="${subject}"\n${html.replace(/<[^>]+>/g, " ")}`);
  } catch (err) {
    console.error("[email] send failed", err);
    // Never fail a registration because an email bounced.
    if (throwOnError) throw err;
  }
}
