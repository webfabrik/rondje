import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getConnections } from "@/lib/api";
import { canSyncNow } from "@/lib/sync-sources";
import { SyncButton } from "@/components/SyncButton";

/** Sync-icoon in de kopbalk (mobiel) en zijbalk (desktop); alleen als er een bron is die je nu kunt ophalen. */
export function SyncAction() {
  return (
    <Suspense fallback={null}>
      <Sync />
    </Suspense>
  );
}

async function Sync() {
  const connections = await getConnections(await createClient()).catch(() => []);
  if (!connections.some((c) => canSyncNow(c.provider_id))) return null;
  return <SyncButton variant="icon" />;
}
