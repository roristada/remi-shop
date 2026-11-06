import "server-only";
import { Resend } from "resend";
import { serverEnv } from "@/lib/env.server";

export function isEmailConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

/** Sends one email. Never throws: callers decide what a failure means. The recipient is not logged. */
export async function sendEmail(message: { to: string; subject: string; html: string; text: string }): Promise<boolean> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  try {
    const { error } = await new Resend(env.RESEND_API_KEY).emails.send({ from: env.EMAIL_FROM, ...message });
    if (error) console.error("Email send failed", { name: error.name });
    return !error;
  } catch (error) {
    console.error("Email send failed", { error });
    return false;
  }
}
