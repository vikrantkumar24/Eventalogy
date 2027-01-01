import { Suspense } from "react";
import EventTools from "@/components/studio/EventTools";

export default function StudioEventToolsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] text-sm text-[#d6c7ad]">
          Loading event tools…
        </div>
      }
    >
      <EventTools />
    </Suspense>
  );
}
