"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

const SCENES = [
  {
    id: 0,
    tag: "01 · Brief",
    title: "Tell us what you're planning",
    sub: "Event type, city, guests & budget in 5 seconds.",
  },
  {
    id: 1,
    tag: "02 · Match",
    title: "Local partners pop right up",
    sub: "Only venues & crews in your city and nearby.",
  },
  {
    id: 2,
    tag: "03 · Preview",
    title: "Arrange & walk it in 3D",
    sub: "Spot seating & sightline issues before booking.",
  },
  {
    id: 3,
    tag: "04 · Pay",
    title: "Pick a plan that fits you",
    sub: "Choose from 4 flexible payment plans.",
  },
];

export default function ProductMotionReel() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      setStep((prev) => (prev + 1) % SCENES.length);
    }, 3400);
    return () => clearInterval(id);
  }, [playing]);

  const active = SCENES[step];

  return (
    <section className="border-b border-ink/10 bg-[#141518] py-20 text-white lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left: Step Switcher (no card soup — crisp open list) */}
          <div className="space-y-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                <Sparkles className="h-3.5 w-3.5" />
                See it in action
              </span>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause preview" : "Play preview"}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white/75 transition hover:border-[#D4AF37] hover:text-white"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {playing ? "Auto" : "Paused"}
              </button>
            </div>

            <h2 className="font-display text-3xl font-extrabold leading-[1.06] tracking-[-0.035em] sm:text-4xl">
              From idea to{" "}
              <span className="gradient-text">show-ready</span> in four beats.
            </h2>

            <div className="divide-y divide-white/10 border-y border-white/10">
              {SCENES.map((s) => {
                const isActive = s.id === step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setStep(s.id);
                      setPlaying(false);
                    }}
                    className="relative flex w-full items-start gap-4 py-4 text-left transition"
                  >
                    <span
                      className={`mt-0.5 font-mono text-xs font-bold ${
                        isActive ? "text-[#D4AF37]" : "text-white/40"
                      }`}
                    >
                      0{s.id + 1}
                    </span>
                    <div className="flex-1">
                      <p
                        className={`font-display text-base font-bold transition ${
                          isActive ? "text-white" : "text-white/55 hover:text-white/85"
                        }`}
                      >
                        {s.title}
                      </p>
                      {isActive && (
                        <motion.p
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-1 text-xs text-white/65"
                        >
                          {s.sub}
                        </motion.p>
                      )}
                      {isActive && (
                        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
                          <motion.div
                            key={`prog-${step}-${playing}`}
                            initial={{ width: "0%" }}
                            animate={{ width: playing ? "100%" : "65%" }}
                            transition={{ duration: playing ? 3.4 : 0.3, ease: "linear" }}
                            className="h-full rounded-full bg-gradient-to-r from-[#996515] to-[#D4AF37]"
                          />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <a
              href={(process.env.NEXT_PUBLIC_STUDIO_URL || "https://studio.eventalogy.com").replace(/\/+$/, "")}
              className="inline-flex items-center gap-2 text-sm font-bold text-[#F5D77A] transition hover:text-white"
            >
              <span>Try the live 3D Studio</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          {/* Right: Animated Live Product Reel Stage */}
          <div className="lg:col-span-7">
            <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[2rem] border border-white/12 bg-gradient-to-br from-[#1C1E24] via-[#141518] to-[#0E0F12] p-6 shadow-2xl sm:p-8">
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle 280px at 82% 16%, rgba(212,175,55,0.22) 0%, transparent 72%)",
                }}
              />

              {/* Top Reel Status */}
              <div className="relative flex items-center justify-between text-[11px] font-semibold">
                <span className="inline-flex items-center gap-2 text-white/70">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  {active.tag}
                </span>
                <span className="font-mono text-white/40">LIVE PREVIEW</span>
              </div>

              {/* Animated Scene Canvas */}
              <div className="relative my-6 flex flex-1 items-center">
                <AnimatePresence mode="wait">
                  {step === 0 && (
                    <motion.div
                      key="scene-brief"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.35 }}
                      className="w-full space-y-4"
                    >
                      <div className="rounded-2xl border border-white/12 bg-white/[0.05] px-5 py-4">
                        <p className="text-[11px] uppercase tracking-wider text-[#D4AF37]">Your brief</p>
                        <p className="mt-1.5 font-display text-xl font-bold text-white sm:text-2xl">
                          &ldquo;Wedding · 350 guests · Raipur&rdquo;
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {["Dec 2026", "Outdoor Lawn", "Stage & Sound", "Budget ₹18L"].map((chip, i) => (
                          <motion.span
                            key={chip}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.12 + i * 0.08 }}
                            className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3.5 py-1.5 text-xs font-semibold text-[#F5D77A]"
                          >
                            {chip}
                          </motion.span>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {step === 1 && (
                    <motion.div
                      key="scene-match"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.35 }}
                      className="w-full space-y-3"
                    >
                      {[
                        { kind: "Venue Partner", name: "Heritage Lawn & Hall", city: "In your city", icon: Building2 },
                        { kind: "Vendor Partner", name: "Pro Stage, Sound & Lights", city: "Nearby · 14 km", icon: Users },
                        { kind: "Vendor Partner", name: "Royal Catering & Decor", city: "In your city", icon: CheckCircle2 },
                      ].map((item, i) => (
                        <motion.div
                          key={item.name}
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.1 + i * 0.12 }}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#F5D77A]">
                              <item.icon className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-sm font-bold text-white">{item.name}</p>
                              <p className="flex items-center gap-1 text-[11px] text-white/60">
                                <MapPin className="h-3 w-3 text-emerald-400" />
                                {item.city}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full border border-[#D4AF37]/40 px-2.5 py-1 text-[10px] font-bold text-[#F5D77A]">
                            {item.kind}
                          </span>
                        </motion.div>
                      ))}
                    </motion.div>
                  )}

                  {step === 2 && (
                    <motion.div
                      key="scene-3d"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.35 }}
                      className="w-full"
                    >
                      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#0C0D10] p-4">
                        <svg viewBox="0 0 420 180" className="w-full">
                          {/* Animated Floor Plan Grid */}
                          <rect x="16" y="14" width="388" height="152" rx="12" fill="none" stroke="rgba(212,175,55,0.35)" strokeWidth="2" />
                          <motion.rect
                            x="130" y="24" width="160" height="34" rx="6"
                            fill="rgba(212,175,55,0.28)" stroke="#D4AF37" strokeWidth="1.5"
                            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
                          />
                          <text x="210" y="45" textAnchor="middle" fill="#F5D77A" fontSize="11" fontWeight="700">MAIN STAGE</text>
                          {[0, 1, 2, 3, 4].map((col) =>
                            [0, 1].map((row) => (
                              <motion.circle
                                key={`${col}-${row}`}
                                cx={86 + col * 62}
                                cy={92 + row * 44}
                                r="14"
                                fill="rgba(255,255,255,0.08)"
                                stroke="rgba(212,175,55,0.65)"
                                strokeWidth="1.5"
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ delay: 0.15 + (col + row * 2) * 0.06 }}
                              />
                            ))
                          )}
                          <text x="210" y="160" textAnchor="middle" fill="#86EFAC" fontSize="9.5" fontWeight="700">
                            AISLES &amp; EXITS PREVIEWED · 3D READY
                          </text>
                        </svg>
                      </div>
                    </motion.div>
                  )}

                  {step === 3 && (
                    <motion.div
                      key="scene-pay"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.35 }}
                      className="w-full space-y-4"
                    >
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                          { label: "80-20", active: false },
                          { label: "30-50-20", active: true },
                          { label: "50-50", active: false },
                          { label: "100%", active: false },
                        ].map((p, i) => (
                          <motion.div
                            key={p.label}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.07 }}
                            className={`rounded-2xl border px-3 py-4 text-center font-display text-lg font-extrabold ${
                              p.active
                                ? "border-[#D4AF37] bg-[#D4AF37] text-[#141518] shadow-lg"
                                : "border-white/12 bg-white/[0.05] text-white/75"
                            }`}
                          >
                            {p.label}
                          </motion.div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs font-semibold text-emerald-300">
                        <span className="inline-flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4" />
                          Selected: 30% now · 50% setup · 20% show day
                        </span>
                        <span>Clear ✓</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Bottom Step Dots */}
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {SCENES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStep(s.id);
                        setPlaying(false);
                      }}
                      aria-label={`Show step ${s.id + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        s.id === step ? "w-8 bg-[#D4AF37]" : "w-2 bg-white/25 hover:bg-white/50"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-white/45">Sample walkthrough</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
