import "server-only";
import { Resend } from "resend";

/**
 * Sends email through Resend when RESEND_API_KEY is set (free tier is enough to start).
 * Without a key, emails are printed to the server log so local dev and demos still work.
 */
export async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "EventSphere <onboarding@resend.dev>";
  if (!key) {
    console.log(`[email:dev] to=${to} subject="${subject}"\n${html.replace(/<[^>]+>/g, " ")}`);
    return;
  }
  try {
    await new Resend(key).emails.send({ from, to, subject, html });
  } catch (err) {
    // Never fail a registration because an email bounced.
    console.error("[email] send failed", err);
  }
}
