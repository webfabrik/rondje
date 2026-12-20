import { connection } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
import { getSharedActivity } from "@/lib/share-api";
import { isShareToken } from "@/lib/share";
import { renderShareCard } from "@/lib/share-card";
import { cardFormat } from "@/lib/share-card-formats";

// Linkpreview (WhatsApp, Signal, Slack, …): het liggende deelkaartje.
export const alt = "Deelkaartje van een activiteit op Rondje";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const s = isShareToken(token) ? await getSharedActivity(createPublicClient(), token).catch(() => null) : null;
  return renderShareCard(s, cardFormat("liggend"), { "cache-control": "public, max-age=300, s-maxage=300" });
}
