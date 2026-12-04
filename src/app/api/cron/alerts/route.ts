import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env/server";
import { isValidCronAuthorization } from "@/lib/alerts/cron-auth";
import { deliverPendingAlertEmails, evaluateEnabledAlerts } from "@/lib/alerts/processor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function runAlertWorker(request: NextRequest): Promise<NextResponse> {
  if (!isValidCronAuthorization(
    request.headers.get("authorization"),
    serverEnv.alertsCronSecret
  )) {
    return NextResponse.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // Delivery must run even when CoinGecko evaluation fails; otherwise a
  // market-data outage would also stall already-persisted email notifications.
  let evaluation: unknown;
  let evaluationFailed = false;
  try {
    evaluation = await evaluateEnabledAlerts();
  } catch (error) {
    evaluationFailed = true;
    console.error("[cron/alerts] evaluation failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }

  let delivery: unknown;
  let deliveryFailed = false;
  try {
    delivery = await deliverPendingAlertEmails();
  } catch (error) {
    deliveryFailed = true;
    console.error("[cron/alerts] email delivery failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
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

// Vercel Cron invokes configured jobs with GET requests.
export async function GET(request: NextRequest): Promise<NextResponse> {
  return runAlertWorker(request);
}

// POST remains available for authenticated manual/operational invocation.
export async function POST(request: NextRequest): Promise<NextResponse> {
  return runAlertWorker(request);
}
