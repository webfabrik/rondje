import type { Metadata } from "next";
import { RoutePlanner } from "@/components/RoutePlanner";

export const metadata: Metadata = { title: "Route plannen" };

export default function PlanRoutePage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Route plannen</h1>
        <p className="text-sm text-zinc-500">
          Routes over fiets- en looppaden van OpenStreetMap, berekend met BRouter.
        </p>
      </div>
      <RoutePlanner />
    </div>
  );
}
