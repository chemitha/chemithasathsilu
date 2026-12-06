import { NextRequest, NextResponse } from "next/server";
import { isBoardAuthenticated } from "@/lib/boardAuth";
import { ENGINE_URL, getEngineAdminHeaders } from "@/lib/engine";

export const dynamic = "force-dynamic";

function sanitizeGroup(group: unknown): string | null {
  if (group === null || group === undefined || group === "") return null;
  if (typeof group !== "string") return null;
  const slugified = group
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slugified.length > 0 ? slugified : null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  if (!(await isBoardAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const cleanSlug = slug?.trim().toLowerCase();
  if (!cleanSlug) {
    return NextResponse.json({ error: "Slug is required" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const group = sanitizeGroup(body?.group);

    if (group === "board") {
      return NextResponse.json(
        { error: "Group name 'board' is reserved" },
        { status: 400 }
      );
    }

    const res = await fetch(
      `${ENGINE_URL}/api/leads/${encodeURIComponent(cleanSlug)}/group`,
      {
        method: "PATCH",
        headers: getEngineAdminHeaders(),
        body: JSON.stringify({ group }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      const mappedStatus =
        res.status === 401 || res.status === 403 ? 502 : res.status;
      return NextResponse.json(
        {
          error:
            res.status === 401 || res.status === 403
              ? `Engine rejected group update (${res.status}). Check ENGINE_ADMIN_SECRET.`
              : `Engine returned ${res.status}`,
          details: text || res.statusText,
        },
        { status: mappedStatus }
      );
    }

    const data = await res.json().catch(() => ({}));
    return NextResponse.json({
      success: true,
      slug: cleanSlug,
      group,
      lead: data?.lead ?? data,
    });
  } catch (err) {
    console.error("[Board API] Failed to update lead group:", err);
    return NextResponse.json(
      { error: "Failed to update group on engine backend" },
      { status: 502 }
    );
  }
}
