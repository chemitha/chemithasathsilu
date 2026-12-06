import { NextRequest, NextResponse } from "next/server";
import { isBoardAuthenticated } from "@/lib/boardAuth";
import { ENGINE_URL, getEngineAdminHeaders } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  if (!(await isBoardAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { name } = await params;
  const cleanName = name?.trim().toLowerCase();
  if (!cleanName || cleanName === "board") {
    return NextResponse.json(
      { error: "Valid group name is required" },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(
      `${ENGINE_URL}/api/groups/${encodeURIComponent(cleanName)}`,
      {
        method: "DELETE",
        headers: getEngineAdminHeaders(),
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
              ? `Engine rejected group deletion (${res.status}). Check ENGINE_ADMIN_SECRET.`
              : `Engine returned ${res.status}`,
          details: text || res.statusText,
        },
        { status: mappedStatus }
      );
    }

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(
      { success: true, name: cleanName, ...data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Board API] Failed to delete group:", err);
    return NextResponse.json(
      { error: "Failed to delete group on engine backend" },
      { status: 502 }
    );
  }
}
