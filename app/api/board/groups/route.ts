import { NextRequest, NextResponse } from "next/server";
import { isBoardAuthenticated } from "@/lib/boardAuth";
import { ENGINE_URL, getEngineAdminHeaders } from "@/lib/engine";

export const dynamic = "force-dynamic";

function sanitizeGroupName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const slugified = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slugified.length > 0 ? slugified : null;
}

export async function POST(req: NextRequest) {
  if (!(await isBoardAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = sanitizeGroupName(body?.name);

    if (!name) {
      return NextResponse.json(
        { error: "Valid group name is required" },
        { status: 400 }
      );
    }

    if (name === "board") {
      return NextResponse.json(
        { error: "Group name 'board' is reserved" },
        { status: 400 }
      );
    }

    const res = await fetch(`${ENGINE_URL}/api/groups`, {
      method: "POST",
      headers: getEngineAdminHeaders(),
      body: JSON.stringify({ name }),
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      const mappedStatus =
        res.status === 401 || res.status === 403 ? 502 : res.status;
      return NextResponse.json(
        {
          error:
            res.status === 401 || res.status === 403
              ? `Engine rejected group creation (${res.status}). Check ENGINE_ADMIN_SECRET.`
              : `Engine returned ${res.status}`,
          details: text || res.statusText,
        },
        { status: mappedStatus }
      );
    }

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(
      { success: true, name, group: data?.group ?? data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Board API] Failed to create group:", err);
    return NextResponse.json(
      { error: "Failed to create group on engine backend" },
      { status: 502 }
    );
  }
}
