import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env/server";
import { deliverPendingAlertEmails, evaluateEnabledAlerts } from "@/lib/alerts/processor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = serverEnv.alertsCronSecret;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || supplied.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(secret));
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, {
      status: 401, headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const evaluation = await evaluateEnabledAlerts();
    const delivery = await deliverPendingAlertEmails();
    return NextResponse.json({ success: true, evaluation, delivery }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[cron/alerts] processing failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json({ error: "Alert processing failed" }, {
      status: 500, headers: { "Cache-Control": "no-store" },
    });
  }
}
