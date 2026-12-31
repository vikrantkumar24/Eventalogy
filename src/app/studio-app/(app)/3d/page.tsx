import { Suspense } from "react";
import Wedding3DStudio from "@/components/wedding3d/Wedding3DStudio";

export default function Studio3DPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] text-sm text-[#d6c7ad]">
          Opening Eventalogy 3D Studio…
        </div>
      }
    >
      <Wedding3DStudio viewOnly />
    </Suspense>
  );
}
