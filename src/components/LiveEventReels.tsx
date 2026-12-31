"use client";

import AmbientVideoCard from "@/components/AmbientVideoCard";

const REELS = [
  {
    badge: "Behind the scenes",
    title: "Built before doors open",
    subtitle: "Rigging, consoles & lighting setups nobody notices — until showtime.",
    src: "/videos/bts-production-reel.mp4",
    poster: "/videos/bts-production-reel-poster.jpg",
  },
  {
    badge: "CCPL Matchday",
    title: "Stadium & trophy ops",
    subtitle: "Golden-hour coordination across live cricket league venues.",
    src: "/videos/ccpl-stadium-trophy.mp4",
    poster: "/videos/ccpl-stadium-trophy-poster.jpg",
  },
  {
    badge: "Broadcast ready",
    title: "Evening crowd & camera flow",
    subtitle: "On-ground ops keeping teams, cameras and gates moving smoothly.",
    src: "/videos/stadium-ops-night.mp4",
    poster: "/videos/stadium-ops-night-poster.jpg",
  },
];

export default function LiveEventReels() {
  return (
    <div className="mt-12 border-t border-white/10 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
            On-ground snippets
          </p>
          <h3 className="mt-1 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            Real moments from Eventalogy events
          </h3>
        </div>
        <p className="text-xs text-white/50">Muted looping clips · tap to pause</p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
        {REELS.map((reel) => (
          <AmbientVideoCard
            key={reel.src}
            src={reel.src}
            poster={reel.poster}
            title={reel.title}
            subtitle={reel.subtitle}
            badge={reel.badge}
            aspectClass="aspect-[9/14] sm:aspect-[9/15]"
          />
        ))}
      </div>
    </div>
  );
}
