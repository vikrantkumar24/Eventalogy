"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

interface AmbientVideoCardProps {
  src: string;
  poster: string;
  title: string;
  subtitle?: string;
  badge?: string;
  aspectClass?: string;
  className?: string;
  preload?: "none" | "metadata" | "auto";
  captionBelow?: {
    title: string;
    subtitle?: string;
    pill?: string;
  };
}

export default function AmbientVideoCard({
  src,
  poster,
  title,
  subtitle,
  badge,
  aspectClass = "aspect-[9/16]",
  className = "",
  preload = "none",
  captionBelow,
}: AmbientVideoCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!el || !vid) return;

    const handlePlay = () => setPlaying(true);
    const handlePause = () => setPlaying(false);
    vid.addEventListener("play", handlePlay);
    vid.addEventListener("pause", handlePause);

    let cancelled = false;
    let io: IntersectionObserver | null = null;

    if (!reducedMotion && !userPaused) {
      io = new IntersectionObserver(
        (entries) => {
          if (cancelled) return;
          const visible = entries.some((entry) => entry.isIntersecting);
          if (visible) {
            vid.play().catch(() => {
              if (!cancelled) setPlaying(false);
            });
          } else {
            vid.pause();
          }
        },
        { threshold: 0.2 }
      );
      io.observe(el);
    }

    return () => {
      cancelled = true;
      io?.disconnect();
      vid.removeEventListener("play", handlePlay);
      vid.removeEventListener("pause", handlePause);
      vid.pause();
    };
  }, [reducedMotion, userPaused, src]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (!vid.paused) {
      vid.pause();
      setUserPaused(true);
    } else {
      setUserPaused(false);
      vid.play().catch(() => setPlaying(false));
    }
  };

  if (captionBelow) {
    return (
      <div ref={containerRef} className="w-full">
        <div
          className={`group relative overflow-hidden rounded-[1.45rem] border border-white/10 bg-[#141518] shadow-soft ${aspectClass} ${className}`}
        >
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            muted
            loop
            playsInline
            preload={preload}
            aria-label={title}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-between gap-2.5 px-3 pb-1.5 pt-3 sm:flex-row sm:items-center sm:px-4">
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white sm:text-base">
              {captionBelow.title}
            </p>
            {captionBelow.subtitle && (
              <p className="text-xs text-white/60">{captionBelow.subtitle}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
            {captionBelow.pill && (
              <span className="inline-flex w-fit items-center rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D77A]">
                {captionBelow.pill}
              </span>
            )}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? `Pause ${title}` : `Play ${title}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition hover:border-[#D4AF37] hover:bg-white/10"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`group relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#141518] shadow-soft ${aspectClass} ${className}`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload={preload}
        aria-label={title}
        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/20" />

      {badge && (
        <span className="absolute left-3.5 top-3.5 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D77A] backdrop-blur-sm">
          {badge}
        </span>
      )}

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? `Pause ${title}` : `Play ${title}`}
        className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition hover:border-[#D4AF37] hover:bg-black/80"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />}
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-white">
        <p className="font-display text-sm font-bold leading-snug tracking-tight sm:text-base">
          {title}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs leading-relaxed text-white/75">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
