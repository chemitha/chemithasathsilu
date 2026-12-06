export const ENGINE_URL =
  process.env.NEXT_PUBLIC_ENGINE_URL || "https://b2b-micro-saas-engine.onrender.com";

export interface EngineLead {
  slug: string;
  group?: string | null;
  deployedUrl?: string | null;
  status?: string;
  lifecycleState?: string;
  expiresAt?: string | null;
  extendedUntil?: string | null;
  dealSigned?: boolean;
  createdAt?: string;
  companyName?: string;
}

function normalizeGroup(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeLead(raw: Record<string, unknown>): EngineLead {
  const slugVal =
    (typeof raw.slug === "string" && raw.slug) ||
    (typeof raw.uid === "string" && raw.uid) ||
    "";
  return {
    slug: slugVal.toLowerCase(),
    group: normalizeGroup(raw.group),
    deployedUrl: typeof raw.deployedUrl === "string" ? raw.deployedUrl : null,
    status: typeof raw.status === "string" ? raw.status : undefined,
    lifecycleState:
      typeof raw.lifecycleState === "string" ? raw.lifecycleState : undefined,
    expiresAt: typeof raw.expiresAt === "string" ? raw.expiresAt : null,
    extendedUntil:
      typeof raw.extendedUntil === "string" ? raw.extendedUntil : null,
    dealSigned: Boolean(raw.dealSigned),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    companyName:
      typeof raw.companyName === "string" ? raw.companyName : undefined,
  };
}

export async function fetchLeadBySlug(slug: string): Promise<EngineLead | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  try {
    const res = await fetch(`${ENGINE_URL}/api/leads/${encodeURIComponent(cleanSlug)}`, {
      headers: { "bypass-tunnel-reminder": "true" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = (data?.lead ?? data) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") return null;
    const lead = normalizeLead(raw);
    if (!lead.slug) lead.slug = cleanSlug;
    return lead;
  } catch (err) {
    console.error("[Engine] fetchLeadBySlug error:", err);
    return null;
  }
}

export function getEngineAdminHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "bypass-tunnel-reminder": "true",
  };
  if (process.env.ENGINE_ADMIN_SECRET) {
    headers["x-admin-secret"] = process.env.ENGINE_ADMIN_SECRET;
  }
  return headers;
}
