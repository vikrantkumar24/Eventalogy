"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const COMPARE_ROWS = [
  {
    id: "sourcing",
    title: "Finding partners",
    oldLabel: "Days of cold calls & wrong-city directories",
    oldMetric: "Days",
    oldPct: 96,
    newLabel: "Right in your city & nearby — ready in minutes",
    newMetric: "Minutes",
    newPct: 22,
  },
  {
    id: "quotes",
    title: "Comparing quotes",
    oldLabel: "Scattered WhatsApp chats, PDFs & hidden extras",
    oldMetric: "10+ hrs",
    oldPct: 88,
    newLabel: "One crystal-clear, line-by-line quote view",
    newMetric: "Seconds",
    newPct: 18,
  },
  {
    id: "space",
    title: "Previewing the space",
    oldLabel: "Guessing from flat photos until show day",
    oldMetric: "High risk",
    oldPct: 82,
    newLabel: "Editable 2D plan + 3D walkthrough",
    newMetric: "Before booking",
    newPct: 26,
  },
  {
    id: "payments",
    title: "Paying partners",
    oldLabel: "Rigid lump-sum cash demands upfront",
    oldMetric: "All upfront",
    oldPct: 92,
    newLabel: "4 flexible plans: 80-20 · 30-50-20 · 50-50 · 100%",
    newMetric: "Your pace",
    newPct: 30,
  },
];

const FLOW_STEPS = [
  { num: "01", title: "Share a brief", sub: "City, guests, date and event vibe." },
  { num: "02", title: "See local matches", sub: "Only venues & crews right near you." },
  { num: "03", title: "Walk it in 3D", sub: "Edit 2D layout and preview sightlines." },
  { num: "04", title: "Pick your plan", sub: "80-20, 30-50-20, 50-50, or 100%." },
  { num: "05", title: "Run show day", sub: "One calm checklist with your team." },
];

export default function WhyChooseEventalogy() {
  const [view, setView] = useState<"compare" | "flow">("compare");

  return (
    <section className="border-b border-ink/10 bg-[#FAF8F5] py-24 lg:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Open Editorial Header — zero enclosing card */}
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#996515]">
              Why Eventalogy
            </p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.04em] text-[#141518] sm:text-5xl lg:text-[3.5rem]">
              Traditional planning drags.{" "}
              <span className="gradient-text">We cut to the answer.</span>
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-textSecondary">
              See the real difference in how fast you go from an idea to booked partners and a
              walkable space.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-6 border-b border-ink/15 pb-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setView("compare")}
              className={`-mb-[5px] pb-2.5 transition-colors ${
                view === "compare"
                  ? "border-b-2 border-[#141518] text-[#141518]"
                  : "text-textMuted hover:text-[#141518]"
              }`}
            >
              Time &amp; effort
            </button>
            <button
              type="button"
              onClick={() => setView("flow")}
              className={`-mb-[5px] pb-2.5 transition-colors ${
                view === "flow"
                  ? "border-b-2 border-[#141518] text-[#141518]"
                  : "text-textMuted hover:text-[#141518]"
              }`}
            >
              How it flows
            </button>
          </div>
        </div>

        {/* Spread-Out Open-Canvas Broad Horizontal Bars (no boxes!) */}
        {view === "compare" ? (
          <div className="mt-16">
            {/* Clean Legend Line */}
            <div className="mb-8 flex flex-wrap items-center gap-x-8 gap-y-2 text-xs font-semibold uppercase tracking-[0.14em] text-textMuted">
              <span className="inline-flex items-center gap-2.5">
                <span className="h-3.5 w-8 rounded-md bg-[#E4DFD5]" />
                Traditional way
              </span>
              <span className="inline-flex items-center gap-2.5 text-[#141518]">
                <span className="h-3.5 w-8 rounded-md bg-gradient-to-r from-[#141518] via-[#6D4C12] to-[#D4AF37]" />
                With Eventalogy
              </span>
            </div>

            <div className="divide-y divide-ink/10 border-y border-ink/10">
              {COMPARE_ROWS.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 items-center gap-6 py-9 lg:grid-cols-12 lg:gap-10 lg:py-11"
                >
                  {/* Left: Unboxed Title */}
                  <div className="lg:col-span-3">
                    <p className="font-mono text-xs font-bold text-[#996515]">0{idx + 1}</p>
                    <h3 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#141518]">
                      {row.title}
                    </h3>
                  </div>

                  {/* Right: Broad Full-Width Horizontal Bar Comparison */}
                  <div className="space-y-3.5 lg:col-span-9">
                    {/* Old Way Broad Bar */}
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                      <div className="relative h-12 w-full shrink-0 overflow-hidden rounded-xl bg-[#EFEBE2] sm:flex-1">
                        <motion.div
                          initial={{ width: "0%" }}
                          whileInView={{ width: `${row.oldPct}%` }}
                          viewport={{ once: true, amount: 0.35 }}
                          transition={{ duration: 0.75, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                          className="flex h-12 items-center rounded-xl bg-[#DCD5C7] px-4"
                        >
                          <span className="truncate text-xs font-medium text-[#524E46] sm:text-[13px]">
                            {row.oldLabel}
                          </span>
                        </motion.div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold text-[#7A7469] sm:w-28 sm:text-right sm:text-sm">
                        {row.oldMetric}
                      </span>
                    </div>

                    {/* Eventalogy Broad Bar */}
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                      <div className="relative h-12 w-full shrink-0 overflow-hidden rounded-xl bg-[#F4F0E7] sm:flex-1">
                        <div className="flex h-12 items-center gap-3 pr-3">
                          <motion.div
                            initial={{ width: "0%" }}
                            whileInView={{ width: `${row.newPct}%` }}
                            viewport={{ once: true, amount: 0.35 }}
                            transition={{
                              duration: 0.65,
                              delay: 0.14 + idx * 0.06,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="h-12 shrink-0 rounded-xl bg-gradient-to-r from-[#141518] via-[#7A540E] to-[#D4AF37] shadow-sm"
                          />
                          <span className="truncate text-xs font-bold text-[#141518] sm:text-[13.5px]">
                            {row.newLabel}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-extrabold text-[#996515] sm:w-28 sm:text-right sm:text-sm">
                        {row.newMetric}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Open Horizontal Timeline — zero cards */
          <div className="mt-16 border-t border-ink/15 pt-12">
            <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-5">
              {FLOW_STEPS.map((step, idx) => (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.38, delay: idx * 0.06 }}
                  className="space-y-3"
                >
                  <span className="block font-display text-4xl font-extrabold tracking-tight text-[#D4AF37]">
                    {step.num}
                  </span>
                  <h3 className="font-display text-lg font-bold text-[#141518]">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-textSecondary">{step.sub}</p>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Open Bottom Line — zero dark box */}
        <div className="mt-12 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm font-medium text-textSecondary">
            <span>No spam calls</span>
            <span className="hidden text-ink/25 sm:inline">·</span>
            <span>No wrong-city results</span>
            <span className="hidden text-ink/25 sm:inline">·</span>
            <span>No invented prices</span>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#141518] underline decoration-[#D4AF37] decoration-2 underline-offset-8 transition-colors hover:text-[#996515]"
          >
            <span>Explore customizable packages</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
