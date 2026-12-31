"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  Landmark,
  Layers,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Mic2,
  PartyPopper,
  Pause,
  Play,
  ReceiptText,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { VenueItem, VendorItem } from "@/data/catalog";
import { mapApiVenue, mapApiVendor } from "@/lib/catalogApi";
import QuickBriefBuilder from "@/components/QuickBriefBuilder";
import ProofModals, { type ProofModalKind } from "@/components/ProofModals";
import { AnimatedBar, CountUpNumber, Reveal } from "@/components/MotionPrimitives";
import EventVisuals from "@/components/EventVisuals";
import OutreachInboxModal from "@/components/OutreachInboxModal";
import { PlanningRoadmap, TrustFaq } from "@/components/TrustExtras";
import WhyChooseEventalogy from "@/components/WhyChooseEventalogy";
import ProductMotionReel from "@/components/ProductMotionReel";
import FeaturedPartnersShowcase from "@/components/FeaturedPartnersShowcase";
import LiveEventReels from "@/components/LiveEventReels";
import ToolWalkthroughStrip from "@/components/ToolWalkthroughStrip";

const PARTNER_LOGOS = [
  { name: "NIT Raipur", src: "/partners/nitrr.jpg" },
  { name: "Startup India", src: "/partners/startup-india.png" },
  { name: "DST-NIDHI", src: "/partners/dst-nidhi.jpg" },
  { name: "Google", src: "/partners/google.png" },
  { name: "AIIMS", src: "/partners/aiims.jpg" },
  { name: "Odoo", src: "/partners/odoo.png" },
  { name: "CCPL", src: "/partners/ccpl.png" },
  { name: "CSCS", src: "/partners/cscs.jpg" },
  { name: "MOIET", src: "/partners/moiet.png" },
  { name: "PMG Mumbai", src: "/partners/pmg-mumbai.jpg" },
  { name: "SportsMint", src: "/partners/sportsmint.jpg" },
  { name: "GGreenTech", src: "/partners/ggreentech.jpg" },
  { name: "CleanTech", src: "/partners/cleantech.png" },
  { name: "Master League", src: "/partners/master-league.jpg" },
  { name: "Legend90", src: "/partners/legend90.jpg" },
  { name: "DST India", src: "/partners/dst-india.jpg" },
  { name: "Khelo India", src: "/partners/khelo-india.png" },
  { name: "Startup Chhattisgarh", src: "/partners/startup-chhattisgarh.jpg" },
  { name: "AI Impact Summit", src: "/partners/ai-impact-summit.jpg" },
  { name: "SIS Entertainment", src: "/partners/sis-entertainment.jpg" },
  { name: "TrendyAI", src: "/partners/trendyai.png" },
];

const PAST_EVENTS = [
  {
    title: "E-Summit NIT Raipur & Chhattisgarh Startup Summit 2025, Durg",
    detail: "Campus and startup summits handled from stage planning to delegate experience.",
    tags: ["Campus", "Summit"],
    role: "organised" as const,
    icon: GraduationCap,
    image: "/past-work/e-summit.jpg",
  },
  {
    title: "Weddings, sangeets & private celebrations",
    detail: "Entrance decor, stage and mandap setups, hospitality flow and on-day coordination.",
    tags: ["Weddings", "Decor", "Coordination"],
    role: "organised" as const,
    icon: PartyPopper,
    image: "/past-work/wedding-setup.jpg",
  },
  {
    title: "Chhattisgarh Cricket Premier League (CCPL) & CSCS",
    detail: "Operations, gating and infrastructure management across large-scale cricket league matchdays.",
    tags: ["Sports league", "Gating", "Infrastructure"],
    role: "partnered" as const,
    icon: Trophy,
    image: "/past-work/ccpl-cscs.jpg",
  },
  {
    title: "Raipur Comedy Festival",
    detail: "Central India's biggest comedy festival — on-ground operations and production support.",
    tags: ["Live comedy", "Production"],
    role: "partnered" as const,
    icon: Mic2,
    image: "/past-work/raipur-comedy-festival.jpg",
  },
  {
    title: "ISIE Formula Imperial & Indian Karting Race 2025",
    detail: "Ground operations for motorsport events, from gating to participant movement.",
    tags: ["Motorsport", "Operations"],
    role: "partnered" as const,
    icon: Briefcase,
    image: "/past-work/formula-imperial.jpg",
  },
  {
    title: "AI Impact Summit 2026, Bharat & AIIMS Raipur programmes",
    detail: "Institutional programme operations and production execution for flagship summits.",
    tags: ["Institutional", "AI Summit"],
    role: "partnered" as const,
    icon: Landmark,
    image: "/past-work/ai-impact-summit.jpg",
  },
];

const ORGANISED_EVENTS = PAST_EVENTS.filter((e) => e.role === "organised");
const PARTNERED_EVENTS = PAST_EVENTS.filter((e) => e.role === "partnered");
const ORGANISED_HALF = [...ORGANISED_EVENTS, ...ORGANISED_EVENTS];
const ORGANISED_TRACK = [...ORGANISED_HALF, ...ORGANISED_HALF];
const PARTNERED_TRACK = [...PARTNERED_EVENTS, ...PARTNERED_EVENTS];

export default function HomePage() {
  const router = useRouter();
  const [heroRadius, setHeroRadius] = useState<number>(150);
  const [heroQuery, setHeroQuery] = useState("");
  const [previewTab, setPreviewTab] = useState<"plan" | "venues" | "budget">("plan");
  const [autoCycle, setAutoCycle] = useState(true);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  // Gentle auto-cycling on the Studio preview card; skips ticks while tab is hidden
  useEffect(() => {
    if (!autoCycle) return;
    const order: Array<"plan" | "venues" | "budget"> = ["plan", "venues", "budget"];
    const id = setInterval(() => {
      if (document.hidden) return;
      setPreviewTab((prev) => order[(order.indexOf(prev) + 1) % order.length]);
    }, 4500);
    return () => clearInterval(id);
  }, [autoCycle]);

  const [venues, setVenues] = useState<VenueItem[]>([]);
  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [counts, setCounts] = useState({ venues: 0, vendors: 0, locations: 0 });
  const [listingsLoading, setListingsLoading] = useState(true);
  const [listingsError, setListingsError] = useState(false);

  // Interactive Nowadays-style proof modals + clickable past-work scope modal
  const [proofModal, setProofModal] = useState<ProofModalKind>(null);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<(typeof PAST_EVENTS)[number] | null>(null);

  useEffect(() => {
    if (!selectedEvent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEvent(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedEvent]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/catalog?tab=all&limit=6`);
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error("catalog unavailable");
        if (cancelled) return;
        setVenues(Array.isArray(data.venues) ? data.venues.map(mapApiVenue).slice(0, 3) : []);
        setVendors(Array.isArray(data.vendors) ? data.vendors.map(mapApiVendor).slice(0, 3) : []);
        setCounts({
          venues: Number(data.counts?.venues || 0),
          vendors: Number(data.counts?.vendors || 0),
          locations: Number(data.counts?.locations || 0),
        });
      } catch {
        if (!cancelled) setListingsError(true);
      } finally {
        if (!cancelled) setListingsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleHeroSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const q = heroQuery.trim();
    router.push(`/browse?radiusKm=${heroRadius}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
  };

  const statVenues = counts.venues ? counts.venues.toLocaleString("en-IN") : "31,000+";
  const statVendors = counts.vendors ? counts.vendors.toLocaleString("en-IN") : "9,000+";
  const statLocations = counts.locations ? counts.locations.toLocaleString("en-IN") : "230+";

  return (
    <MotionConfig reducedMotion="user">
    <div className="bg-background text-textPrimary">
      {/* Ultra-thin scroll progress rail pinned directly under sticky Navbar */}
      <motion.div
        style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
        className="pointer-events-none fixed inset-x-0 top-16 z-40 h-[2px] bg-gradient-to-r from-[#996515] via-[#D4AF37] to-[#FBF3DE]"
      />

      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-background">
        <div className="pointer-events-none absolute inset-0 tech-grid-light" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 340px at 8% 15%, rgba(212,175,55,0.18) 0%, transparent 70%), radial-gradient(circle 380px at 90% 35%, rgba(197,155,39,0.16) 0%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:pb-24 lg:pt-24">
          <div className="space-y-5 sm:space-y-7 lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-textSecondary shadow-sm"
            >
              <span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_0_3px_rgba(197,155,39,0.22)]" />
              For weddings, corporate events &amp; celebrations
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-[clamp(1.95rem,8vw,2.65rem)] font-extrabold leading-[1.02] tracking-[-0.045em] text-textPrimary lg:text-[clamp(2.65rem,4.15vw,3.75rem)]"
            >
              <span className="block">Your whole event,</span>
              <span className="gradient-text block text-balance">planned in one place.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-xl text-base leading-relaxed text-textSecondary sm:text-lg"
            >
              Find local venues &amp; crews in minutes, walk your space in 3D, and pay your way.
            </motion.p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="#quick-brief"
                className="gradient-cta inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-white shadow-glow transition"
              >
                <Sparkles className="h-4 w-4" />
                <span>Plan your event</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/browse"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-5 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
              >
                <span>Browse Partners</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Unified Geo-Locked Partners Search Panel */}
            <div className="max-w-2xl rounded-[1.4rem] border border-ink/10 bg-white p-2.5 shadow-card">
              <div className="flex items-center justify-between border-b border-borderLight px-1.5 pb-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm sm:text-sm">
                  <BadgeCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>Partners</span>
                </span>
                <span className="inline-flex items-center gap-1 pr-1.5 text-[11px] font-semibold whitespace-nowrap text-textMuted">
                  <MapPin className="h-3.5 w-3.5 text-accent" />
                  Near you
                </span>
              </div>
              <form onSubmit={handleHeroSearch} className="flex flex-col gap-2 pt-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
                  <input
                    type="text"
                    value={heroQuery}
                    onChange={(event) => setHeroQuery(event.target.value)}
                    aria-label="Search partners by city or name"
                    placeholder="Search city or partner (e.g. Raipur)"
                    className="w-full rounded-xl border border-transparent bg-background py-3 pl-11 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={heroRadius}
                  onChange={(event) => setHeroRadius(Number(event.target.value))}
                  aria-label="Nearby search radius"
                  className="rounded-xl border border-borderLight bg-background px-3 py-3 text-xs font-bold text-textPrimary focus:border-accent focus:outline-none"
                >
                  <option value={50}>+ 50 km</option>
                  <option value={150}>+ 150 km</option>
                  <option value={300}>+ 300 km</option>
                </select>
                <button
                  type="submit"
                  className="gradient-cta inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition"
                >
                  <span>Search Partners</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-textSecondary">
              {[
                "Only your city & nearby",
                "Pay your way (4 plans)",
                "3D space preview",
                "Event-day checklist",
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Product preview — live auto-playing Eventalogy Studio card */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:col-span-5"
          >
            <div className="relative rounded-[2rem] border border-ink/10 bg-gradient-to-br from-white to-[#EDE5D6] p-3 shadow-card sm:p-4">
              <div className="relative overflow-hidden rounded-[1.5rem] bg-ink p-5 text-white sm:p-6">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(circle 240px at 88% 8%, rgba(212,175,55,0.28) 0%, transparent 72%), radial-gradient(circle 220px at 12% 92%, rgba(197,155,39,0.20) 0%, transparent 72%)",
                  }}
                />
                <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-50" />

                <div className="relative">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10">
                        <Layers className="h-3.5 w-3.5 text-accent" />
                      </span>
                      <span className="text-xs font-semibold text-white/80">Eventalogy Studio</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAutoCycle((v) => !v)}
                        aria-label={autoCycle ? "Pause preview animation" : "Play preview animation"}
                        title={autoCycle ? "Pause preview" : "Auto-play preview"}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 transition hover:border-accent hover:text-accent"
                      >
                        {autoCycle ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      </button>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                        Live plan
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                        Current brief
                      </p>
                      <h2 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">
                        Wedding · 450 guests
                      </h2>
                      <p className="mt-1 text-xs text-white/55">Dec 2026 · Raipur · ₹18L budget</p>
                    </div>
                    <span className="rounded-xl bg-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/80">
                      5-step flow
                    </span>
                  </div>

                  <div className="mt-5 flex gap-1 rounded-xl bg-white/[0.06] p-1">
                    {(
                      [
                        ["plan", "Event plan"],
                        ["venues", "Matches"],
                        ["budget", "Budget"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setPreviewTab(key);
                          setAutoCycle(false);
                        }}
                        className={`relative flex-1 rounded-lg px-3 py-2 text-[11px] font-bold transition-colors ${
                          previewTab === key
                            ? "text-ink"
                            : "text-white/60 hover:text-white"
                        }`}
                      >
                        {previewTab === key && (
                          <motion.span
                            layoutId="studioPreviewTab"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-white shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 min-h-[190px]">
                    {previewTab === "plan" && (
                      <motion.div
                        key="plan"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-3"
                      >
                        <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-white/10 p-3 text-xs leading-relaxed text-white/85">
                          Plan a December wedding for 450 guests in Raipur under ₹18L with a
                          heritage venue and stage production.
                        </div>
                        <div className="flex max-w-[96%] items-start gap-2.5 rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.06] p-3 text-xs leading-relaxed text-white/75">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#D4AF37] to-[#996515] text-ink shadow-sm">
                            <Sparkles className="h-4 w-4" />
                          </span>
                          <div>
                            <span className="mb-1.5 flex items-center gap-1.5 font-bold text-brand-goldBright">
                              <Sparkles className="h-3.5 w-3.5" /> Sample plan preview
                            </span>
                            Matching 3 heritage venues, 2 stage partners and a full budget split.
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {["3 venue matches", "Budget split ready", "Coordinator assigned"].map(
                            (chip) => (
                              <span
                                key={chip}
                                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold text-white/75"
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-300" />
                                {chip}
                              </span>
                            )
                          )}
                        </div>
                      </motion.div>
                    )}

                    {previewTab === "venues" && (
                      <motion.div
                        key="venues"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-2.5"
                      >
                        {(venues.length > 0
                          ? venues.slice(0, 2).map((v) => ({
                              name: v.name,
                              meta: `${v.fullCity} · ${v.capacityLabel}`,
                              price: v.tariff,
                              image: v.image,
                            }))
                          : [
                              {
                                name: "Heritage Palace",
                                meta: "Raipur · 500+ guests",
                                price: "From ₹2.4L",
                                image:
                                  "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=300&auto=format&fit=crop",
                              },
                              {
                                name: "Grand Convention Hall",
                                meta: "Raipur · 800+ guests",
                                price: "From ₹1.8L",
                                image:
                                  "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=300&auto=format&fit=crop",
                              },
                            ]
                        ).map((venue) => (
                          <div
                            key={venue.name}
                            className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-2.5"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={venue.image}
                              alt={venue.name}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src =
                                  "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=300&auto=format&fit=crop";
                              }}
                              className="h-12 w-14 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-white">{venue.name}</p>
                              <p className="mt-0.5 truncate text-[10px] text-white/55">{venue.meta}</p>
                            </div>
                            <span className="shrink-0 text-[11px] font-bold text-accent">{venue.price}</span>
                          </div>
                        ))}
                      </motion.div>
                    )}

                    {previewTab === "budget" && (
                      <motion.div
                        key="budget"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-3.5"
                      >
                        {[
                          { label: "Venue & hospitality", pct: 42, color: "bg-accent" },
                          { label: "Stage, sound & lights", pct: 26, color: "bg-brand-goldBright" },
                          { label: "Catering & decor", pct: 22, color: "bg-accent-magenta" },
                          { label: "Buffer & contingency", pct: 10, color: "bg-emerald-400" },
                        ].map((row, idx) => (
                          <div key={row.label}>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-white/70">
                              <span>{row.label}</span>
                              <span className="text-white">{row.pct}%</span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                              <motion.div
                                initial={{ width: "0%" }}
                                animate={{ width: `${row.pct}%` }}
                                transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                                className={`h-full rounded-full ${row.color}`}
                              />
                            </div>
                          </div>
                        ))}
                        <p className="pt-1 text-[10px] text-white/55">
                          4 flexible payment plans
                        </p>
                      </motion.div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Live stats strip with rolling counters */}
        <Reveal className="relative mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-3 rounded-[1.6rem] border border-ink/10 bg-white p-4 shadow-soft sm:gap-4 lg:grid-cols-4 lg:p-6">
            {[
              { node: <CountUpNumber value={counts.venues} fallback={statVenues} />, label: "Venues listed", icon: Building2 },
              { node: <CountUpNumber value={counts.vendors} fallback={statVendors} />, label: "Production partners", icon: Users },
              { node: <CountUpNumber value={counts.locations} fallback={statLocations} />, label: "Cities & regions", icon: MapPin },
              { node: "4 plans", label: "Flexible payment models", icon: ShieldCheck },
            ].map((stat) => (
              <div key={stat.label} className="flex items-center gap-3 rounded-xl p-2 sm:gap-4 sm:p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background text-accent-dark sm:h-12 sm:w-12">
                  <stat.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
                    {stat.node}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-textSecondary sm:text-xs">
                    {stat.label}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ================= PARTNERS ================= */}
      <section className="border-b border-ink/10 bg-surface py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-textMuted">
              Trusted by teams &amp; institutions
            </p>
            <p className="text-sm text-textSecondary">
              Campuses, brands and production teams we have worked with across India
            </p>
          </div>
          <div className="marquee-mask relative mt-7 overflow-hidden">
            <div className="flex w-max animate-marquee items-stretch gap-4 hover:[animation-play-state:paused]">
              {[...PARTNER_LOGOS, ...PARTNER_LOGOS].map((partner, index) => (
                <div
                  key={partner.name + index}
                  className="flex h-[88px] w-[156px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-borderLight bg-white px-3 py-2.5"
                  title={partner.name}
                >
                  {partner.src && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={partner.src}
                      alt={partner.name}
                      loading="eager"
                      className="max-h-9 max-w-[122px] object-contain mix-blend-multiply"
                    />
                  )}
                  <span className="max-w-full truncate text-[10px] font-bold uppercase tracking-wide text-textMuted">
                    {partner.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= WHY CHOOSE EVENTALOGY (OLD WAY VS US) ================= */}
      <WhyChooseEventalogy />

      {/* ================= LIVE ANIMATED PRODUCT REEL ================= */}
      <ProductMotionReel />

      <ToolWalkthroughStrip />

      {/* ================= VISUAL PLANNING CHARTS (DONUT + PAYMENT CURVE) ================= */}
      <EventVisuals />

      {/* ================= INTERACTIVE ROADMAP + SAMPLE OUTREACH ================= */}
      <PlanningRoadmap onOpenOutreach={() => setOutreachOpen(true)} />

      {/* ================= 30-SECOND BRIEF BUILDER ================= */}
      <QuickBriefBuilder />

      {/* ================= LIVE CATALOG ================= */}
      <section className="bg-background py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                Live marketplace
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
                Venues and partners you can plan with
              </h2>
              <p className="text-sm text-textSecondary sm:text-base">
                {counts.venues > 0 || counts.vendors > 0
                  ? `${counts.venues.toLocaleString("en-IN")} active venues and ${counts.vendors.toLocaleString("en-IN")} production partners listed right now.`
                  : "Real listings from the Eventalogy catalog — no placeholder inventory."}
              </p>
            </div>
            <Link
              href="/browse"
              className="inline-flex items-center gap-1.5 self-start rounded-full bg-ink px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-dark md:self-auto"
            >
              <span>Explore the full catalog</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {listingsLoading ? (
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="animate-pulse rounded-[1.4rem] border border-borderLight bg-white p-4"
                >
                  <div className="h-40 rounded-xl bg-surfaceElevated" />
                  <div className="mt-4 h-5 w-2/3 rounded bg-surfaceElevated" />
                  <div className="mt-2 h-4 w-1/2 rounded bg-surfaceElevated" />
                </div>
              ))}
            </div>
          ) : listingsError ? (
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-borderLight bg-white px-6 py-5 sm:flex-row">
              <p className="text-sm text-textSecondary">
                Live listings couldn&apos;t load right now — browse the full catalog to view venues
                and partners.
              </p>
              <Link
                href="/browse"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white transition hover:bg-accent-dark"
              >
                <span>Open catalog</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : venues.length === 0 && vendors.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-borderLight bg-white p-8 text-center">
              <p className="text-base font-semibold text-textPrimary">No listings published yet</p>
              <p className="mt-1 text-sm text-textSecondary">
                Start a plan in the studio and we&apos;ll match venues and partners as they join.
              </p>
              <Link
                href="/app"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Open the planning studio</span>
              </Link>
            </div>
          ) : (
            <FeaturedPartnersShowcase venues={venues} vendors={vendors} />
          )}
          <p className="mt-6 text-xs text-textMuted">
            Partner-provided details — confirm availability and final quotes before booking.
          </p>
        </div>
      </section>

      {/* ================= PAST WORK / TRACTION ================= */}
      <section className="relative overflow-hidden bg-ink py-16 text-white lg:py-24">
        <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-50" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 340px at 6% 18%, rgba(212,175,55,0.20) 0%, transparent 72%), radial-gradient(circle 340px at 94% 90%, rgba(197,155,39,0.16) 0%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                Experience
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
                Real events,
                <br />
                <span className="gradient-text">real experience.</span>
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
                From cricket league matchdays to comedy festivals and national summits — a few
                events our team has helped run on the ground.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <span className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white/80">
                Based in Raipur
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white/80">
                Working across India
              </span>
            </div>
          </div>

          <div className="mt-10 space-y-10">
            {/* Row 1: Organised fully by Eventalogy — moves LEFT */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-accent" />
                  <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                    Organised by Eventalogy
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-white/50">
                  End-to-end planning &amp; execution · hover to pause
                </span>
              </div>

              <div className="marquee-mask relative overflow-hidden">
                <div className="animate-ev-marquee-left flex w-max gap-5 hover:[animation-play-state:paused]">
                  {ORGANISED_TRACK.map((event, index) => (
                    <button
                      key={`org-${event.title}-${index}`}
                      type="button"
                      onClick={() => setSelectedEvent(event)}
                      className="card-lift group relative flex w-[300px] shrink-0 flex-col overflow-hidden rounded-[1.5rem] border border-accent/25 bg-white/[0.06] text-left transition hover:border-accent/70 sm:w-[360px]"
                    >
                      <div className="relative h-44 w-full overflow-hidden bg-ink-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={event.image}
                          alt={event.title}
                          loading="lazy"
                          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
                        <span className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-ink/85 text-brand-goldBright">
                          <event.icon className="h-4 w-4" />
                        </span>
                        <span className="absolute right-4 top-4 rounded-full border border-accent/40 bg-ink/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-accent">
                          Organised
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <h4 className="font-display text-base font-bold leading-snug tracking-tight text-white">
                          {event.title}
                        </h4>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/65">
                          {event.detail}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                          <div className="flex flex-wrap gap-1.5">
                            {event.tags.slice(0, 2).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-white/75"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent opacity-85 transition group-hover:opacity-100">
                            View scope <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Partnered / Operations & Production Support — moves RIGHT */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-white/50" />
                  <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-white/80">
                    Partnered With
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-white/50">
                  On-ground ops, gating &amp; production support · hover to pause
                </span>
              </div>

              <div className="marquee-mask relative overflow-hidden">
                <div className="animate-ev-marquee-right flex w-max gap-5 hover:[animation-play-state:paused]">
                  {PARTNERED_TRACK.map((event, index) => (
                    <button
                      key={`ptr-${event.title}-${index}`}
                      type="button"
                      onClick={() => setSelectedEvent(event)}
                      className="card-lift group relative flex w-[300px] shrink-0 flex-col overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.05] text-left transition hover:border-white/35 sm:w-[360px]"
                    >
                      <div className="relative h-44 w-full overflow-hidden bg-ink-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={event.image}
                          alt={event.title}
                          loading="lazy"
                          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
                        <span className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-ink/85 text-white/85">
                          <event.icon className="h-4 w-4" />
                        </span>
                        <span className="absolute right-4 top-4 rounded-full border border-white/20 bg-ink/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/85">
                          Partnered
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <h4 className="font-display text-base font-bold leading-snug tracking-tight text-white">
                          {event.title}
                        </h4>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/65">
                          {event.detail}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                          <div className="flex flex-wrap gap-1.5">
                            {event.tags.slice(0, 2).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-white/75"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent opacity-85 transition group-hover:opacity-100">
                            View scope <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <LiveEventReels />

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
            <p className="text-xs text-white/55">
              Weddings, corporate events, concerts, campus and government programmes.
            </p>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-accent transition hover:text-white"
            >
              See more past work <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================= JOIN AS A PARTNER STRIP ================= */}
      <section className="border-b border-ink/10 bg-surface py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
              For Venues &amp; Production Teams
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-textPrimary sm:text-2xl">
              Own a venue or event service?
            </h2>
            <p className="mt-1 max-w-xl text-sm text-textSecondary">
              List your business once and get real, ready-to-book requests from hosts in your city.
            </p>
          </div>
          <Link
            href="/partner"
            className="gradient-cta inline-flex shrink-0 items-center gap-2 self-start rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition lg:self-auto"
          >
            <span>Join as a Partner</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ================= TRUST FAQ ================= */}
      <TrustFaq />

      {/* ================= CLOSING CTA ================= */}
      <section className="bg-background py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[2.2rem] border border-ink/10 bg-white p-7 shadow-card sm:p-10 lg:p-14">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle 300px at 90% 8%, rgba(212,175,55,0.16) 0%, transparent 72%), radial-gradient(circle 280px at 14% 96%, rgba(197,155,39,0.12) 0%, transparent 72%)",
              }}
            />
            <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                  Ready when you are
                </p>
                <h2 className="font-display text-3xl font-extrabold tracking-[-0.04em] text-textPrimary sm:text-4xl lg:text-5xl">
                  Ready to plan your <span className="gradient-text">next event?</span>
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-textSecondary sm:text-base">
                  Answer a few quick questions and get a clear next step. You can sign in to the
                  planning studio whenever you are ready to save the plan.
                </p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row lg:flex-col">
                <Link
                  href="#quick-brief"
                  className="gradient-cta inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-white shadow-glow transition"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Start with a quick brief</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%27d%20like%20help%20planning%20an%20event."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-3.5 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  <span>Chat with the team</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Proof Modals */}
      <ProofModals open={proofModal} onClose={() => setProofModal(null)} />
      <OutreachInboxModal open={outreachOpen} onClose={() => setOutreachOpen(false)} />

      {/* Past-work Case-Study Scope Modal */}
      <AnimatePresence>
      {selectedEvent && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedEvent(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[1.8rem] border border-white/15 bg-ink text-white shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedEvent(null)}
              aria-label="Close case study"
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-ink/80 text-white backdrop-blur transition hover:border-accent hover:text-accent"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="relative h-60 w-full overflow-hidden sm:h-72">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedEvent.image}
                alt={selectedEvent.title}
                className="h-full w-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
              <div className="absolute bottom-5 left-6 right-6 flex flex-wrap gap-2">
                {selectedEvent.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-accent/40 bg-ink/75 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-goldBright backdrop-blur"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-6 sm:p-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
                Proven on ground
              </p>
              <h3 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {selectedEvent.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-white/75">{selectedEvent.detail}</p>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Eventalogy operations &amp; production scope
                </span>
                <Link
                  href={`/app?brief=${encodeURIComponent(`An event similar to ${selectedEvent.title}`)}`}
                  onClick={() => setSelectedEvent(null)}
                  className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold text-white"
                >
                  Plan a similar event <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
