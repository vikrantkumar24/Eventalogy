import { Suspense } from "react";
import Workspace from "@/components/studio/Workspace";

export default function StudioWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] text-sm text-[#d6c7ad]">
          Loading 2D planner…
        </div>
      }
    >
      <Workspace />
    </Suspense>
  );
}
