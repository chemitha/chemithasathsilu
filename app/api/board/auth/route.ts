import { NextRequest, NextResponse } from "next/server";
import {
  BOARD_COOKIE_NAME,
  checkRateLimit,
  clearFailedAttempts,
  createBoardToken,
  isBoardAuthenticated,
  isBoardConfigured,
  recordFailedAttempt,
  verifyDashboardKey,
} from "@/lib/boardAuth";

export const dynamic = "force-dynamic";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function GET() {
  return NextResponse.json(
    {
      configured: isBoardConfigured(),
      authenticated: await isBoardAuthenticated(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  if (!isBoardConfigured()) {
    return NextResponse.json(
      { error: "ADMIN_DASHBOARD_KEY is not configured on the server" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${Math.ceil(
          (limit.retryAfterSec || 60) / 60
        )} min.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSec || 900),
        },
      }
    );
  }

  try {
    const body = await req.json();
    const key = typeof body?.key === "string" ? body.key : "";

    if (!verifyDashboardKey(key)) {
      recordFailedAttempt(ip);
      await new Promise((r) => setTimeout(r, 350));
      return NextResponse.json(
        { error: "Invalid passcode" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    clearFailedAttempts(ip);
    const token = createBoardToken();
    if (!token) {
      return NextResponse.json(
        { error: "Failed to create session" },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = NextResponse.json(
      { authenticated: true },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(BOARD_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(BOARD_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
