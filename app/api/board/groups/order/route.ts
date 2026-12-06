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
  return slugified.length > 0 && slugified !== "board" ? slugified : null;
}

export async function PUT(req: NextRequest) {
  if (!(await isBoardAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (!Array.isArray(body?.groups)) {
      return NextResponse.json(
        { error: "groups array is required" },
        { status: 400 }
      );
    }

    const groups = Array.from(
      new Set(
        body.groups
          .map(sanitizeGroupName)
          .filter((g: string | null): g is string => Boolean(g))
      )
    );

    const res = await fetch(`${ENGINE_URL}/api/groups/order`, {
      method: "PUT",
      headers: getEngineAdminHeaders(),
      body: JSON.stringify({ groups }),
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
              ? `Engine rejected group reorder (${res.status}). Check ENGINE_ADMIN_SECRET.`
              : `Engine returned ${res.status}`,
          details: text || res.statusText,
        },
        { status: mappedStatus }
      );
    }

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(
      { success: true, groups, ...data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Board API] Failed to reorder groups:", err);
    return NextResponse.json(
      { error: "Failed to reorder groups on engine backend" },
      { status: 502 }
    );
  }
}
