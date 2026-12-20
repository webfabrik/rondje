import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile-api";
import { Loading, PageHeader } from "@/components/ui/PageHeader";
import { InsightsTabs, TAB_SUBTITLE } from "@/components/insights/InsightsTabs";
import { PlacesView } from "@/components/insights/PlacesView";

export default function PlacesPage() {
  return (
    <>
      <PageHeader title="Inzichten" subtitle={TAB_SUBTITLE.plekken} />
      <InsightsTabs active="plekken" />
      <Suspense fallback={<Loading />}>
        <Places />
      </Suspense>
    </>
  );
}

async function Places() {
  const db = await createClient();
  const profile = await getMyProfile(db);
  return <PlacesView units={profile?.units ?? "metric"} />;
}
