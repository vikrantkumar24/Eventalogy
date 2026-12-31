"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import AmbientVideoCard from "@/components/AmbientVideoCard";

const REELS = [
  {
    badge: "Behind the scenes",
    title: "Built before doors open",
    subtitle: "Rigging, consoles & lighting setups.",
    src: "/videos/bts-production-reel.mp4",
    poster: "/videos/bts-production-reel-poster.jpg",
  },
  {
    badge: "CCPL Matchday",
    title: "Stadium & trophy ops",
    subtitle: "Golden-hour cricket league ops.",
    src: "/videos/ccpl-stadium-trophy.mp4",
    poster: "/videos/ccpl-stadium-trophy-poster.jpg",
  },
  {
    badge: "Broadcast ready",
    title: "Crowd & camera flow",
    subtitle: "Evening warmup & gate readiness.",
    src: "/videos/stadium-ops-night.mp4",
    poster: "/videos/stadium-ops-night-poster.jpg",
  },
];

export default function LiveEventReels() {
  const railRef = useRef<HTMLDivElement | null>(null);

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 260, behavior: "smooth" });
  };

  return (
    <div className="mt-7 border-t border-white/10 pt-6 sm:mt-10 sm:pt-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
            Event Shorts
          </p>
          <h3 className="mt-1 font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
            Real moments from the ground
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-white/50 sm:inline">
            Swipe or hover to pause
          </span>
          <button
            type="button"
            onClick={() => scrollRail(-1)}
            aria-label="Scroll shorts left"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:border-accent hover:text-white sm:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollRail(1)}
            aria-label="Scroll shorts right"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:border-accent hover:text-white sm:hidden"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* YT Shorts–style horizontal swipe carousel on mobile, compact 3-up Shorts shelf on desktop */}
      <div
        ref={railRef}
        className="mt-5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:max-w-4xl sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:pb-0"
      >
        {REELS.map((reel) => (
          <div
            key={reel.src}
            className="w-[64%] max-w-[238px] shrink-0 snap-center sm:w-auto sm:max-w-none"
          >
            <AmbientVideoCard
              src={reel.src}
              poster={reel.poster}
              title={reel.title}
              subtitle={reel.subtitle}
              badge={reel.badge}
              aspectClass="aspect-[9/16]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
