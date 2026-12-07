import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env/server";
import { isValidCronAuthorization } from "@/lib/alerts/cron-auth";
import { verifyQStashSignature } from "@/lib/alerts/qstash-auth";
import { deliverPendingAlertEmails, evaluateEnabledAlerts } from "@/lib/alerts/processor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function getErrorDiagnostics(error: unknown) {
  const errorType =
    error instanceof Error ? error.name : "UnknownError";

  let current: unknown =
    error instanceof Error
      ? (error as Error & { cause?: unknown }).cause
      : undefined;

  let causeDetails: Record<string, unknown> | undefined;

  // Follow nested causes without logging SQL queries or bound parameters.
  for (let depth = 0; depth < 4; depth++) {
    if (!current || typeof current !== "object") {
      break;
    }

    const candidate = current as Record<string, unknown>;
    causeDetails = candidate;
    current = candidate.cause;
  }

  return {
    errorType,
    cause: causeDetails
      ? {
          name: causeDetails.name,
          message: causeDetails.message,
          code: causeDetails.code,
          schema: causeDetails.schema,
          table: causeDetails.table,
          column: causeDetails.column,
          constraint: causeDetails.constraint,
        }
      : undefined,
  };
}

async function runAlertWorker(): Promise<NextResponse> {
  // Delivery must run even when CoinGecko evaluation fails; otherwise a
  // market-data outage would also stall already-persisted email notifications.
  let evaluation: unknown;
  let evaluationFailed = false;
  try {
    evaluation = await evaluateEnabledAlerts();
  } catch (error) {
    evaluationFailed = true;
    console.error(
      "[cron/alerts] evaluation failed",
      getErrorDiagnostics(error)
    );
  }

  let delivery: unknown;
  let deliveryFailed = false;
  try {
    delivery = await deliverPendingAlertEmails();
  } catch (error) {
    deliveryFailed = true;
    console.error(
      "[cron/alerts] email delivery failed",
      getErrorDiagnostics(error)
    );
  }

  if (evaluationFailed || deliveryFailed) {
    return NextResponse.json({
      success: false,
      evaluation: evaluation ?? null,
      delivery: delivery ?? null,
      error: "One or more alert processing stages failed.",
    }, {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({ success: true, evaluation, delivery }, {
    headers: { "Cache-Control": "no-store" },
  });
}

// GET is reserved for protected manual/operational invocations.
export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!isValidCronAuthorization(
    request.headers.get("authorization"),
    serverEnv.alertsCronSecret
  )) {
    return NextResponse.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return runAlertWorker();
}

// QStash signs every scheduled POST. Manual POST invocation remains available
// through the explicitly configured Bearer secret for operational testing.
export async function POST(request: NextRequest): Promise<NextResponse> {
  const signature = request.headers.get("upstash-signature");
  let authenticated = false;

  if (signature) {
    const body = await request.text();
    const verification = await verifyQStashSignature({
      signature,
      body,
      // Do not use request.url here: Vercel/proxy URLs can differ from the
      // exact public URL that QStash signed as the JWT subject.
      url: serverEnv.qstashEndpointUrl ?? "",
      currentSigningKey: serverEnv.qstashCurrentSigningKey,
      nextSigningKey: serverEnv.qstashNextSigningKey,
    });

    authenticated = verification.valid;

    if (!verification.valid) {
      // Log only a reason code and configuration-presence flags.
      // Never log the signature, signing keys, request body, or bypass secret.
      console.warn("[cron/alerts] QStash signature rejected", {
        reason: verification.reason,
        endpointConfigured: Boolean(serverEnv.qstashEndpointUrl),
        // These are public deployment URLs, not credentials. Including them
        // makes destination mismatches diagnosable without exposing secrets.
        configuredEndpoint: serverEnv.qstashEndpointUrl ?? null,
        vercelUrl: process.env.VERCEL_URL ?? null,
        vercelBranchUrl: process.env.VERCEL_BRANCH_URL ?? null,
        currentSigningKeyConfigured: Boolean(serverEnv.qstashCurrentSigningKey),
        nextSigningKeyConfigured: Boolean(serverEnv.qstashNextSigningKey),
      });
    }
  } else {
    authenticated = isValidCronAuthorization(
      request.headers.get("authorization"),
      serverEnv.alertsCronSecret
    );
  }

  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return runAlertWorker();
}
