"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { LockKeyhole, ShieldCheck, TrendingUp } from "lucide-react";

const STAGES = [
  {
    id: 0,
    x: 92,
    y: 138,
    pct: "25%",
    cumulative: "25% total",
    label: "Booking",
    title: "Venue & crew locked",
    trigger: "Signed scope & approved plan",
    holds:
      "Booking deposit stays held while dates, deliverables and tax terms are confirmed.",
    signoff:
      "Host approves the plan and the review gate passes before vendor enquiries release.",
  },
  {
    id: 1,
    x: 204,
    y: 78,
    pct: "50%",
    cumulative: "75% total",
    label: "Production",
    title: "Prep & fabrication ready",
    trigger: "Vendor milestones & layout check",
    holds:
      "Production tranche unlocks only once decor, stage, AV and setup specs are confirmed.",
    signoff:
      "Coordinator verifies the technical rider, exit widths and capacity checklist.",
  },
  {
    id: 2,
    x: 316,
    y: 36,
    pct: "25%",
    cumulative: "100% total",
    label: "Event day",
    title: "Show completed & signed off",
    trigger: "Event-day delivery verification",
    holds:
      "Final balance stays held until the event concludes cleanly per the agreed scope.",
    signoff:
      "Host confirms completion in the workspace and the final payout settles.",
  },
];

export default function CompetitionEscrowDemo() {
  const [stageIndex, setStageIndex] = useState(0);
  const active = STAGES[stageIndex];

  return (
    <div className="rounded-[1.8rem] bg-ink p-6 text-white shadow-card sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-lg font-bold text-white sm:text-xl">
              Milestone Release Curve
            </h3>
            <p className="text-xs text-white/55">
              Test-mode milestone curve · 25 / 50 / 25 walkthrough
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-300/15 px-3 py-1 text-[11px] font-bold text-amber-200">
            <LockKeyhole className="h-3.5 w-3.5" />
            Test mode
          </span>
          <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
            25 / 50 / 25
          </span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <svg
              viewBox="0 0 360 190"
              className="w-full overflow-visible"
              role="img"
              aria-label="Test-mode sample milestone release curve showing 25 percent booking, 50 percent production and 25 percent event day milestones"
            >
              {[36, 78, 120, 160].map((y, idx) => (
                <g key={y}>
                  <line
                    x1="34"
                    y1={y}
                    x2="340"
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="4"
                    y={y + 4}
                    fill="rgba(255,255,255,0.4)"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {idx === 0 ? "100%" : idx === 1 ? "75%" : idx === 2 ? "50%" : "0%"}
                  </text>
                </g>
              ))}

              <motion.path
                d="M34 160 L92 160 L92 138 L204 138 L204 78 L316 78 L316 36 L340 36 L340 160 Z"
                fill="rgba(212,175,55,0.16)"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.8 }}
              />

              <motion.path
                d="M34 160 L60 64 L340 36"
                fill="none"
                stroke="rgba(148,163,184,0.65)"
                strokeWidth="2"
                strokeDasharray="5 5"
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />

              <motion.path
                d="M34 160 L92 160 L92 138 L204 138 L204 78 L316 78 L316 36 L340 36"
                fill="none"
                stroke="#D4AF37"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 1.1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              />

              {STAGES.map((node) => {
                const isActive = stageIndex === node.id;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    onClick={() => setStageIndex(node.id)}
                  >
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isActive ? 10 : 7}
                      fill={isActive ? "rgba(212,175,55,0.28)" : "rgba(255,255,255,0.08)"}
                    />
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="4.5"
                      fill={isActive ? "#D4AF37" : "#FFFFFF"}
                    />
                    <text
                      x={node.x}
                      y={180}
                      textAnchor="middle"
                      fill={isActive ? "#D4AF37" : "rgba(255,255,255,0.5)"}
                      fontSize="9"
                      fontWeight={isActive ? "700" : "500"}
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="mt-3 flex flex-wrap gap-4 border-t border-white/10 pt-3 text-[10px] text-white/60">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded bg-accent" /> Test-mode milestone sample
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0 w-4 border-t-2 border-dashed border-slate-400" /> Typical
                upfront risk
              </span>
            </div>
          </div>

          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-amber-200/90">
            <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Test mode only — no checkout, no payment capture and no real money moves in this demo.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="grid grid-cols-3 gap-2.5">
            {STAGES.map((stage, idx) => {
              const isActive = idx === stageIndex;
              return (
                <button
                  key={stage.label}
                  type="button"
                  onClick={() => setStageIndex(idx)}
                  aria-pressed={isActive}
                  className={`rounded-2xl border p-3 text-left transition ${
                    isActive
                      ? "border-accent bg-white/[0.08] shadow-sm"
                      : "border-white/10 bg-white/[0.03] hover:border-white/25"
                  }`}
                >
                  <p
                    className={`font-display text-2xl font-extrabold ${
                      isActive ? "text-accent" : "text-white"
                    }`}
                  >
                    {stage.pct}
                  </p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-white/60">
                    {stage.label}
                  </p>
                  <p className="mt-1 text-[10px] text-white/40">Test mode</p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-accent">
                Milestone 0{stageIndex + 1} · {active.pct} {active.label}
              </span>
              <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                Test mode
              </span>
            </div>
            <h4 className="mt-1 font-display text-lg font-bold text-white">{active.title}</h4>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div>
                <dt className="font-bold uppercase tracking-wide text-white/40">Milestone trigger</dt>
                <dd className="mt-0.5 font-semibold text-white/85">{active.trigger}</dd>
              </div>
              <div>
                <dt className="font-bold uppercase tracking-wide text-white/40">Who signs off</dt>
                <dd className="mt-0.5 text-white/70">{active.signoff}</dd>
              </div>
            </dl>
            <p className="mt-3 flex items-start gap-2 border-t border-white/10 pt-3 text-xs text-white/70">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              {active.holds}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-white/55">
        <span>Milestone illustration only · test mode · no real money moves. This is not a regulated escrow service.</span>
        <span className="font-semibold text-white/75">
          Production supports 4 payment models, default 30-50-20
        </span>
      </div>
    </div>
  );
}
