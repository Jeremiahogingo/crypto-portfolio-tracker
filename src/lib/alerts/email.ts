import "server-only";

import { serverEnv } from "@/lib/env/server";
import { isRetryableResendFailure } from "@/lib/alerts/delivery-policy";

interface ResendResponse {
  id?: string;
  name?: string;
  message?: string;
}

export class ResendDeliveryError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly status?: number
  ) {
    super(message);
    this.name = "ResendDeliveryError";
  }
}

export async function sendAlertEmail(input: {
  from: string;
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<{ id: string }> {
  if (!serverEnv.resendApiKey) {
    throw new ResendDeliveryError("Resend API key is not configured.", false);
  }

  if (!input.from || !input.to || !input.idempotencyKey || input.idempotencyKey.length > 256) {
    throw new ResendDeliveryError("The persisted email delivery payload is invalid.", false);
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serverEnv.resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": input.idempotencyKey,
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    // A timeout may occur after Resend accepted the request. Retrying with
    // the same persisted payload and idempotency key prevents duplication.
    throw new ResendDeliveryError("Network error contacting Resend.", true);
  }

  const body = await response.json().catch(() => ({})) as ResendResponse;
  if (!response.ok || !body.id) {
    const retryable = isRetryableResendFailure(response.status, body.name);
    throw new ResendDeliveryError(
      `Resend rejected the email (HTTP ${response.status}).`,
      retryable,
      response.status
    );
  }

  return { id: body.id };
}
