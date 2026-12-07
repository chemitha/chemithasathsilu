import { redirect } from "next/navigation";
import { fetchLeadBySlug } from "@/lib/engine";
import { isBoardAuthenticated } from "@/lib/boardAuth";
import { ShowcaseClient } from "@/components/v1/ShowcaseClient";

export const dynamic = "force-dynamic";

export default async function ShowcaseByGroupPage({
  params,
}: {
  params: Promise<{ group: string; uid: string }>;
}) {
  const { group, uid } = await params;
  const cleanGroup = group?.trim().toLowerCase() || "";
  const cleanUid = uid?.trim() || "";

  if (cleanUid) {
    const lead = await fetchLeadBySlug(cleanUid);
    if (lead) {
      if (lead.group && lead.group !== cleanGroup) {
        redirect(`/app/${encodeURIComponent(lead.group)}/${encodeURIComponent(cleanUid)}`);
      }
      if (!lead.group) {
        redirect(`/app/${encodeURIComponent(cleanUid)}`);
      }
    }
  }

  const isAdmin = await isBoardAuthenticated();
  return <ShowcaseClient uid={cleanUid} isAdminPreview={isAdmin} />;
}
