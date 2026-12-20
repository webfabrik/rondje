import { createPublicClient } from "@/lib/supabase/public";
import { getSharedActivity } from "@/lib/share-api";
import { isShareToken } from "@/lib/share";
import { renderShareCard } from "@/lib/share-card";
import { cardFormat, cardTheme } from "@/lib/share-card-formats";

/** Deelkaartje als PNG: /deel/<token>/kaartje?formaat=vierkant|staand|liggend&thema=donker|licht */
export async function GET(request: Request, ctx: RouteContext<"/deel/[token]/kaartje">) {
  const { token } = await ctx.params;
  const q = new URL(request.url).searchParams;
  const f = cardFormat(q.get("formaat"));
  const s = isShareToken(token) ? await getSharedActivity(createPublicClient(), token).catch(() => null) : null;
  // Kort cachen: na intrekken of andere deelinstellingen klopt het kaartje snel weer.
  return renderShareCard(s, f, { "cache-control": "public, max-age=300, s-maxage=300" }, cardTheme(q.get("thema")));
}
