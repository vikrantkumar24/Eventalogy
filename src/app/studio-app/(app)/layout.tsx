"use client";

import StudioAuthGate from "@/components/studio/StudioAuthGate";
import { StudioSessionProvider } from "@/components/studio/StudioSession";

export default function StudioAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudioSessionProvider>
      <StudioAuthGate>{children}</StudioAuthGate>
    </StudioSessionProvider>
  );
}
