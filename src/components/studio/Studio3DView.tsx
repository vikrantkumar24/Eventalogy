"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Box, Gem, Loader2, Lock } from "lucide-react";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import Wedding3DStudio from "@/components/wedding3d/Wedding3DStudio";
import { useStudioSession } from "./StudioSession";
import {
  fetchPlanningFee,
  formatInr,
  getRememberedEventValue,
  type PlanningFeeInfo,
} from "./studioApi";
import { joinStudioPath, useStudioBase } from "./studioPaths";

/**
 * Tier gate for the view-only 3D Studio:
 * - event value under ₹2L -> 2D only (3D blocked)
 * - ₹2L to ₹5L -> optional 3D (allowed once opened)
 * - above ₹5L -> 3D included
 * If no event value is known (older saved plans), the 3D studio opens normally.
 */
export default function Studio3DView() {
  const { user } = useStudioSession();
  const base = useStudioBase();
  const params = useSearchParams();
  const designId = params.get("designId") || "";
  const eventValueParam = Number(params.get("eventValue"));

  const [fee, setFee] = useState<PlanningFeeInfo | null>(null);
  const [eventValue, setEventValue] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const remembered = designId ? getRememberedEventValue(designId) : null;
    const resolved =
      Number.isFinite(eventValueParam) && eventValueParam > 0 ? eventValueParam : remembered;
    setEventValue(resolved);
    if (!resolved) {
      setFee(null);
      setChecked(true);
      return;
    }
    if (!user) {
      setChecked(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await getIdTokenSafe(user);
        const info = await fetchPlanningFee(token, resolved);
        if (!cancelled) setFee(info);
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [designId, eventValueParam, user]);

  if (!checked && eventValue) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0c0a08] text-[#e9dcc4]">
        <Loader2 className="h-5 w-5 animate-spin text-[#d6b25e]" />
        <p className="text-sm font-semibold text-[#d6c7ad]">Checking your 3D access…</p>
      </div>
    );
  }

  if (eventValue && fee && fee.threeDMode === "none") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#14100c] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#493c28] bg-[#1f1912] text-[#d6b25e]">
            <Lock className="h-6 w-6" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">3D Studio</p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#fbf5e8]">
            3D is not included on this tier
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#a99c88]">
            Plans with an event value under ₹2L include the 2D planner and 2D exports. 3D view is
            optional from ₹2L to ₹5L ({formatInr(9999)} planning fee) and included above ₹5L.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <a
              href={joinStudioPath(
                `/workspace?designId=${encodeURIComponent(designId)}&eventValue=${Math.round(eventValue)}`,
                base
              )}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
            >
              <Box className="h-4 w-4" /> Back to 2D workspace
            </a>
            <a
              href={joinStudioPath("/", base)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#3d3325] px-4 py-2.5 text-sm font-semibold text-[#d6c9b4]"
            >
              <Gem className="h-4 w-4" /> Studio home
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <Wedding3DStudio viewOnly />;
}
