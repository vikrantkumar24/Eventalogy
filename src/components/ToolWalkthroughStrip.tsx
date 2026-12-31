"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AmbientVideoCard from "@/components/AmbientVideoCard";

const STUDIO_APP_URL = (
  process.env.NEXT_PUBLIC_STUDIO_URL || "https://studio.eventalogy.com"
).replace(/\/+$/, "");

const TOOL_CLIPS = [
  {
    badge: "01 · 2D Space Planner",
    title: "Build your floorplan in minutes",
    subtitle: "Set room size, stage, tables & exits. Spot layout conflicts before booking.",
    src: "/videos/tool-2d-planner.mp4",
    poster: "/videos/tool-2d-planner-poster.jpg",
  },
  {
    badge: "02 · 3D Walkthrough",
    title: "Walk your event before show day",
    subtitle: "Preview mandap, seating & sightlines from aerial or eye height.",
    src: "/videos/tool-3d-walkthrough.mp4",
    poster: "/videos/tool-3d-walkthrough-poster.jpg",
  },
  {
    badge: "03 · Zones & Guest Flow",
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
  return (
    <section
      className={
        dark
          ? "border-b border-white/10 bg-[#141518] py-16 text-white lg:py-20"
          : "border-b border-ink/10 bg-surface py-16 text-textPrimary lg:py-20"
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p
              className={`text-xs font-bold uppercase tracking-[0.18em] ${
                dark ? "text-[#D4AF37]" : "text-accent-dark"
              }`}
            >
              Inside Eventalogy Studio
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl lg:text-4xl">
              How the tool actually works
            </h2>
            <p
              className={`mt-2 text-sm leading-relaxed sm:text-base ${
                dark ? "text-white/65" : "text-textSecondary"
              }`}
            >
              Quick silent previews of the real 2D planner and 3D walkthrough — no sign-up needed
              to watch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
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

        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {TOOL_CLIPS.map((clip) => (
            <AmbientVideoCard
              key={clip.src}
              src={clip.src}
              poster={clip.poster}
              badge={clip.badge}
              title={clip.title}
              subtitle={clip.subtitle}
              aspectClass="aspect-[16/10]"
            />
          ))}
        </div>

        <p
          className={`mt-5 text-[11px] ${
            dark ? "text-white/45" : "text-textMuted"
          }`}
        >
          Actual captures from Eventalogy Studio. Layout visuals are planning aids — confirm final
          dimensions, power and exits on site with your venue.
        </p>
      </div>
    </section>
  );
}
