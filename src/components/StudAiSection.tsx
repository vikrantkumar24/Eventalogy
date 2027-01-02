"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, MessageSquare, Sparkles } from "lucide-react";
import AmbientVideoCard from "@/components/AmbientVideoCard";

const SAMPLE_FLOWS = [
  {
    id: "wedding",
    label: "Wedding",
    user: "Planning a December wedding for 120 guests in Raipur inside a 24×20m hall.",
    stud: "Got it — starting your 120-guest indoor wedding brief in Raipur. Want a banquet layout with stage & mandap, or mixed seating?",
    chips: ["Banquet + Mandap", "Check exits", "Open 2D plan"],
    summary: "Wedding · 120 guests · 24×20m indoor hall · Raipur",
  },
  {
    id: "corporate",
    label: "Corporate",
    user: "Need a summit setup for 250 delegates with main stage, LED wall and breakout zone.",
    stud: "Added a 250-delegate summit brief with stage + LED wall. Should I reserve rear space for registration and F&B counters?",
    chips: ["Yes, add F&B zone", "Preview sightlines", "Send to 2D"],
    summary: "Corporate Summit · 250 delegates · Stage + LED · Breakout zone",
  },
  {
    id: "birthday",
    label: "Celebration",
    user: "Hosting an evening anniversary party for 80 guests on an outdoor lawn.",
    stud: "Set up an 80-guest outdoor lawn brief. Do you want a small stage, DJ corner, and covered dining seating?",
    chips: ["Add DJ corner", "Check guest flow", "Edit brief"],
    summary: "Anniversary · 80 guests · Outdoor lawn · Evening setup",
  },
];

const CAPABILITIES = [
  {
    num: "01",
    title: "Plain-language intake",
    body: "Chat naturally or tap quick replies for event type, guests, room size and layout — also reachable via WhatsApp & Instagram.",
  },
  {
    num: "02",
    title: "Human-in-the-loop brief",
    body: "Stud fills one editable brief card you review before anything saves, dispatches to vendors, or touches a payment.",
  },
  {
    num: "03",
    title: "Direct Studio handoff",
    body: "Open the same brief straight inside the editable 2D Space Planner and optional 3D walkthrough — or switch to the 5-step form.",
  },
];

export default function StudAiSection({ studioUrl }: { studioUrl: string }) {
  const [flowId, setFlowId] = useState("wedding");
  const active = SAMPLE_FLOWS.find((f) => f.id === flowId) || SAMPLE_FLOWS[0];

  return (
    <section
      id="stud-ai"
      className="scroll-mt-20 relative overflow-hidden border-b border-white/10 bg-[#101114] py-14 text-white sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-8"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 420px at 14% 16%, rgba(212,175,55,0.16) 0%, transparent 72%), radial-gradient(circle 420px at 88% 82%, rgba(197,155,39,0.12) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl space-y-12">
        {/* Centered Flagship Header */}
        <div className="mx-auto max-w-3xl text-center space-y-4">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5D77A]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Product · AI Planning Assistant</span>
          </p>
          <h2 className="font-display text-4xl font-extrabold tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.05]">
            Meet <span className="gradient-text">Stud AI</span>
          </h2>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-white/70 sm:text-base">
            Chat your event brief in plain words. Watch Stud fill your editable summary live, check
            your setup, and hand off directly into the 2D Space Planner and 3D walkthrough.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href={studioUrl}
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold text-white shadow-glow transition sm:text-sm"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Start with Stud</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link
              href="/#quick-brief"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-5 py-3 text-xs font-bold text-white transition hover:border-[#D4AF37] sm:text-sm"
            >
              <span>Use 5-step brief</span>
            </Link>
            <Link
              href="/releases"
              className="px-2 text-xs font-bold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              MCP connectors →
            </Link>
          </div>
        </div>

        {/* Flagship Cinema Video Snippet (nowadays.ai style) */}
        <div className="mx-auto max-w-5xl">
          <div className="overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.04] p-2 shadow-2xl sm:p-3">
            <AmbientVideoCard
              src="/videos/stud-ai-convo.mp4"
              poster="/videos/stud-ai-convo-poster.jpg"
              title="Stud AI chat-to-Studio workflow walkthrough"
              aspectClass="aspect-[16/10]"
              preload="metadata"
              captionBelow={{
                title: "From one message to an editable 2D plan & 3D walkthrough",
                subtitle: "Illustrative flow using real Eventalogy Studio 2D & 3D captures.",
                pill: "Chat → Brief → 2D → 3D",
              }}
            />
          </div>
          <p className="mt-3 text-center text-[11px] text-white/45">
            Final dimensions, exits, rigging and vendor quotes are always confirmed by people before booking.
          </p>
        </div>

        {/* Clean Open 3-Column Hairline Strip (Zero Box Soup) */}
        <div className="grid grid-cols-1 gap-8 border-y border-white/12 py-9 md:grid-cols-3">
          {CAPABILITIES.map((item) => (
            <div key={item.num} className="space-y-2">
              <span className="font-mono text-xs font-bold text-[#D4AF37]">{item.num}</span>
              <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
              <p className="text-sm leading-relaxed text-white/65">{item.body}</p>
            </div>
          ))}
        </div>

        {/* Compact Interactive Example Flow Explorer */}
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
              Try an example flow
            </p>
            <h3 className="font-display text-xl font-bold text-white sm:text-2xl">
              One assistant across every event type
            </h3>
            <div className="flex flex-wrap gap-2 pt-1">
              {SAMPLE_FLOWS.map((flow) => (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => setFlowId(flow.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    flowId === flow.id
                      ? "bg-[#D4AF37] text-[#141518]"
                      : "border border-white/15 bg-white/5 text-white/75 hover:border-white/35 hover:text-white"
                  }`}
                >
                  {flow.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-8 sm:p-6">
            <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-white/12 px-4 py-2.5 text-xs leading-relaxed text-white/95 sm:text-[13px]">
              {active.user}
            </div>
            <div className="max-w-[92%] space-y-2.5 rounded-2xl rounded-bl-sm border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-4 py-3 text-xs leading-relaxed text-white/90 sm:text-[13px]">
              <p>{active.stud}</p>
              <div className="flex flex-wrap gap-1.5">
                {active.chips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-[#D4AF37]/40 bg-black/35 px-2.5 py-1 text-[10px] font-semibold text-[#F5D77A]"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <p className="truncate text-xs font-medium text-white/75">
                <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Brief preview
                </span>
                {active.summary}
              </p>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
