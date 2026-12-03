import "server-only";

import { serverEnv } from "@/lib/env/server";

interface ResendResponse {
  id?: string;
  message?: string;
}

export async function sendAlertEmail(input: {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<{ id: string }> {
  if (!serverEnv.resendApiKey || !serverEnv.resendFromEmail) {
    throw new Error("Resend email delivery is not configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serverEnv.resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      from: serverEnv.resendFromEmail,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });

  const body = await response.json().catch(() => ({})) as ResendResponse;
  if (!response.ok || !body.id) {
    throw new Error(`Resend rejected the email (HTTP ${response.status}).`);
  }
  return { id: body.id };
}
