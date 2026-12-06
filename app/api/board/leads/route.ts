import { NextResponse } from "next/server";
import { isBoardAuthenticated } from "@/lib/boardAuth";
import { ENGINE_URL, getEngineAdminHeaders, normalizeLead } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isBoardAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await fetch(`${ENGINE_URL}/api/leads`, {
      headers: getEngineAdminHeaders(),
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
              ? `Engine rejected request (${res.status}). Check ENGINE_ADMIN_SECRET or engine /api/leads auth.`
              : `Engine returned ${res.status}`,
          details: text || res.statusText,
        },
        { status: mappedStatus }
      );
    }

    const data = await res.json();
    const rawList: unknown[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.leads)
      ? data.leads
      : Array.isArray(data?.data)
      ? data.data
      : [];

    const leads = rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map(normalizeLead)
      .filter((lead) => Boolean(lead.slug));

    const rawGroups: unknown[] = Array.isArray(data?.groups) ? data.groups : [];
    const groups = Array.from(
      new Set(
        rawGroups
          .map((g) => {
            if (typeof g === "string") return g.trim().toLowerCase();
            if (g && typeof g === "object" && "name" in g && typeof (g as { name: unknown }).name === "string") {
              return (g as { name: string }).name.trim().toLowerCase();
            }
            return "";
          })
          .filter((g) => Boolean(g) && g !== "board")
      )
    );

    return NextResponse.json(
      { leads, groups },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Board API] Failed to fetch leads:", err);
    return NextResponse.json(
      { error: "Failed to reach engine backend" },
      { status: 502 }
    );
  }
}
