import { redirect } from "next/navigation";
import { fetchLeadBySlug } from "@/lib/engine";
import { ShowcaseClient } from "@/components/v1/ShowcaseClient";

export const dynamic = "force-dynamic";

export default async function ShowcaseByUidPage({
  params,
}: {
  params: Promise<{ uid: string }>;
}) {
  const { uid } = await params;
  const cleanUid = uid?.trim() || "";

  if (cleanUid) {
    const lead = await fetchLeadBySlug(cleanUid);
    if (lead?.group) {
      redirect(`/app/${encodeURIComponent(lead.group)}/${encodeURIComponent(cleanUid)}`);
    }
  }

  return <ShowcaseClient uid={cleanUid} />;
}
