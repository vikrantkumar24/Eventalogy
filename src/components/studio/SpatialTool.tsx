"use client";

import { useEffect, useState } from "react";
import { Box, Download, Loader2, Ruler, ShieldAlert, Wind } from "lucide-react";
import {
  downloadDesignExport,
  errMessage,
  fetchSpatialEngineering,
  type SpatialEngineering,
} from "./eventToolsApi";
import {
  ET_BTN_GHOST,
  ET_BTN_PRIMARY,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtEmpty,
  EtLoading,
  EtNotice,
  ToolCard,
  humanize,
} from "./EventToolsUi";

function num(value: unknown, digits = 2): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

function windTone(status?: string): string {
  if (status === "safe" || status === "ok" || status === "open_sky") {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (status === "critical" || status === "exceeded" || status === "tight") {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (status === "requires_ballast") return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export default function SpatialTool({
  token,
  designId,
}: {
  token: string | null;
  designId: string;
}) {
  const [windSpeed, setWindSpeed] = useState("");
  const [openSky, setOpenSky] = useState<"auto" | "true" | "false">("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [result, setResult] = useState<SpatialEngineering | null>(null);

  useEffect(() => {
    setResult(null);
    setError(null);
    setActionError(null);
    setNotice(null);
  }, [designId]);

  const run = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!token || loading) return;
    if (!designId.trim()) {
      setError("Set a Design ID in the context bar above first.");
      return;
    }
    if (windSpeed.trim() !== "") {
      const n = Number(windSpeed);
      if (!Number.isFinite(n) || n < 0 || n > 250) {
        setError("Wind speed must be a number between 0 and 250 km/h.");
        return;
      }
    }
    setLoading(true);
    setError(null);
    setActionError(null);
    setNotice(null);
    try {
      const data = await fetchSpatialEngineering(token, designId.trim(), {
        windSpeedKph: windSpeed.trim() || undefined,
        openSky: openSky === "auto" ? undefined : openSky === "true",
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errMessage(err, "Could not compute spatial engineering screening."));
    } finally {
      setLoading(false);
    }
  };

  const downloadExport = async (format: "dxf" | "blender") => {
    if (!token || downloading) return;
    setDownloading(format);
    setActionError(null);
    setNotice(null);
    try {
      const filename = await downloadDesignExport(token, designId.trim(), format);
      setNotice(
        format === "dxf"
          ? `Downloaded DXF: ${filename}`
          : `Downloaded Blender script: ${filename}. Run with: blender --background --python ${filename} -- --output design.blend`
      );
    } catch (err) {
      setActionError(errMessage(err, "Could not download the design export."));
    } finally {
      setDownloading(null);
    }
  };

  const structureItems = result
    ? [
        ...(result.structures?.stage?.items || []).map((item) => ({ ...item, category: "stage" })),
        ...(result.structures?.truss?.items || []).map((item) => ({ ...item, category: "truss" })),
        ...(result.structures?.tent?.items || []).map((item) => ({ ...item, category: "tent" })),
      ]
    : [];

  return (
    <ToolCard
      icon={<Box className="h-4 w-4" />}
      title="3D Blender & spatial engineering"
      subtitle="Preliminary structure mass, wind/ballast screening (IS 875 Part 3), height clearance and engineering hold flags for a saved design. Planning aid only — a licensed structural engineer must sign off."
      right={
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void downloadExport("dxf")}
            disabled={!designId.trim() || !token || downloading !== null}
            className={ET_BTN_GHOST}
          >
            {downloading === "dxf" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            DXF
          </button>
          <button
            type="button"
            onClick={() => void downloadExport("blender")}
            disabled={!designId.trim() || !token || downloading !== null}
            className={ET_BTN_GHOST}
          >
            {downloading === "blender" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Blender
          </button>
        </div>
      }
    >
      {!designId.trim() ? (
        <EtEmpty>Set a saved Design ID in the context bar above to run spatial screening.</EtEmpty>
      ) : (
        <div className="space-y-3">
          <form onSubmit={run} className="flex flex-wrap items-end gap-2">
            <label className="block w-40">
              <span className={ET_LABEL}>Wind speed km/h</span>
              <input
                type="number"
                min={0}
                max={250}
                value={windSpeed}
                onChange={(e) => setWindSpeed(e.target.value)}
                placeholder="Default 35"
                className={ET_FIELD}
                disabled={loading}
              />
            </label>
            <label className="block w-40">
              <span className={ET_LABEL}>Exposure</span>
              <select
                value={openSky}
                onChange={(e) => setOpenSky(e.target.value as "auto" | "true" | "false")}
                className={ET_FIELD}
                disabled={loading}
              >
                <option value="auto" className="bg-[#15110d]">Use plan room</option>
                <option value="true" className="bg-[#15110d]">Open sky (outdoor)</option>
                <option value="false" className="bg-[#15110d]">Indoor</option>
              </select>
            </label>
            <button type="submit" disabled={loading || !token} className={ET_BTN_PRIMARY}>
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Ruler className="h-3.5 w-3.5" />
              )}
              Run screening
            </button>
          </form>

          {error && <EtNotice tone="error">{error}</EtNotice>}
          {actionError && <EtNotice tone="error">{actionError}</EtNotice>}
          {notice && <EtNotice tone="success">{notice}</EtNotice>}

          {loading && !result && <EtLoading label="Running spatial engineering screening…" />}

          {!result && !loading && !error && (
            <EtEmpty>
              Run screening to see structures, estimated mass, wind ballast requirements, height
              clearance, holds and export references for this saved design.
            </EtEmpty>
          )}

          {result && (
            <div className="space-y-3">
              <EtNotice tone="warning">{result.disclaimer}</EtNotice>

              <div className="flex flex-wrap items-center gap-1.5">
                <EtBadge tone={windTone(result.wind?.status)}>
                  Wind: {humanize(result.wind?.status)}
                </EtBadge>
                <EtBadge tone={windTone(result.heightClearance?.status)}>
                  Clearance: {humanize(result.heightClearance?.status)}
                </EtBadge>
                <EtBadge
                  tone={
                    result.holds?.required
                      ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
                      : "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                  }
                >
                  Holds: {result.holds?.required ? "required" : "none"}
                </EtBadge>
                {result.analysisVersion && (
                  <span className="text-[10px] text-[#8f8069]">{result.analysisVersion}</span>
                )}
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  Inputs
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-[#cdbfa9]">
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Design v{result.inputs?.designVersion} r{result.inputs?.designRevision}
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    {humanize(result.inputs?.eventType)} · {result.inputs?.guestCount} guests
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Room {num(result.inputs?.room?.widthM, 1)}m × {num(result.inputs?.room?.lengthM, 1)}m
                    {result.inputs?.room?.ceilingHeightM !== null &&
                    result.inputs?.room?.ceilingHeightM !== undefined
                      ? ` · ceiling ${num(result.inputs.room.ceilingHeightM, 1)}m`
                      : " · no ceiling height"}
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Wind {num(result.inputs?.windSpeedKph, 0)} km/h ({result.inputs?.windSpeedSource})
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    {result.inputs?.openSky ? "Open sky" : "Indoor"} ({result.inputs?.openSkySource})
                  </span>
                  {result.inputs?.venueName && (
                    <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                      Venue: {result.inputs.venueName}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  Structures &amp; preliminary mass
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(["stage", "truss", "tent"] as const).map((key) => {
                    const cat = result.structures?.[key];
                    return (
                      <div key={key} className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                        <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                          {humanize(key)}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                          {cat?.count ?? 0} items · {num(cat?.estimatedMassKg, 0)} kg
                        </p>
                        <p className="text-[10px] text-[#8f8069]">
                          Area {num(cat?.totalFootprintAreaM2, 1)} m² · Max height{" "}
                          {num(cat?.maxHeightM, 1)} m
                        </p>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-[#cdbfa9]">
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Structures: {result.structures?.totals?.structureCount ?? 0} ·{" "}
                    {num(result.structures?.totals?.totalFootprintAreaM2, 1)} m² footprint ·{" "}
                    {num(result.structures?.totals?.estimatedMassKg, 0)} kg
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Rigging payload: {num(result.massEstimate?.riggingPayloadEstimateKg, 0)} kg
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Combined mass: {num(result.massEstimate?.combinedEstimatedMassKg, 0)} kg
                  </span>
                </div>
                {structureItems.length === 0 ? (
                  <p className="mt-2 text-[10.5px] text-[#8f8069]">
                    No stage, truss or tent structures were classified in this plan.
                  </p>
                ) : (
                  <details className="mt-2 rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                    <summary className="cursor-pointer text-[11px] font-semibold text-[#c9bca2]">
                      Structure items ({structureItems.length})
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-[10.5px] text-[#cdbfa9]">
                        <thead className="text-[9px] uppercase tracking-wide text-[#8f8069]">
                          <tr>
                            <th className="py-1 pr-2">Item</th>
                            <th className="py-1 pr-2">Category</th>
                            <th className="py-1 pr-2">Size (m)</th>
                            <th className="py-1 pr-2">Height</th>
                            <th className="py-1 pr-2">Mass kg</th>
                            <th className="py-1 pr-2">Exposed m²</th>
                            <th className="py-1 pr-2">Ballast kg</th>
                            <th className="py-1">Top payload kg</th>
                          </tr>
                        </thead>
                        <tbody>
                          {structureItems.map((item, index) => (
                            <tr key={`${item.id || index}-${index}`} className="border-t border-[#241e17]">
                              <td className="py-1 pr-2 text-[#f1e4cc]">{item.label || item.id}</td>
                              <td className="py-1 pr-2">{humanize(item.category)}</td>
                              <td className="py-1 pr-2">
                                {num(item.widthM, 2)} × {num(item.depthM, 2)}
                              </td>
                              <td className="py-1 pr-2">
                                {num(item.heightM, 2)} ({humanize(item.heightSource)})
                              </td>
                              <td className="py-1 pr-2">
                                {num(item.estimatedMassKg, 0)} ({humanize(item.massSource)})
                              </td>
                              <td className="py-1 pr-2">{num(item.exposedAreaM2, 2)}</td>
                              <td className="py-1 pr-2">
                                {num(item.currentBallastKg, 0)} ({humanize(item.ballastSource)})
                              </td>
                              <td className="py-1">{num(item.appliedTopPayloadKg, 0)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  <Wind className="h-3.5 w-3.5" /> Wind &amp; ballast screening
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-[#cdbfa9]">
                  <EtBadge tone={windTone(result.wind?.status)}>
                    {humanize(result.wind?.status)}
                  </EtBadge>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Wind {num(result.wind?.windSpeedKph, 0)} km/h · design{" "}
                    {num(result.wind?.designWindSpeedMs, 2)} m/s · pressure{" "}
                    {num(result.wind?.dynamicWindPressureNPerM2, 1)} N/m²
                  </span>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Required ballast {num(result.wind?.totalRequiredBallastKg, 0)} kg · deficit{" "}
                    {num(result.wind?.totalBallastDeficitKg, 0)} kg
                  </span>
                </div>
                {result.wind?.reason && (
                  <p className="mt-2 text-[10.5px] text-[#9c8e79]">{result.wind.reason}</p>
                )}
                {(result.wind?.structures?.length || 0) > 0 && (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-[10.5px] text-[#cdbfa9]">
                      <thead className="text-[9px] uppercase tracking-wide text-[#8f8069]">
                        <tr>
                          <th className="py-1 pr-2">Structure</th>
                          <th className="py-1 pr-2">Category</th>
                          <th className="py-1 pr-2">Safety factor</th>
                          <th className="py-1 pr-2">Required ballast kg</th>
                          <th className="py-1 pr-2">Deficit kg</th>
                          <th className="py-1">Risk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.wind.structures?.map((s, index) => (
                          <tr key={`${s.structureId || index}-${index}`} className="border-t border-[#241e17]">
                            <td className="py-1 pr-2 text-[#f1e4cc]">{s.structureName || s.structureId}</td>
                            <td className="py-1 pr-2">{humanize(s.category)}</td>
                            <td className="py-1 pr-2">
                              {num(s.actualSafetyFactor, 2)} / {num(s.requiredSafetyFactor, 2)}{" "}
                              {s.isSafe ? "(safe)" : "(unsafe)"}
                            </td>
                            <td className="py-1 pr-2">{num(s.requiredBallastKg, 0)}</td>
                            <td className="py-1 pr-2">{num(s.ballastDeficitKg, 0)}</td>
                            <td className="py-1">{humanize(s.riskLevel)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {result.wind?.note && (
                  <p className="mt-2 text-[10px] leading-relaxed text-[#8f8069]">{result.wind.note}</p>
                )}
                {(result.wind?.recommendedActions?.length || 0) > 0 && (
                  <ul className="mt-2 space-y-1 text-[11px] text-[#b8aa93]">
                    {result.wind.recommendedActions?.map((line, index) => (
                      <li key={index}>• {line}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  <Ruler className="h-3.5 w-3.5" /> Height clearance
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-[#cdbfa9]">
                  <EtBadge tone={windTone(result.heightClearance?.status)}>
                    {humanize(result.heightClearance?.status)}
                  </EtBadge>
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Max object height {num(result.heightClearance?.maxObjectHeightM, 2)} m
                    {result.heightClearance?.ceilingHeightM !== null &&
                    result.heightClearance?.ceilingHeightM !== undefined
                      ? ` · ceiling ${num(result.heightClearance.ceilingHeightM, 2)} m`
                      : ""}
                  </span>
                  {result.heightClearance?.headroomM !== null &&
                    result.heightClearance?.headroomM !== undefined && (
                      <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                        Headroom {num(result.heightClearance.headroomM, 2)} m
                      </span>
                    )}
                  <span className="rounded-full border border-[#2c251c] px-2.5 py-1">
                    Tight {result.heightClearance?.tightCount ?? 0} · Exceeded{" "}
                    {result.heightClearance?.exceedCount ?? 0}
                  </span>
                </div>
                {result.heightClearance?.note && (
                  <p className="mt-2 text-[10.5px] leading-relaxed text-[#9c8e79]">
                    {result.heightClearance.note}
                  </p>
                )}
                {(result.heightClearance?.checks?.length || 0) > 0 && (
                  <div className="mt-2 space-y-1 text-[10.5px] text-[#b8aa93]">
                    {result.heightClearance.checks?.slice(0, 12).map((check, index) => (
                      <div key={`${check.objectId || index}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#241e17] bg-[#0f0c09] px-2.5 py-1.5">
                        <span className="text-[#e8dcc8]">{check.label || check.objectId}</span>
                        <span>
                          top {num(check.topM, 2)} m · margin {num(check.marginM, 2)} m ·{" "}
                          <span className={check.status === "exceeded" ? "text-[#ffb4bc]" : check.status === "tight" ? "text-[#ffd88a]" : "text-[#c9bca6]"}>
                            {humanize(check.status)}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  <ShieldAlert className="h-3.5 w-3.5" /> Engineering holds
                </p>
                {result.holds?.required ? (
                  <div className="mt-2 space-y-2">
                    {(result.holds?.flags || []).map((flag, index) => (
                      <div key={`${flag.code}-${index}`} className="rounded-xl border border-[#5a2f35] bg-[#1d1113] px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <EtBadge
                            tone={
                              flag.severity === "critical"
                                ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
                                : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                            }
                          >
                            {flag.code}
                          </EtBadge>
                          <span className="text-[10px] uppercase text-[#8f8069]">
                            {humanize(flag.severity)} · {humanize(flag.category)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#cdbfa9]">{flag.message}</p>
                      </div>
                    ))}
                    {result.holds?.categories?.length ? (
                      <p className="text-[10.5px] text-[#9c8e79]">
                        Hold categories: {result.holds.categories.join(", ")}
                      </p>
                    ) : null}
                    {typeof result.holds?.reviewPath?.note === "string" && (
                      <p className="text-[10.5px] leading-relaxed text-[#9c8e79]">
                        Review path: {result.holds.reviewPath.note}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#8f8069]">
                    No engineering hold flags were raised for this screening.
                  </p>
                )}
              </div>

              {(result.missingEngineeringData?.length || 0) > 0 && (
                <div className="rounded-2xl border border-[#5d4a27] bg-[#221a10] p-3.5 text-[11px] text-[#e6cf9c]">
                  <p className="font-semibold">Missing or assumed engineering data</p>
                  <ul className="mt-1.5 space-y-1">
                    {result.missingEngineeringData?.map((line, index) => (
                      <li key={index}>• {line}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  Exports &amp; next steps
                </p>
                <div className="mt-2 space-y-1 text-[10.5px] text-[#b8aa93]">
                  {result.exports?.dxf && (
                    <p>
                      DXF: <span className="text-[#e8dcc8]">{result.exports.dxf.filename}</span> (
                      {result.exports.dxf.endpoint})
                    </p>
                  )}
                  {result.exports?.blender && (
                    <p>
                      Blender: <span className="text-[#e8dcc8]">{result.exports.blender.filename}</span> ·{" "}
                      {result.exports.blender.runCommand}
                    </p>
                  )}
                  {result.exports?.note && <p>{result.exports.note}</p>}
                  {result.bom?.totalLines !== undefined && (
                    <p>
                      BOM lines: {result.bom.totalLines} · placed{" "}
                      {Object.entries(result.bom.placedCounts || {})
                        .map(([k, v]) => `${k} ${v}`)
                        .join(", ") || "none"}
                    </p>
                  )}
                </div>
                {(result.nextSteps?.length || 0) > 0 && (
                  <ul className="mt-2 space-y-1 text-[11px] text-[#cdbfa9]">
                    {result.nextSteps?.map((step, index) => (
                      <li key={index}>• {step}</li>
                    ))}
                  </ul>
                )}
                {(result.assumptions?.length || 0) > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[10.5px] text-[#9c8e79]">
                      Assumptions ({result.assumptions?.length})
                    </summary>
                    <ul className="mt-1 space-y-1 text-[10.5px] text-[#8f8069]">
                      {result.assumptions?.map((line, index) => (
                        <li key={index}>• {line}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ToolCard>
  );
}
