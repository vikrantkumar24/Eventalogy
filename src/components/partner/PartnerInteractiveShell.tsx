"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  MessagesSquare,
  PackageCheck,
  PenTool,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Timer,
  Truck,
  UserCheck,
  Wallet,
  Wrench,
  X,
} from "lucide-react";

const PARTNER_APP_URL = "https://app.eventalogy.com";

const VENDOR_CATEGORIES = [
  { name: "Audio & DJ", note: "Line arrays, consoles, subwoofers & DJ crews" },
  { name: "Lighting & Truss", note: "Stage rigs, moving heads, ambient & DMX ops" },
  { name: "Catering & F&B", note: "Buffets, live counters, plated & bar services" },
  { name: "Decor & Mandap", note: "Florals, fabric draping, stages & mandaps" },
  { name: "Photography & Video", note: "Candid, drone, cinema & same-day edits" },
  { name: "Mehendi Artist", note: "Bridal & guest mehendi teams at scale" },
  { name: "Makeup & Bridal", note: "Bridal, family & backstage artist squads" },
  { name: "Stage & Power (DG)", note: "Platforms, barricades, silent DG & cabling" },
  { name: "Live Band & Anchor", note: "Bands, singers, emcees & folk performers" },
  { name: "Production & Fabrication", note: "Custom sets, LED walls, carpentry & rigging" },
];

const VENUE_CATEGORIES = [
  { name: "Marriage Lawn / Garden", note: "Open-air grounds with parking & gate access" },
  { name: "Banquet Hall", note: "Indoor AC halls with dining & pre-function bays" },
  { name: "Convention Centre", note: "Large-format plenaries, expos & breakouts" },
  { name: "Resort / Hotel", note: "Residential venues with rooms & multi-lawn blocks" },
  { name: "Heritage Palace", note: "Courtyards, fort lawns & destination buyouts" },
  { name: "Auditorium", note: "Seated amphitheatres, acoustics & backstage rooms" },
  { name: "Open Ground / Farm", note: "Concerts, sports meets & high-capacity festivals" },
  { name: "Rooftop / Terrace", note: "Intimate cocktails, sangeets & corporate mixers" },
];

const ONBOARDING_MILESTONES = [
  {
    step: "01",
    eta: "~2 min",
    icon: UserCheck,
    title: "Create your business profile",
    summary: "Set up your identity, city and contact person inside the Partner app.",
    body: "Add your business name, city, service areas, contact person and a short overview. Save and resume anytime — no details are collected on this website.",
    checklist: [
      "Business name & primary contact",
      "Operating city & travel radius",
      "Short business overview & portfolio link",
    ],
  },
  {
    step: "02",
    eta: "Track setup",
    icon: Layers,
    title: "Pick Vendor or Venue & categories",
    summary: "Match your track so client briefs and work orders land in the right inbox.",
    body: "Choose whether you operate as a Vendor (services & crews) or Venue (spaces & properties), then select your specialties so Studio matches only relevant jobs.",
    checklist: [
      "Dedicated Vendor or Venue track",
      "Multi-category support under one profile",
      "Track-specific CSV / XLSX template unlocked",
    ],
  },
  {
    step: "03",
    eta: "Verification",
    icon: ShieldCheck,
    title: "Upload business documents",
    summary: "Manual admin document review (DigiLocker coming soon).",
    body: "Upload clear photos or PDFs of your ID, GST/PAN (or not-applicable declaration), business registration and relevant licences for manual admin review. DigiLocker verification is shown as Coming Soon and is not live yet.",
    checklist: [
      "ID proof & business registration",
      "GST / PAN or not-applicable declaration",
      "Relevant licences (FSSAI, trade, fire NOC, etc.)",
    ],
  },
  {
    step: "04",
    eta: "Bulk or manual",
    icon: FileSpreadsheet,
    title: "Upload inventory & starting rates",
    summary: "Import items or spaces in bulk with CSV / XLSX, or add one by one.",
    body: "Download the Partner app template and upload capacities, dimensions, amenities, units and starting prices. You can keep updating rates and inventory while review is pending.",
    checklist: [
      "CSV / XLSX bulk upload supported",
      "Dimensions, seating capacity & unit pricing",
      "Multiple halls, lawns or packages per profile",
    ],
  },
  {
    step: "05",
    eta: "Admin check",
    icon: PackageCheck,
    title: "Submit for Eventalogy review",
    summary: "Our team verifies submitted documents, categories and pricing details.",
    body: "Every submission goes through a human admin check before going live. Target turnaround for a complete submission is 2 working weeks (as per VL-01).",
    checklist: [
      "Human admin document & business-name match",
      "Category & rate-card consistency check",
      "Clear feedback if any document needs re-upload",
    ],
  },
  {
    step: "06",
    eta: "Go live",
    icon: BadgeCheck,
    title: "Earn your verified badge",
    summary: "Appear in verified-only Studio suggestions & receive scoped work orders.",
    body: "Once approved, you appear inside verified-only Studio suggestions and receive structured enquiries and work orders. A verified badge means our admin team reviewed submitted documents — not a government certification or guarantee of bookings.",
    checklist: [
      "Listed in verified-only Studio suggestions",
      "Enquiry response SLA: 24 hours",
      "External work-order response SLA: 36 hours",
    ],
  },
];

const PRODUCTION_MILESTONES = [
  {
    step: "01",
    eta: "Client brief",
    icon: Sparkles,
    title: "AI brief captured",
    summary: "Structured brief with city, date, guest count, budget and must-haves.",
    body: "Clients share event details directly in Studio — replacing fragmented phone calls with clean, structured requirements you can quote quickly.",
    checklist: [
      "City, venue & event dates locked",
      "Headcount & category scope defined",
      "Budget band visible before quoting",
    ],
  },
  {
    step: "02",
    eta: "Space plan",
    icon: PenTool,
    title: "2D / 3D space plan",
    summary: "Editable 2D floorplan with optional 3D walkthrough before booking.",
    body: "Every space gets real dimensions, clearances, stage footprint, dining aisles, power zones and exit paths mapped visually before dispatch.",
    checklist: [
      "Stage & dining clearances checked",
      "DG, green room & entry/exit marked",
      "Shared directly with matched partners",
    ],
  },
  {
    step: "03",
    eta: "Quality gate",
    icon: ShieldCheck,
    title: "Admin scope check",
    summary: "Human team checks quantities, access rules and clearances.",
    body: "Before any work order reaches your inbox, Eventalogy ops confirms item counts, gate timings and venue restrictions so there are no surprises on site.",
    checklist: [
      "Equipment quantities sanity-checked",
      "Venue load-in rules verified",
      "Power & rigging needs flagged upfront",
    ],
  },
  {
    step: "04",
    eta: "Site schedule",
    icon: Truck,
    title: "Load-in & setup",
    summary: "Clear dock, setup, show and strike windows on every work order.",
    body: "Crews receive exact arrival slots, gate numbers and setup deadlines aligned to the approved venue schedule.",
    checklist: [
      "Load-in: 06:00 – 10:00 (illustrative)",
      "Setup: 10:00 – 15:00",
      "Show & Strike windows pre-confirmed",
    ],
  },
  {
    step: "05",
    eta: "Live ops",
    icon: CalendarDays,
    title: "Shared day sheet",
    summary: "One live run-of-show timeline across every partner crew.",
    body: "Coordinate cues in the shared event workspace and group chat with the client, planner and sibling vendors — zero scattered WhatsApp forwards.",
    checklist: [
      "Single source of truth for all crews",
      "Event group chat per confirmed booking",
      "Real-time cue & approval updates",
    ],
  },
  {
    step: "06",
    eta: "Completion",
    icon: ListChecks,
    title: "Pull sheets & payout",
    summary: "Truck-level pull sheets and 100% of your accepted quote.",
    body: "Execute crisply with item-level pull sheets. Eventalogy takes zero commission from partners — you receive 100% of your accepted quote (subject to refunds, chargebacks, adjustments or statutory deductions).",
    checklist: [
      "Category-wise truck & gear checklists",
      "Milestone payment schedule visible upfront",
      "0% vendor commission deducted",
    ],
  },
];

const WORK_ORDER_PHASES = [
  { phase: "Load-in", time: "06:00 – 10:00", note: "Dock & gate access", active: false },
  { phase: "Setup", time: "10:00 – 15:00", note: "Stage, seating & AV", active: false },
  { phase: "Show", time: "17:00 – 23:00", note: "Live event cues", active: true },
  { phase: "Strike", time: "23:00 – 01:00", note: "Teardown & handover", active: false },
];

const OFFERINGS = [
  {
    icon: Wallet,
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    title: "100% of accepted quote",
    body: "Zero commission deducted from partners — Eventalogy earns a planning fee from the client only (subject to refunds, chargebacks, adjustments or statutory deductions).",
  },
  {
    icon: BadgeCheck,
    accentBg: "bg-amber-50",
    accentText: "text-amber-700",
    title: "Verified badge",
    body: "Admin review of submitted documents places you in verified-only Studio suggestions. A verified badge is an admin check, not a government certification.",
  },
  {
    icon: Sparkles,
    accentBg: "bg-violet-50",
    accentText: "text-violet-700",
    title: "AI-scoped work orders",
    body: "Receive work orders with quantities, dimensions and site schedules — not vague phone calls.",
  },
  {
    icon: MessageSquare,
    accentBg: "bg-sky-50",
    accentText: "text-sky-700",
    title: "Structured enquiries",
    body: "Every brief arrives with city, date, guest count and budget band clearly laid out.",
  },
  {
    icon: MessagesSquare,
    accentBg: "bg-rose-50",
    accentText: "text-rose-700",
    title: "Event group chat",
    body: "Coordinate day-of cues directly with the client, planner and partner crews in one thread.",
  },
  {
    icon: CreditCard,
    accentBg: "bg-amber-50",
    accentText: "text-amber-700",
    title: "Milestone payment plans",
    body: "See the client's attached payment schedule before you accept any work order.",
  },
  {
    icon: LayoutDashboard,
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    title: "Dashboard & calendar",
    body: "Track enquiries, quotes, confirmed events and open dates for every hall or crew.",
  },
  {
    icon: FolderKanban,
    accentBg: "bg-sky-50",
    accentText: "text-sky-700",
    title: "Live event workspaces",
    body: "Shared workspace per confirmed event with plans, approvals and pull sheets.",
  },
];

const QUICK_CHIPS = ["Banquet Hall", "Catering & F&B", "Decor & Mandap", "Audio & DJ", "Marriage Lawn"];

const JUMP_TILES = [
  {
    id: "partner-tracks",
    label: "Vendors",
    sub: `${VENDOR_CATEGORIES.length} service tracks`,
    icon: Wrench,
    accentBg: "bg-amber-50",
    accentText: "text-amber-700",
    targetTrack: "vendors" as const,
  },
  {
    id: "partner-tracks",
    label: "Venues",
    sub: `${VENUE_CATEGORIES.length} space types`,
    icon: Building2,
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    targetTrack: "venues" as const,
  },
  {
    id: "onboarding-timeline",
    label: "Onboarding",
    sub: "6 milestones",
    icon: Timer,
    accentBg: "bg-sky-50",
    accentText: "text-sky-700",
    targetTimeline: "onboarding" as const,
  },
  {
    id: "partner-preview",
    label: "Work Orders",
    sub: "Live UI previews",
    icon: ClipboardList,
    accentBg: "bg-violet-50",
    accentText: "text-violet-700",
    targetPreview: "work-order" as const,
  },
  {
    id: "partner-benefits",
    label: "Benefits",
    sub: `${OFFERINGS.length} partner tools`,
    icon: BadgeCheck,
    accentBg: "bg-rose-50",
    accentText: "text-rose-700",
  },
];

function DemoPlanSvg() {
  return (
    <svg
      viewBox="0 0 640 360"
      role="img"
      aria-label="Sample 2D floor plan demo showing stage, dining tables, dance floor, buffet and exits"
      className="h-auto w-full rounded-xl"
    >
      <defs>
        <pattern id="partnerDemoGrid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="640" height="360" rx="16" fill="#0D0E12" />
      <rect x="40" y="34" width="560" height="292" fill="#141518" stroke="#D4AF37" strokeWidth="1.5" />
      <rect x="40" y="34" width="560" height="292" fill="url(#partnerDemoGrid)" />
      <rect x="220" y="46" width="200" height="46" rx="4" fill="rgba(139,92,246,0.32)" stroke="#A78BFA" strokeWidth="1.4" />
      <text x="320" y="73" textAnchor="middle" fontSize="11" fontWeight="700" fill="#EDE9FE">
        STAGE 10 × 4 m
      </text>
      <text x="320" y="104" textAnchor="middle" fontSize="8" fill="#93C5FD">
        STAGE CLEARANCE 1.5 m
      </text>
      <rect x="248" y="120" width="144" height="72" rx="4" fill="rgba(212,175,55,0.16)" stroke="#F5D77A" strokeDasharray="5 3" />
      <text x="320" y="160" textAnchor="middle" fontSize="10" fill="#F5D77A">
        DANCE FLOOR
      </text>
      {[
        [96, 128],
        [96, 190],
        [96, 252],
        [168, 252],
        [544, 128],
        [544, 190],
        [544, 252],
        [472, 252],
        [442, 150],
        [198, 150],
      ].map(([cx, cy], index) => (
        <g key={index}>
          <circle cx={cx} cy={cy} r="20" fill="rgba(212,175,55,0.22)" stroke="#D4AF37" strokeWidth="1.2" />
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            return (
              <circle
                key={i}
                cx={cx + Math.cos(angle) * 26}
                cy={cy + Math.sin(angle) * 26}
                r="3"
                fill="#F5D77A"
                opacity="0.75"
              />
            );
          })}
        </g>
      ))}
      <rect x="220" y="298" width="92" height="18" rx="3" fill="rgba(212,175,55,0.25)" stroke="#F5D77A" />
      <text x="266" y="311" textAnchor="middle" fontSize="8.5" fill="#FBF3DE">
        BUFFET · 2.4 m
      </text>
      <rect x="342" y="298" width="76" height="18" rx="3" fill="rgba(212,175,55,0.25)" stroke="#F5D77A" />
      <text x="380" y="311" textAnchor="middle" fontSize="8.5" fill="#FBF3DE">
        BAR
      </text>
      <rect x="320" y="196" width="92" height="102" fill="rgba(96,165,250,0.08)" stroke="#60A5FA" strokeDasharray="4 3" />
      <text x="366" y="250" textAnchor="middle" fontSize="8.5" fill="#93C5FD" transform="rotate(-90 366 250)">
        MAIN AISLE 2.0 m
      </text>
      <rect x="40" y="160" width="20" height="44" fill="rgba(52,211,153,0.2)" stroke="#34D399" />
      <text x="30" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#6EE7B7" transform="rotate(-90 30 186)">
        EXIT
      </text>
      <rect x="580" y="160" width="20" height="44" fill="rgba(52,211,153,0.2)" stroke="#34D399" />
      <text x="612" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#6EE7B7" transform="rotate(90 612 186)">
        EXIT
      </text>
      <rect x="56" y="52" width="48" height="24" rx="3" fill="rgba(52,211,153,0.22)" stroke="#34D399" />
      <text x="80" y="67" textAnchor="middle" fontSize="7.5" fill="#A7F3D0">
        GEN 40 kVA
      </text>
      <rect x="520" y="50" width="62" height="38" rx="3" fill="rgba(244,114,182,0.18)" stroke="#F472B6" />
      <text x="551" y="73" textAnchor="middle" fontSize="8" fill="#FBCFE8">
        GREEN ROOM
      </text>
      <text x="321" y="346" textAnchor="middle" fontSize="8.5" fill="rgba(255,255,255,0.45)">
        DEMO WORK ORDER PLAN · 28 × 18 m · 180 guests · Illustrative only
      </text>
    </svg>
  );
}

export default function PartnerInteractiveShell() {
  const [query, setQuery] = useState("");
  const [trackTab, setTrackTab] = useState<"all" | "vendors" | "venues">("all");
  const [timelineTab, setTimelineTab] = useState<"onboarding" | "production">("onboarding");
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [previewTab, setPreviewTab] = useState<"enquiry" | "work-order" | "calendar">("work-order");

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = [
      {
        id: "vendors" as const,
        label: "Vendors · Event services & crews",
        note: "List crews, equipment, menus and packages with starting prices. Bulk CSV / XLSX import supported.",
        icon: Wrench,
        accentBg: "bg-amber-50",
        accentText: "text-amber-700",
        items: VENDOR_CATEGORIES,
      },
      {
        id: "venues" as const,
        label: "Venues · Spaces & properties",
        note: "List multiple halls, lawns and rooms under one profile with capacities, dimensions and starting rent.",
        icon: Building2,
        accentBg: "bg-emerald-50",
        accentText: "text-emerald-700",
        items: VENUE_CATEGORIES,
      },
    ];
    return groups
      .filter((g) => trackTab === "all" || g.id === trackTab)
      .map((g) => ({
        ...g,
        items: q
          ? g.items.filter(
              (item) =>
                item.name.toLowerCase().includes(q) || item.note.toLowerCase().includes(q)
            )
          : g.items,
      }))
      .filter((g) => g.items.length > 0);
  }, [query, trackTab]);

  const matchCount = filteredGroups.reduce((sum, g) => sum + g.items.length, 0);
  const activeMilestones =
    timelineTab === "onboarding" ? ONBOARDING_MILESTONES : PRODUCTION_MILESTONES;
  const activeMilestone = activeMilestones[activeStepIdx] ?? activeMilestones[0];

  const handleJump = (tile: (typeof JUMP_TILES)[number]) => {
    if (tile.targetTrack) {
      setTrackTab(tile.targetTrack);
      setQuery("");
    }
    if (tile.targetTimeline) {
      setTimelineTab(tile.targetTimeline);
      setActiveStepIdx(0);
    }
    if (tile.targetPreview) {
      setPreviewTab(tile.targetPreview);
    }
    document.getElementById(tile.id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      {/* ── 1. GOOGLE-STYLE CENTERED HERO + OMNIBOX + 5 SELECTOR TILES ─────── */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-surface pb-12 pt-14 sm:pb-16 sm:pt-20 lg:pb-20 lg:pt-24">
        <div className="pointer-events-none absolute inset-0 tech-grid-light" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 420px at 50% 0%, rgba(212,175,55,0.16) 0%, transparent 68%)",
          }}
        />
        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p className="inline-flex items-center gap-2 font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
            <Store className="h-3.5 w-3.5" />
            <span>Partner Network · ₹0 Listing · ₹0 Commission</span>
          </p>

          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-textPrimary sm:text-5xl lg:text-[3.6rem]">
            Grow your venue or crew with{" "}
            <span className="gradient-text">zero commission.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl font-outfit text-sm leading-relaxed text-textSecondary sm:text-base">
            Get verified, receive AI-scoped work orders with real dimensions and schedules, and
            keep 100% of your accepted quote. Eventalogy earns a planning fee from the client only.
          </p>

          {/* Primary Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href={PARTNER_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="gradient-cta inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-outfit text-sm font-bold text-white shadow-glow transition"
            >
              <span>Register in Partner app</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href={PARTNER_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-3 font-outfit text-sm font-bold text-textPrimary transition hover:border-accent"
            >
              Partner login
            </a>
            <a
              href="#onboarding-timeline"
              className="px-2 font-outfit text-xs font-bold text-textSecondary underline underline-offset-4 transition hover:text-accent-dark"
            >
              See 6-step timeline ↓
            </a>
          </div>

          {/* Centered Google-style Omnibox */}
          <div className="mx-auto mt-8 max-w-2xl">
            <div className="relative flex items-center rounded-full border border-ink/15 bg-white p-1.5 shadow-[0_12px_36px_-18px_rgba(20,21,24,0.28)] transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
              <Search className="ml-4 h-5 w-5 shrink-0 text-textMuted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (trackTab !== "all" && e.target.value.trim()) setTrackTab("all");
                }}
                aria-label="Search vendor and venue partner categories"
                placeholder="What do you run? Search DJ, Banquet Hall, Catering, Lawn..."
                className="w-full bg-transparent px-3.5 py-2.5 font-outfit text-sm text-textPrimary placeholder:text-textMuted focus:outline-none sm:text-base"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="mr-1 rounded-full p-2 text-textMuted hover:bg-background hover:text-textPrimary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <a
                href="#partner-tracks"
                className="gradient-cta shrink-0 rounded-full px-5 py-2.5 font-outfit text-xs font-bold text-white transition sm:text-sm"
              >
                Explore
              </a>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="font-outfit text-[11px] font-semibold text-textMuted">Popular:</span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setQuery(chip);
                    setTrackTab("all");
                    document
                      .getElementById("partner-tracks")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="rounded-full border border-ink/12 bg-background px-3 py-1 font-outfit text-[11px] font-semibold text-textSecondary transition hover:border-accent hover:bg-white hover:text-textPrimary"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* 5 Google Workspace–style Color-Coded Selector Tiles */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {JUMP_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => handleJump(tile)}
                  className="group flex flex-col items-start gap-2.5 rounded-2xl border border-ink/10 bg-white p-4 text-left transition hover:border-accent/60 hover:shadow-soft"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${tile.accentBg} ${tile.accentText}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-textPrimary">{tile.label}</p>
                    <p className="font-outfit text-[11px] text-textMuted">{tile.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quiet Legal/Compliance Strip */}
          <p className="mx-auto mt-7 flex max-w-2xl flex-wrap items-center justify-center gap-1.5 font-outfit text-[11.5px] text-textMuted">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent-dark" />
            <span>
              All onboarding, document review and inventory upload happen in{" "}
              <strong className="font-semibold text-textPrimary">app.eventalogy.com</strong>.
              This page collects no details. By registering you agree to our{" "}
              <Link
                href="/partner-terms"
                className="font-semibold text-accent-dark underline underline-offset-2 hover:text-textPrimary"
              >
                Partner Terms
              </Link>
              .
            </span>
          </p>
        </div>
      </section>

      {/* ── 2. CLEAN GOOGLE DIRECTORY: VENDORS & VENUES TRACKS ─────────────── */}
      <section
        id="partner-tracks"
        className="scroll-mt-20 border-b border-ink/10 bg-background py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-ink/10 sm:flex-row sm:items-end">
            <div
              role="tablist"
              aria-label="Filter partner tracks"
              className="flex flex-nowrap items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {[
                { id: "all" as const, label: "All Tracks", count: VENDOR_CATEGORIES.length + VENUE_CATEGORIES.length },
                { id: "vendors" as const, label: "Vendors", count: VENDOR_CATEGORIES.length },
                { id: "venues" as const, label: "Venues", count: VENUE_CATEGORIES.length },
              ].map((tab) => {
                const selected = trackTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTrackTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 pb-3 font-outfit text-xs font-bold transition sm:text-sm ${
                      selected
                        ? "border-accent-dark text-textPrimary"
                        : "border-transparent text-textMuted hover:text-textPrimary"
                    }`}
                  >
                    {tab.label}
                    <span className="ml-1.5 font-mono text-[11px] opacity-70">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            {query && (
              <p className="pb-2.5 font-outfit text-xs font-medium text-textMuted">
                {matchCount} match{matchCount === 1 ? "" : "es"} for &ldquo;{query}&rdquo;
              </p>
            )}
          </div>

          {filteredGroups.length === 0 ? (
            <div className="py-14 text-center">
              <p className="font-display text-lg font-bold text-textPrimary">
                Don&apos;t see &ldquo;{query}&rdquo; listed?
              </p>
              <p className="mt-1 font-outfit text-sm text-textSecondary">
                You can add custom categories and inventory inside the Partner app.
              </p>
              <a
                href={PARTNER_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="gradient-cta mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 font-outfit text-xs font-bold text-white"
              >
                <span>Open Partner app</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <div className="divide-y divide-ink/10 pt-2">
              {filteredGroups.map((group) => {
                const Icon = group.icon;
                return (
                  <div key={group.id} className="py-8">
                    <div className="mb-4 flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${group.accentBg} ${group.accentText}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-extrabold tracking-tight text-textPrimary">
                          {group.label}
                        </h2>
                        <p className="font-outfit text-xs text-textSecondary">{group.note}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                      {group.items.map((item) => (
                        <a
                          key={item.name}
                          href={PARTNER_APP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start justify-between gap-3 border-b border-ink/[0.08] py-3.5 transition-colors hover:border-accent"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-outfit text-[13.5px] font-semibold text-textPrimary transition group-hover:text-accent-dark">
                              {item.name}
                            </p>
                            <p className="mt-0.5 truncate font-outfit text-[11.5px] text-textMuted">
                              {item.note}
                            </p>
                          </div>
                          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-textMuted opacity-50 transition group-hover:translate-x-0.5 group-hover:text-accent-dark group-hover:opacity-100" />
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ── 3. INTERACTIVE MILESTONE TIMELINE (LIGHT GOOGLE PRODUCT STYLE) ─── */}
      <section
        id="onboarding-timeline"
        className="scroll-mt-20 border-b border-ink/10 bg-surface py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-ink/10 pb-6 md:flex-row md:items-end">
            <div>
              <p className="font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
                Milestone timeline
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
                Every step, completely transparent
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Choose timeline workflow"
                className="inline-flex rounded-full border border-ink/10 bg-background p-1"
              >
                {[
                  { id: "onboarding" as const, label: "Onboarding (01 → 06)" },
                  { id: "production" as const, label: "Event Day (01 → 06)" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={timelineTab === tab.id}
                    onClick={() => {
                      setTimelineTab(tab.id);
                      setActiveStepIdx(0);
                    }}
                    className={`rounded-full px-4 py-1.5 font-outfit text-xs font-bold transition ${
                      timelineTab === tab.id
                        ? "bg-white text-textPrimary shadow-sm"
                        : "text-textMuted hover:text-textPrimary"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-[#FFF8E7] px-3 py-1.5 font-outfit text-[11px] font-bold text-accent-dark">
                <Timer className="h-3.5 w-3.5" />
                {timelineTab === "onboarding" ? "Target: 2 wks (VL-01)" : "24h / 36h SLAs"}
              </span>
            </div>
          </div>

          {/* Clickable 6-step Horizontal Milestone Stepper */}
          <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {activeMilestones.map((m, idx) => {
              const Icon = m.icon;
              const isActive = idx === activeStepIdx;
              const isPast = idx < activeStepIdx;
              return (
                <button
                  key={`${timelineTab}-${m.step}`}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`group relative flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${
                    isActive
                      ? "border-accent bg-[#FFF8E7] shadow-sm"
                      : isPast
                        ? "border-emerald-200 bg-emerald-50/50 hover:border-emerald-300"
                        : "border-ink/10 bg-white hover:border-accent/40"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        isActive
                          ? "text-accent-dark"
                          : isPast
                            ? "text-emerald-700"
                            : "text-textMuted"
                      }`}
                    >
                      {m.step}
                    </span>
                    <Icon
                      className={`h-4 w-4 ${
                        isActive
                          ? "text-accent-dark"
                          : isPast
                            ? "text-emerald-600"
                            : "text-textMuted"
                      }`}
                    />
                  </div>
                  <p className="font-display text-xs font-bold leading-snug text-textPrimary">
                    {m.title}
                  </p>
                  <span className="font-outfit text-[10.5px] font-medium text-textMuted">
                    {m.eta}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Progress bar rail */}
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-emerald-500"
              initial={false}
              animate={{ width: `${((activeStepIdx + 1) / activeMilestones.length) * 100}%` }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            />
          </div>

          {/* Focused Active Milestone Detail Card */}
          <div className="mt-6 rounded-3xl border border-ink/10 bg-background p-6 sm:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${timelineTab}-${activeMilestone.step}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="grid items-start gap-8 lg:grid-cols-[1.25fr_0.75fr]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 font-mono text-[11px] font-bold text-accent-dark shadow-sm">
                      MILESTONE {activeMilestone.step} OF 06
                    </span>
                    <span className="rounded-full border border-ink/10 bg-white px-3 py-1 font-outfit text-[11px] font-semibold text-textSecondary">
                      {activeMilestone.eta}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
                    {activeMilestone.title}
                  </h3>
                  <p className="mt-2 font-outfit text-sm leading-relaxed text-textSecondary sm:text-base">
                    {activeMilestone.body}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {activeStepIdx > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveStepIdx(activeStepIdx - 1)}
                        className="rounded-full border border-ink/15 bg-white px-4 py-2 font-outfit text-xs font-bold text-textPrimary transition hover:border-accent"
                      >
                        ← Previous step
                      </button>
                    )}
                    {activeStepIdx < activeMilestones.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setActiveStepIdx(activeStepIdx + 1)}
                        className="gradient-cta rounded-full px-5 py-2 font-outfit text-xs font-bold text-white transition"
                      >
                        Next milestone →
                      </button>
                    ) : (
                      <a
                        href={PARTNER_APP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 font-outfit text-xs font-bold text-white"
                      >
                        <span>Start in Partner app</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-ink/10 bg-white p-5">
                  <p className="font-outfit text-[11px] font-bold uppercase tracking-[0.16em] text-textMuted">
                    What happens in this step
                  </p>
                  <ul className="mt-3.5 space-y-2.5">
                    {activeMilestone.checklist.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 font-outfit text-xs leading-relaxed text-textPrimary sm:text-[13px]"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Honest SLA strip */}
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-outfit text-xs text-textSecondary">
            {[
              "Manual admin document review (DigiLocker coming soon)",
              "Upload ID, GST/PAN, licences and portfolio",
              "CSV / XLSX or in-app inventory",
              "Enquiry SLA: 24h · Work order SLA: 36h",
            ].map((text) => (
              <span key={text} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {text}
              </span>
            ))}
          </div>

          {/* Work-order 4-phase day schedule */}
          <div className="mt-10 rounded-3xl border border-ink/10 bg-background p-5 sm:p-6">
            <p className="inline-flex items-center gap-2 font-outfit text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
              <ClipboardList className="h-3.5 w-3.5" /> Example work-order day schedule
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {WORK_ORDER_PHASES.map((slot) => (
                <div key={slot.phase} className="relative pt-4">
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-[3px] rounded-full ${
                      slot.active ? "bg-accent" : "bg-ink/15"
                    }`}
                  />
                  <p className="font-display text-sm font-extrabold text-textPrimary">
                    {slot.phase}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-accent-dark">{slot.time}</p>
                  <p className="mt-0.5 font-outfit text-[11px] text-textMuted">{slot.note}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 font-outfit text-[11px] text-textMuted">
              Illustrative times — actual windows come from the approved venue access schedule.
            </p>
          </div>
        </div>
      </section>

      {/* ── 4. INTERACTIVE PARTNER APP SHOWCASE (GOOGLE PRODUCT TABS) ──────── */}
      <section
        id="partner-preview"
        className="scroll-mt-20 border-b border-ink/10 bg-background py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-ink/10 sm:flex-row sm:items-end">
            <div>
              <p className="font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
                Inside the Partner app
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
                Built to cut out phone-tag
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Preview partner app screens"
              className="flex flex-nowrap items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {[
                { id: "work-order" as const, label: "Scoped work order" },
                { id: "enquiry" as const, label: "Enquiry inbox" },
                { id: "calendar" as const, label: "Verified calendar" },
              ].map((tab) => {
                const selected = previewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setPreviewTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 pb-3 font-outfit text-xs font-bold transition sm:text-sm ${
                      selected
                        ? "border-accent-dark text-textPrimary"
                        : "border-transparent text-textMuted hover:text-textPrimary"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8 rounded-[2rem] border border-ink/10 bg-white p-5 shadow-soft sm:p-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="font-outfit text-xs font-semibold text-textMuted">
                {previewTab === "work-order"
                  ? "WO-2041 · Open-ground Reception · Real dimensions & pull sheet"
                  : previewTab === "enquiry"
                    ? "New client brief · City, date, guest count & budget band upfront"
                    : "February 2027 · Availability calendar for every hall or crew"}
              </p>
              <span className="rounded-full border border-ink/15 bg-background px-3 py-1 font-outfit text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
                Illustrative UI mockup
              </span>
            </div>

            <AnimatePresence mode="wait">
              {previewTab === "work-order" && (
                <motion.div
                  key="work-order"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="grid items-center gap-6 lg:grid-cols-[1.25fr_0.75fr]"
                >
                  <div className="rounded-2xl bg-ink p-3 sm:p-4">
                    <DemoPlanSvg />
                  </div>
                  <div className="space-y-4">
                    <div>
                      <span className="rounded-full bg-[#FFF8E7] px-2.5 py-0.5 font-mono text-[10px] font-bold text-accent-dark">
                        WO-2041 · Respond within 36h
                      </span>
                      <h3 className="mt-2 font-display text-xl font-extrabold text-textPrimary">
                        Equipment pull sheet
                      </h3>
                    </div>
                    <div className="divide-y divide-ink/10 font-outfit text-sm">
                      {[
                        ["Stage & truss", "1 set"],
                        ["Round tables", "24"],
                        ["Chiavari chairs", "240"],
                        ["Line array + mics", "1 rig"],
                        ["Silent DG backup", "40 kVA"],
                      ].map(([item, qty]) => (
                        <div key={item} className="flex items-center justify-between py-2.5">
                          <span className="text-textSecondary">{item}</span>
                          <span className="font-mono text-xs font-bold text-textPrimary">
                            {qty}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-center font-outfit text-xs font-bold text-emerald-700">
                      Payout: 100% of accepted quote (0% commission)
                    </p>
                  </div>
                </motion.div>
              )}

              {previewTab === "enquiry" && (
                <motion.div
                  key="enquiry"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="grid items-center gap-8 lg:grid-cols-2"
                >
                  <div className="space-y-3">
                    <span className="rounded-full bg-emerald-50 px-3 py-1 font-outfit text-[11px] font-bold text-emerald-700">
                      Structured brief · Reply within 24h
                    </span>
                    <h3 className="font-display text-2xl font-extrabold text-textPrimary">
                      Quote real briefs — not vague calls
                    </h3>
                    <p className="font-outfit text-sm leading-relaxed text-textSecondary">
                      Every enquiry in the Partner app arrives with verified city, event date,
                      estimated headcount, budget band and required categories so you can quote or
                      pass in seconds.
                    </p>
                    <ul className="space-y-2 pt-2 font-outfit text-xs text-textPrimary sm:text-[13px]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Event date &amp; city confirmed
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Milestone payment schedule attached
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Direct event group chat after confirmation
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-3xl border border-ink/10 bg-background p-6">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-outfit text-[10px] font-bold text-emerald-700">
                        New enquiry
                      </span>
                      <span className="font-outfit text-[10px] text-textMuted">Reply within 24h</span>
                    </div>
                    <p className="mt-3 font-display text-lg font-extrabold text-textPrimary">
                      Ananya &amp; Rohan · Reception
                    </p>
                    <div className="mt-4 space-y-2.5 font-outfit text-xs text-textSecondary sm:text-sm">
                      {[
                        ["City", "Jaipur"],
                        ["Date", "14 Feb 2027"],
                        ["Guests", "220"],
                        ["Budget", "₹8.5L – ₹12L"],
                        ["Scope", "Decor · Lighting"],
                      ].map(([k, v]) => (
                        <p key={k} className="flex justify-between border-b border-ink/[0.08] pb-2">
                          <span>{k}</span>
                          <strong className="text-textPrimary">{v}</strong>
                        </p>
                      ))}
                    </div>
                    <div className="mt-5 flex gap-2.5">
                      <span className="gradient-cta flex-1 rounded-full py-2.5 text-center font-outfit text-xs font-bold text-white">
                        Send quote
                      </span>
                      <span className="rounded-full border border-ink/15 bg-white px-4 py-2.5 font-outfit text-xs font-semibold text-textSecondary">
                        Decline
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}

              {previewTab === "calendar" && (
                <motion.div
                  key="calendar"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="grid items-center gap-8 lg:grid-cols-2"
                >
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-outfit text-[11px] font-bold text-emerald-700">
                      <BadgeCheck className="h-3.5 w-3.5" /> Admin reviewed
                    </span>
                    <h3 className="font-display text-2xl font-extrabold text-textPrimary">
                      One live calendar across every hall or crew
                    </h3>
                    <p className="font-outfit text-sm leading-relaxed text-textSecondary">
                      Track confirmed bookings, soft holds and open dates from a single dashboard —
                      no double-booking spreadsheets.
                    </p>
                    <p className="font-outfit text-xs text-textMuted">
                      Verified badge confirms admin review of submitted business documents at
                      review time; it is not a government certificate or guarantee of quality or
                      safety.
                    </p>
                  </div>

                  <div className="rounded-3xl border border-ink/10 bg-background p-6">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-outfit text-[10px] font-bold text-emerald-700">
                        <BadgeCheck className="h-3 w-3" /> Verified partner
                      </span>
                      <span className="font-outfit text-[10px] text-textMuted">Admin reviewed</span>
                    </div>
                    <p className="mt-3 font-display text-lg font-extrabold text-textPrimary">
                      February 2027
                    </p>
                    <div className="mt-4 grid grid-cols-7 gap-1.5 text-center font-outfit text-[10px] text-textMuted">
                      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                        <span key={`${d}-${i}`}>{d}</span>
                      ))}
                      {Array.from({ length: 28 }).map((_, i) => {
                        const day = i + 1;
                        const booked = [6, 14, 15, 21].includes(day);
                        const hold = [7, 22].includes(day);
                        return (
                          <span
                            key={day}
                            className={`rounded-lg py-1.5 font-outfit text-xs font-bold ${
                              booked
                                ? "bg-ink text-white"
                                : hold
                                  ? "border border-accent bg-[#FFF8E7] text-accent-dark"
                                  : "bg-white text-textMuted"
                            }`}
                          >
                            {day}
                          </span>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex items-center gap-5 font-outfit text-[11px] font-semibold text-textSecondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-ink" /> Booked
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm border border-accent bg-[#FFF8E7]" />{" "}
                        On hold
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* ── 5. CLEAN BENEFITS GRID (MATCHING GOOGLE WORKSPACE CALM) ────────── */}
      <section
        id="partner-benefits"
        className="scroll-mt-20 border-b border-ink/10 bg-surface py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <p className="font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
              What you get
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              Tools built for real event operations
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-8 border-y border-ink/10 py-10 sm:grid-cols-2 lg:grid-cols-4">
            {OFFERINGS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.accentBg} ${item.accentText}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="font-display text-sm font-extrabold text-textPrimary">
                    {item.title}
                  </h3>
                  <p className="font-outfit text-xs leading-relaxed text-textSecondary">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>

          {/* 3-stat calm summary bar */}
          <div className="mt-8 grid grid-cols-3 gap-4 rounded-3xl border border-ink/10 bg-background p-5 text-center sm:p-6">
            {[
              ["₹0", "Listing fee"],
              ["₹0", "Signup fee"],
              ["100%", "Of accepted quote*"],
            ].map(([val, label]) => (
              <div key={label}>
                <p className="font-display text-2xl font-extrabold text-textPrimary sm:text-3xl">
                  {val}
                </p>
                <p className="mt-0.5 font-outfit text-[11px] font-semibold text-textMuted sm:text-xs">
                  {label}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-center font-outfit text-[11px] text-textMuted">
            *Subject to refunds, chargebacks, adjustments or statutory deductions as set out in our{" "}
            <Link
              href="/partner-terms"
              className="font-semibold text-accent-dark underline underline-offset-2 hover:text-textPrimary"
            >
              Partner Terms
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
