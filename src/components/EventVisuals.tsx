"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, TrendingUp } from "lucide-react";

interface BudgetProfile {
  id: string;
  label: string;
  defaultBudget: number;
  note: string;
  checklistLabel: string;
  checklistItems: string[];
  slices: Array<{
    key: string;
    label: string;
    pct: number;
    color: string;
    detail: string;
  }>;
}

const BUDGET_PROFILES: BudgetProfile[] = [
  {
    id: "wedding",
    label: "Wedding",
    defaultBudget: 2500000,
    note: "Full wedding split — beyond just stage & venue",
    checklistLabel: "Beyond event setup, also track",
    checklistItems: ["Jewellery & gold", "Gifting & trousseau", "Bridal/groom outfits", "Catering tastings", "Guest stay & travel"],
    slices: [
      { key: "venue", label: "Venue & hospitality", pct: 26, color: "#996515", detail: "Hall, lawn, guest rooms & parking" },
      { key: "cater", label: "Catering & F&B", pct: 22, color: "#D4AF37", detail: "Menus, live counters & service crew" },
      { key: "prod", label: "Decor, stage & lights", pct: 16, color: "#18181B", detail: "Mandap rig, florals, audio & DJ" },
      { key: "jewel", label: "Jewellery & outfits", pct: 18, color: "#B45309", detail: "Jewellery, bridal/groom attire & styling" },
      { key: "gift", label: "Gifting & favours", pct: 10, color: "#7C3AED", detail: "Return gifts, mithai & trousseau packing" },
      { key: "buf", label: "Buffer & contingency", pct: 8, color: "#059669", detail: "On-day extras, photo & backup" },
    ],
  },
  {
    id: "corporate",
    label: "Corporate",
    defaultBudget: 1200000,
    note: "Typical 250–350 delegate summit split",
    checklistLabel: "Vendor & ops details to confirm",
    checklistItems: ["GST invoices & SLA", "AV & LED crew roster", "Power load & rigging", "Speaker/stage schedule", "Payment milestones"],
    slices: [
      { key: "venue", label: "Convention hall & stay", pct: 30, color: "#996515", detail: "Main hall, breakout rooms & parking" },
      { key: "prod", label: "AV, LED & stage", pct: 26, color: "#D4AF37", detail: "Screens, mics, livestream & crew" },
      { key: "cater", label: "Delegate F&B & kits", pct: 18, color: "#18181B", detail: "Lunches, coffee breaks & swag bags" },
      { key: "vendor", label: "Vendor & ops info", pct: 16, color: "#7C3AED", detail: "Verified crew, GST, SLA & power setup" },
      { key: "buf", label: "Buffer & contingency", pct: 10, color: "#059669", detail: "Last-minute speaker/tech needs" },
    ],
  },
  {
    id: "concert",
    label: "Concert / Show",
    defaultBudget: 2500000,
    note: "Typical live-music / festival production split",
    checklistLabel: "Vendor & compliance details to confirm",
    checklistItems: ["Sound & police NOC", "Security & bouncer crew", "DG power backup", "Artist tech rider", "Emergency & medical desk"],
    slices: [
      { key: "prod", label: "Sound, truss & lighting", pct: 36, color: "#D4AF37", detail: "Line arrays, rigging & main stage" },
      { key: "venue", label: "Ground & permissions", pct: 24, color: "#996515", detail: "Arena rental, barricades & NOC permits" },
      { key: "ops", label: "Artist, gating & ops", pct: 18, color: "#18181B", detail: "Backstage, entry & crowd control" },
      { key: "vendor", label: "Vendor & safety crew", pct: 12, color: "#7C3AED", detail: "Security, DG backup, medical & contacts" },
      { key: "buf", label: "Buffer & contingency", pct: 10, color: "#059669", detail: "Weather & power backup" },
    ],
  },
  {
    id: "campus",
    label: "Campus / Govt",
    defaultBudget: 800000,
    note: "Typical summit, fest or institutional split",
    checklistLabel: "Institutional & vendor info to confirm",
    checklistItems: ["Institute approvals", "GST / vendor bills", "Security roster", "Power & audio check", "Run-of-show sheet"],
    slices: [
      { key: "prod", label: "Stage, audio & LED", pct: 30, color: "#D4AF37", detail: "Main stage & tech support" },
      { key: "venue", label: "Auditorium & logistics", pct: 26, color: "#996515", detail: "Venue setup, seating & tents" },
      { key: "cater", label: "Registration & F&B", pct: 22, color: "#18181B", detail: "Delegate kits & refreshments" },
      { key: "vendor", label: "Vendor & compliance", pct: 12, color: "#7C3AED", detail: "Verified quotes, bills & security" },
      { key: "buf", label: "Buffer & contingency", pct: 10, color: "#059669", detail: "Backup crew & extras" },
    ],
  },
];

interface PaymentPlanNode {
  id: number;
  x: number;
  y: number;
  cumPct: number;
  step: string;
  phase: string;
  detail: string;
}

interface PaymentPlanConfig {
  id: string;
  label: string;
  short: string;
  path: string;
  area: string;
  nodes: PaymentPlanNode[];
}

const PAYMENT_PLANS: PaymentPlanConfig[] = [
  {
    id: "30-50-20",
    label: "30-50-20",
    short: "30 / 50 / 20",
    path: "M34 160 L92 160 L92 123 L204 123 L204 61 L316 61 L316 36 L340 36",
    area: "M34 160 L92 160 L92 123 L204 123 L204 61 L316 61 L316 36 L340 36 L340 160 Z",
    nodes: [
      { id: 0, x: 92, y: 123, cumPct: 30, step: "30%", phase: "Booking (30%)", detail: "Deposit locks venue dates, scope & vendor slot." },
      { id: 1, x: 204, y: 61, cumPct: 80, step: "80% total", phase: "Production (50%)", detail: "Released once stage, AV & layout checks pass." },
      { id: 2, x: 316, y: 36, cumPct: 100, step: "100%", phase: "Completion (20%)", detail: "Final payout settles after host completion sign-off." },
    ],
  },
  {
    id: "80-20",
    label: "80-20",
    short: "80 / 20",
    path: "M34 160 L92 160 L92 61 L316 61 L316 36 L340 36",
    area: "M34 160 L92 160 L92 61 L316 61 L316 36 L340 36 L340 160 Z",
    nodes: [
      { id: 0, x: 92, y: 61, cumPct: 80, step: "80%", phase: "Booking (80%)", detail: "Secures high-demand venue & full inventory immediately." },
      { id: 1, x: 316, y: 36, cumPct: 100, step: "100%", phase: "Completion (20%)", detail: "Remaining 20% settles after event-day sign-off." },
    ],
  },
  {
    id: "50-50",
    label: "50-50",
    short: "50 / 50",
    path: "M34 160 L92 160 L92 98 L316 98 L316 36 L340 36",
    area: "M34 160 L92 160 L92 98 L316 98 L316 36 L340 36 L340 160 Z",
    nodes: [
      { id: 0, x: 92, y: 98, cumPct: 50, step: "50%", phase: "Booking (50%)", detail: "Half paid at booking to lock scope & schedule." },
      { id: 1, x: 316, y: 36, cumPct: 100, step: "100%", phase: "Completion (50%)", detail: "Second half settles once delivery is verified." },
    ],
  },
  {
    id: "100",
    label: "100% at once",
    short: "100%",
    path: "M34 160 L92 160 L92 36 L340 36",
    area: "M34 160 L92 160 L92 36 L340 36 L340 160 Z",
    nodes: [
      { id: 0, x: 92, y: 36, cumPct: 100, step: "100%", phase: "Single Payment (100%)", detail: "Full agreed booking cleared once via Razorpay checkout." },
    ],
  },
];

function formatShortInr(val: number): string {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)} Cr`;
  const lakhs = val / 100000;
  return `₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
}

export default function EventVisuals() {
  const [profileId, setProfileId] = useState("wedding");
  const [totalBudget, setTotalBudget] = useState(2500000);
  const [hoverSlice, setHoverSlice] = useState<string | null>(null);
  const [selectedSlice, setSelectedSlice] = useState<string | null>(null);
  const [planId, setPlanId] = useState("30-50-20");
  const [escrowFocus, setEscrowFocus] = useState(0);

  const profile = BUDGET_PROFILES.find((p) => p.id === profileId) || BUDGET_PROFILES[0];
  const activeKey = hoverSlice ?? selectedSlice;
  const activeSlice = profile.slices.find((s) => s.key === activeKey) || null;
  const activePlan = PAYMENT_PLANS.find((p) => p.id === planId) || PAYMENT_PLANS[0];
  const focusedNode = activePlan.nodes[Math.min(escrowFocus, activePlan.nodes.length - 1)];

  return (
    <section className="border-b border-ink/10 bg-surface py-11 sm:py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
            Visual planning clarity
          </p>
          <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
            See where every rupee goes – and how milestones are tracked
          </h2>
          <p className="text-sm leading-relaxed text-textSecondary sm:text-base">
            Switch event types, adjust the budget slider, or click any step to inspect how budget splits and milestone payments work. Eventalogy records milestones on a platform ledger; it is not a regulated escrow service.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 items-start gap-7 sm:mt-10 sm:gap-10 lg:grid-cols-12 lg:gap-16">
          {/* ─── LEFT: NOWADAYS-STYLE OPEN-CANVAS BUDGET ALLOCATION BAR ─── */}
          <div className="space-y-6 lg:col-span-7">
            {/* Header + Giant Hero Readout */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
                  Sample budget split
                </p>
                <h3 className="mt-1 font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
                  {activeSlice ? activeSlice.label : profile.label} estimate
                </h3>
                <p className="mt-0.5 text-xs text-textMuted">
                  {activeSlice ? `${activeSlice.detail} · ${activeSlice.pct}% of total` : profile.note}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
                  {activeSlice ? `${activeSlice.pct}% allocation` : "Total sample budget"}
                </span>
                <span className="font-display text-4xl font-extrabold tracking-[-0.04em] text-textPrimary tabular-nums sm:text-5xl">
                  {activeSlice
                    ? formatShortInr(Math.round((totalBudget * activeSlice.pct) / 100))
                    : formatShortInr(totalBudget)}
                </span>
              </div>
            </div>

            {/* Event Type Switcher */}
            <div className="flex flex-wrap gap-2">
              {BUDGET_PROFILES.map((p) => {
                const active = p.id === profileId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProfileId(p.id);
                      setTotalBudget(p.defaultBudget);
                      setHoverSlice(null);
                      setSelectedSlice(null);
                    }}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-ink text-white shadow-sm"
                        : "border border-ink/12 bg-background text-textSecondary hover:border-ink/30 hover:text-textPrimary"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Single Bold Segmented Horizontal Bar (nowadays.ai style) */}
            <div className="space-y-2">
              <div
                className="flex h-14 w-full gap-1.5 rounded-2xl py-1 sm:h-16"
                role="img"
                aria-label={`${profile.label} sample budget split bar`}
              >
                {profile.slices.map((s) => {
                  const isActive = activeKey === s.key;
                  const dimmed = activeKey !== null && !isActive;
                  return (
                    <motion.button
                      key={`${profile.id}-${s.key}-seg`}
                      type="button"
                      layout
                      initial={{ width: "0%" }}
                      animate={{
                        width: `${s.pct}%`,
                        opacity: dimmed ? 0.32 : 1,
                      }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      onMouseEnter={() => setHoverSlice(s.key)}
                      onMouseLeave={() => setHoverSlice(null)}
                      onClick={() => setSelectedSlice((prev) => (prev === s.key ? null : s.key))}
                      aria-label={`${s.label}: ${s.pct}%`}
                      className={`relative flex h-full min-w-[38px] cursor-pointer items-center justify-center rounded-xl text-xs font-extrabold tabular-nums transition-transform sm:text-sm ${
                        s.color === "#D4AF37" ? "text-ink" : "text-white"
                      } ${isActive ? "ring-2 ring-ink/35 ring-offset-2 ring-offset-surface" : ""}`}
                      style={{ backgroundColor: s.color }}
                    >
                      {s.pct}%
                    </motion.button>
                  );
                })}
              </div>
              <p className="text-[11px] text-textMuted">
                Tap or hover any bar segment to inspect its rupee share.
              </p>
            </div>

            {/* Open Hairline Breakdown Rows (zero boxes) */}
            <div className="divide-y divide-ink/10 border-y border-ink/10">
              {profile.slices.map((s) => {
                const amount = Math.round((totalBudget * s.pct) / 100);
                const isActive = activeKey === s.key;
                const dimmed = activeKey !== null && !isActive;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onMouseEnter={() => setHoverSlice(s.key)}
                    onMouseLeave={() => setHoverSlice(null)}
                    onClick={() => setSelectedSlice((prev) => (prev === s.key ? null : s.key))}
                    className={`flex w-full items-center justify-between gap-4 rounded-xl px-2.5 py-3.5 text-left transition ${
                      dimmed ? "opacity-45" : "opacity-100"
                    } ${isActive ? "bg-background ring-1 ring-ink/10" : "hover:bg-background/60"}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-md"
                        style={{ backgroundColor: s.color }}
                      />
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-textPrimary sm:text-[15px]">
                          {s.label}
                        </p>
                        <p className="truncate text-xs text-textMuted">{s.detail}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2.5">
                      <span className="font-mono text-sm font-extrabold text-textPrimary tabular-nums sm:text-base">
                        ₹{amount.toLocaleString("en-IN")}
                      </span>
                      <span className="w-9 text-right font-mono text-xs font-bold text-textMuted tabular-nums">
                        {s.pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Category-Specific Checklist / Vendor Info Strip */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ink/10 bg-background/70 px-3.5 py-2.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                {profile.checklistLabel}:
              </span>
              {profile.checklistItems.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-borderLight bg-white px-2.5 py-0.5 text-[11px] font-semibold text-textSecondary"
                >
                  {item}
                </span>
              ))}
            </div>

            {/* Minimalist Budget Slider + Quick Presets */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-textSecondary">Adjust sample budget</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "₹5L", value: 500000 },
                    { label: "₹12L", value: 1200000 },
                    { label: "₹18L", value: 1800000 },
                    { label: "₹35L", value: 3500000 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setTotalBudget(preset.value)}
                      className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                        totalBudget === preset.value
                          ? "bg-brand-goldLight text-accent-dark"
                          : "border border-ink/10 bg-background text-textMuted hover:border-ink/25 hover:text-textPrimary"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={300000}
                max={5000000}
                step={100000}
                value={totalBudget}
                onChange={(e) => setTotalBudget(Number(e.target.value))}
                aria-label="Adjust sample budget in rupees"
                className="h-2.5 w-full cursor-pointer appearance-none rounded-full bg-[#EDE7DB] accent-[#996515]"
              />
              <div className="flex justify-between text-[10px] font-semibold text-textMuted">
                <span>₹3L</span>
                <span>₹25L</span>
                <span>₹50L</span>
              </div>
            </div>
          </div>

          {/* ─── RIGHT: INTERACTIVE 4-MODEL PAYMENT RELEASE GRAPH ─── */}
          <div className="flex flex-col justify-between rounded-[1.8rem] bg-ink p-6 text-white shadow-card sm:p-7 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-accent">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      Payment Schedule Curve
                    </h3>
                    <p className="text-[11px] text-white/55">Pick any of 4 checkout models</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                  {activePlan.short}
                </span>
              </div>

              {/* 4-Model Switcher */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {PAYMENT_PLANS.map((plan) => {
                  const selected = plan.id === planId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setPlanId(plan.id);
                        setEscrowFocus(0);
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                        selected
                          ? "bg-accent text-ink shadow-sm"
                          : "border border-white/15 bg-white/5 text-white/75 hover:border-white/35 hover:text-white"
                      }`}
                    >
                      {plan.label}
                    </button>
                  );
                })}
              </div>

              {/* SVG Step-Area Payment Curve (bold, glowing, magnetic) */}
              <div className="mt-4 rounded-2xl border border-white/12 bg-white/[0.04] p-4 sm:p-5">
                <svg viewBox="0 0 360 196" className="w-full overflow-visible">
                  <defs>
                    <linearGradient id="evPayAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.03" />
                    </linearGradient>
                  </defs>
                  {/* Horizontal grid guides */}
                  {[36, 78, 120, 160].map((y, idx) => (
                    <g key={y}>
                      <line
                        x1="38"
                        y1={y}
                        x2="344"
                        y2={y}
                        stroke="rgba(255,255,255,0.09)"
                        strokeDasharray="3 4"
                      />
                      <text x="2" y={y + 4} fill="rgba(255,255,255,0.5)" fontSize="10" fontWeight="600" fontFamily="monospace">
                        {idx === 0 ? "100%" : idx === 1 ? "66%" : idx === 2 ? "33%" : "0%"}
                      </text>
                    </g>
                  ))}

                  {/* Gradient shaded area under selected payment schedule */}
                  <motion.path
                    key={`area-${activePlan.id}`}
                    d={activePlan.area}
                    fill="url(#evPayAreaGrad)"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.45 }}
                  />

                  {/* Bold Eventalogy step curve */}
                  <motion.path
                    key={`line-${activePlan.id}`}
                    d={activePlan.path}
                    fill="none"
                    stroke="#E8C75A"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  />

                  {/* Clickable Payment Nodes + vertical guide */}
                  {activePlan.nodes.map((node) => {
                    const active = focusedNode.id === node.id;
                    return (
                      <g
                        key={`${activePlan.id}-${node.id}`}
                        className="cursor-pointer"
                        onClick={() => setEscrowFocus(node.id)}
                      >
                        {active && (
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={node.x}
                            y2={160}
                            stroke="rgba(212,175,55,0.45)"
                            strokeDasharray="3 3"
                          />
                        )}
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={active ? 15 : 9}
                          fill={active ? "rgba(212,175,55,0.28)" : "rgba(255,255,255,0.10)"}
                        />
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={active ? 6.5 : 5}
                          fill={active ? "#F5D77A" : "#FFFFFF"}
                        />
                        <text
                          x={node.x}
                          y={184}
                          textAnchor="middle"
                          fill={active ? "#F5D77A" : "rgba(255,255,255,0.6)"}
                          fontSize="10.5"
                          fontWeight={active ? "700" : "500"}
                        >
                          {node.phase.split(" (")[0]}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[10px] text-white/60">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded bg-accent" /> Selected plan: {activePlan.label}
                  </span>
                  <span className="font-mono text-white/80">
                    {formatShortInr(Math.round((totalBudget * focusedNode.cumPct) / 100))} cumulative
                  </span>
                </div>
              </div>

              {/* Active Node Callout */}
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-accent">{focusedNode.phase}</span>
                  <span className="font-mono font-bold text-white">{focusedNode.step}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-white/75">{focusedNode.detail}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> Funds released on sign-off
              </span>
              <Link
                href="/pricing#cost-guide"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:text-white"
              >
                See cost guide <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
