import { NextRequest, NextResponse } from "next/server";
import {
  BOARD_COOKIE_NAME,
  createBoardToken,
  isBoardAuthenticated,
  isBoardConfigured,
  verifyDashboardKey,
} from "@/lib/boardAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    configured: isBoardConfigured(),
    authenticated: await isBoardAuthenticated(),
  });
}

export async function POST(req: NextRequest) {
  if (!isBoardConfigured()) {
    return NextResponse.json(
      { error: "ADMIN_DASHBOARD_KEY is not configured on the server" },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const key = typeof body?.key === "string" ? body.key : "";

    if (!verifyDashboardKey(key)) {
      return NextResponse.json({ error: "Invalid passcode" }, { status: 401 });
    }

    const token = createBoardToken();
    if (!token) {
      return NextResponse.json(
        { error: "Failed to create session" },
        { status: 500 }
      );
    }

    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(BOARD_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(BOARD_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
