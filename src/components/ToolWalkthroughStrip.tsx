"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Pause, Play } from "lucide-react";
import AmbientVideoCard from "@/components/AmbientVideoCard";

const STUDIO_APP_URL = (
  process.env.NEXT_PUBLIC_STUDIO_URL || "https://studio.eventalogy.com"
).replace(/\/+$/, "");

const TOOL_CLIPS = [
  {
    num: "01",
    label: "2D Space Planner",
    title: "Build your floorplan in minutes",
    subtitle: "Set room size, stage, tables & exits. Spot layout conflicts before booking.",
    src: "/videos/tool-2d-planner.mp4",
    poster: "/videos/tool-2d-planner-poster.jpg",
  },
  {
    num: "02",
    label: "3D Walkthrough",
    title: "Walk your event before show day",
    subtitle: "Preview mandap, seating & sightlines from aerial or eye height.",
    src: "/videos/tool-3d-walkthrough.mp4",
    poster: "/videos/tool-3d-walkthrough-poster.jpg",
  },
  {
    num: "03",
    label: "Zones & Guest Flow",
    title: "Check entry routes & sound",
    subtitle: "Inspect aisles, seating zones & speaker placement in one click.",
    src: "/videos/tool-zones-sound.mp4",
    poster: "/videos/tool-zones-sound-poster.jpg",
  },
];

export default function ToolWalkthroughStrip({
  dark = false,
}: {
  dark?: boolean;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      setActiveIdx((prev) => (prev + 1) % TOOL_CLIPS.length);
    }, 6500);
    return () => clearInterval(id);
  }, [auto]);

  const active = TOOL_CLIPS[activeIdx];

  return (
    <section
      className={
        dark
          ? "border-b border-white/10 bg-[#141518] py-11 text-white sm:py-16 lg:py-20"
          : "border-b border-ink/10 bg-surface py-11 text-textPrimary sm:py-16 lg:py-20"
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-7 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Clean nowadays.ai-style interactive step list */}
          <div className="space-y-4 sm:space-y-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <p
                className={`text-xs font-bold uppercase tracking-[0.2em] ${
                  dark ? "text-[#D4AF37]" : "text-accent-dark"
                }`}
              >
                See it in action
              </p>
              <button
                type="button"
                onClick={() => setAuto((v) => !v)}
                aria-label={auto ? "Pause auto tour" : "Resume auto tour"}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${
                  dark
                    ? "border-white/15 text-white/75 hover:border-[#D4AF37]"
                    : "border-ink/15 text-textSecondary hover:border-accent"
                }`}
              >
                {auto ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                <span>{auto ? "Auto" : "Paused"}</span>
              </button>
            </div>

            <div>
              <h2 className="font-display text-3xl font-extrabold leading-[1.06] tracking-[-0.035em] sm:text-4xl">
                From idea to{" "}
                <span className="gradient-text">show-ready.</span>
              </h2>
              <p
                className={`mt-2 text-sm leading-relaxed ${
                  dark ? "text-white/65" : "text-textSecondary"
                }`}
              >
                Watch real clips of Eventalogy Studio — plan in 2D, walk in 3D, and check guest flow
                before you book.
              </p>
            </div>

            <div
              className={`divide-y border-y ${
                dark ? "divide-white/10 border-white/10" : "divide-ink/10 border-ink/10"
              }`}
            >
              {TOOL_CLIPS.map((clip, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={clip.num}
                    type="button"
                    onClick={() => {
                      setActiveIdx(idx);
                      setAuto(false);
                    }}
                    className="relative flex w-full items-start gap-4 py-4 text-left transition"
                  >
                    <span
                      className={`font-mono text-xs font-bold pt-0.5 transition-colors ${
                        isActive
                          ? dark
                            ? "text-[#D4AF37]"
                            : "text-accent-dark"
                          : dark
                            ? "text-white/35"
                            : "text-textMuted"
                      }`}
                    >
                      {clip.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-display text-sm font-bold sm:text-base transition-colors ${
                          isActive
                            ? dark
                              ? "text-white"
                              : "text-textPrimary"
                            : dark
                              ? "text-white/60 hover:text-white"
                              : "text-textSecondary hover:text-textPrimary"
                        }`}
                      >
                        {clip.label}
                      </p>
                      {isActive && (
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            dark ? "text-white/70" : "text-textSecondary"
                          }`}
                        >
                          {clip.subtitle}
                        </p>
                      )}
                    </div>
                    {isActive && auto && (
                      <motion.span
                        key={`bar-${activeIdx}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 6.5, ease: "linear" }}
                        style={{ transformOrigin: "0% 50%" }}
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D4AF37]"
                      />
                    )}
                    {isActive && !auto && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D4AF37]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={STUDIO_APP_URL}
                className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold text-white shadow-glow transition"
              >
                <span>Open Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/#quick-brief"
                className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-xs font-bold transition ${
                  dark
                    ? "border-white/20 text-white hover:border-[#D4AF37]"
                    : "border-ink/15 bg-white text-textPrimary hover:border-accent"
                }`}
              >
                <span>Start a brief</span>
              </Link>
            </div>
          </div>

          {/* Right: Single focused studio cinema frame */}
          <div className="lg:col-span-7">
            <div
              className={`rounded-[1.8rem] border p-2 sm:p-2.5 ${
                dark
                  ? "border-white/15 bg-white/[0.04] shadow-2xl"
                  : "border-ink/10 bg-[#141518] shadow-card"
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.src}
                  initial={{ opacity: 0.2, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.2, scale: 0.99 }}
                  transition={{ duration: 0.28, ease: "easeOut" }}
                >
                  <AmbientVideoCard
                    src={active.src}
                    poster={active.poster}
                    badge={`${active.num} · ${active.label}`}
                    title={active.title}
                    subtitle={active.subtitle}
                    aspectClass="aspect-[16/10]"
                    className="rounded-[1.35rem] border-white/10"
                  />
                </motion.div>
              </AnimatePresence>
            </div>
            <p
              className={`mt-3 text-right text-[11px] ${
                dark ? "text-white/45" : "text-textMuted"
              }`}
            >
              Real captures from Eventalogy Studio · confirm final dimensions &amp; exits on site
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
