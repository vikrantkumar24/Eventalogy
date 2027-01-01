"use client";

import { useEffect, useState } from "react";
import { Layers, Loader2 } from "lucide-react";
import { errMessage, fetchTierCapabilities, type TierCapabilities } from "./eventToolsApi";
import {
  ET_BTN_PRIMARY,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtNotice,
  ToolCard,
  humanize,
  inr,
} from "./EventToolsUi";

function capabilityLabel(cap: TierCapabilities): string {
  if (cap.canUse3D === true) return "3D included";
  if (cap.canUse3D === "optional") return "3D optional add-on";
  return "2D only (3D blocked)";
}

export default function TierGatingTool({
  initialEventValue,
}: {
  initialEventValue?: string;
}) {
  const [eventValue, setEventValue] = useState(initialEventValue || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cap, setCap] = useState<TierCapabilities | null>(null);

  const check = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError("Enter an event value in rupees (for example 250000 or 3,50,000).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchTierCapabilities(trimmed);
      setCap(result);
    } catch (err) {
      setCap(null);
      setError(errMessage(err, "Could not resolve tier capabilities."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialEventValue && initialEventValue.trim()) {
      void check(initialEventValue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void check(eventValue);
  };

  return (
    <ToolCard
      icon={<Layers className="h-4 w-4" />}
      title="Tier & 3D gating"
      subtitle="Check the planning tier, separate planning fee and whether 2D/3D planning and exports are available for an event value."
    >
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
        <label className="block min-w-[220px] flex-1 sm:max-w-xs">
          <span className={ET_LABEL}>Event value (INR)</span>
          <input
            value={eventValue}
            onChange={(event) => setEventValue(event.target.value)}
            placeholder="e.g. 250000 or 3,50,000"
            className={ET_FIELD}
            disabled={loading}
            inputMode="numeric"
          />
        </label>
        <button type="submit" disabled={loading} className={ET_BTN_PRIMARY}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
          Check tier
        </button>
      </form>

      {error && (
        <div className="mt-3">
          <EtNotice tone="error">{error}</EtNotice>
        </div>
      )}

      {cap && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <EtBadge tone="border-[#5d4a27] bg-[#221a10] text-[#e6c27a]">
              {cap.tierLabel} · {cap.tierName}
            </EtBadge>
            <EtBadge
              tone={
                cap.canUse3D === true
                  ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                  : cap.canUse3D === "optional"
                    ? "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                    : "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
              }
            >
              {capabilityLabel(cap)}
            </EtBadge>
            <span className="text-[10.5px] text-[#8f8069]">
              Config source: {cap.source}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                Planning fee
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#f2d593]">
                {inr(cap.planningFee)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#8f8069]">
                {cap.planningFeeBilledSeparately
                  ? "Billed separately to client"
                  : "See notes"}
              </p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                3D mode
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#f2d593]">
                {humanize(cap.threeDMode)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#8f8069]">canUse3D: {String(cap.canUse3D)}</p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                2D planning
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#8fe3b3]">
                {cap.canUse2D ? "Included" : "Unavailable"}
              </p>
              <p className="mt-0.5 text-[10px] text-[#8f8069]">
                Layout, DXF, SVG, PDF, PNG exports
              </p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                Tier thresholds
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#f1e4cc]">
                Tier 2 ≥ {inr(cap.thresholds.tier2MinInr)}
              </p>
              <p className="text-[11px] font-bold text-[#f1e4cc]">
                Tier 3 ≥ {inr(cap.thresholds.tier3MinInr)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              What this means
            </p>
            <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-[#cdbfa9]">
              {cap.notes.map((note, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                  <span>{note}</span>
                </li>
              ))}
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                <span>
                  3D formats (GLB, Blender, 3D scene) return 403 TIER_3D_NOT_AVAILABLE on Tier 1;
                  Tier 2 shows them as an optional add-on. DXF (CAD), SVG, PDF and PNG are always 2D.
                </span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </ToolCard>
  );
}
