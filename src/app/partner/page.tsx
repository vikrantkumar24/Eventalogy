import type { Metadata } from "next";
import Link from "next/link";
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
  ShieldCheck,
  Sparkles,
  Store,
  Timer,
  Truck,
  UserCheck,
  Wallet,
  Wrench,
  Zap,
} from "lucide-react";
import { VenueFaq, VendorFaq } from "@/components/partner/PartnerFaq";

const PARTNER_APP_URL = "https://app.eventalogy.com";

export const metadata: Metadata = {
  title: "Partner with Eventalogy | Grow Your Venue or Event Business",
  description:
    "Eventalogy partners get zero listing fee, zero signup fee and keep 100% of their accepted quote. Onboard in the Partner app with manual admin document verification (DigiLocker coming soon) and CSV/XLSX inventory upload.",
  keywords: [
    "Eventalogy partner",
    "event vendor onboarding",
    "venue listing India",
    "wedding venue partner",
    "event planner vendor network",
    "partner document verification",
  ],
  alternates: { canonical: "/partner" },
  openGraph: {
    title: "Partner with Eventalogy | Venues & Event Vendors",
    description:
      "Get verified, receive AI-scoped work orders and keep 100% of your accepted quote. No listing fee, no signup fee, no vendor commission. Register in the Eventalogy Partner app.",
    url: "https://eventalogy.com/partner",
    siteName: "Eventalogy",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Partner with Eventalogy | Venues & Event Vendors",
    description:
      "Zero listing fee, zero signup fee, 100% of accepted quote to vendors. Onboard in the Eventalogy Partner app.",
  },
};

const REGISTER_MILESTONES = [
  {
    step: "01",
    eta: "~2 min",
    icon: UserCheck,
    title: "Create your business profile",
    body: "Add your business name, city, service areas, contact person and a short overview inside the Partner app.",
  },
  {
    step: "02",
    eta: "Track setup",
    icon: Layers,
    title: "Pick Vendor or Venue & categories",
    body: "Select your track (catering, decor, lighting, DJ, banquet hall, lawn, etc.) so briefs match accurately.",
  },
  {
    step: "03",
    eta: "Verification",
    icon: ShieldCheck,
    title: "Upload business documents",
    body: "Upload ID, GST/PAN, business registration and licences for manual admin review. DigiLocker verification is coming soon.",
  },
  {
    step: "04",
    eta: "Bulk or manual",
    icon: FileSpreadsheet,
    title: "Upload inventory & starting rates",
    body: "Import items or spaces using CSV/XLSX, or add them one by one with dimensions, capacity and starting prices.",
  },
  {
    step: "05",
    eta: "Admin check",
    icon: PackageCheck,
    title: "Submit for Eventalogy review",
    body: "Our team verifies documents, categories and pricing details before publishing your listing live.",
  },
  {
    step: "06",
    eta: "Go live",
    icon: BadgeCheck,
    title: "Earn your verified badge",
    body: "Appear in verified-only Studio suggestions and receive structured enquiries and scoped work orders.",
  },
];

const PRODUCTION_MILESTONES = [
  {
    step: "01",
    icon: Sparkles,
    title: "AI brief captured",
    body: "Client shares event type, date, city, guests, budget, venue and must-haves in Studio.",
  },
  {
    step: "02",
    icon: PenTool,
    title: "2D / 3D space plan",
    body: "Studio generates editable 2D layouts with optional 3D walkthrough before anything is booked.",
  },
  {
    step: "03",
    icon: ShieldCheck,
    title: "Admin scope check",
    body: "Our team verifies quantities, venue clearances and access rules before dispatching work orders.",
  },
  {
    step: "04",
    icon: Truck,
    title: "Load-in & setup",
    body: "Every work order arrives with clear load-in, setup, show and strike windows.",
  },
  {
    step: "05",
    icon: CalendarDays,
    title: "Shared day sheet",
    body: "One live timeline for every crew: arrival, setup deadlines, show calls and strike.",
  },
  {
    step: "06",
    icon: ListChecks,
    title: "Pull sheets & payout",
    body: "Item-level truck/category lists keep execution crisp; 100% of your accepted quote pays out.",
  },
];

const OFFERINGS = [
  {
    icon: Wallet,
    title: "100% of accepted quote",
    body: "Zero commission deducted from partners — Eventalogy earns a planning fee from the client only (subject to refunds, chargebacks, adjustments or statutory deductions).",
  },
  {
    icon: BadgeCheck,
    title: "Verified badge",
    body: "Admin review of your submitted documents places you in verified-only Studio suggestions. A verified badge is an admin check, not a government certification.",
  },
  {
    icon: Sparkles,
    title: "AI-scoped work orders",
    body: "Receive work orders with quantities, dimensions and site schedules — not vague calls.",
  },
  {
    icon: MessageSquare,
    title: "Structured enquiries",
    body: "Every brief arrives with city, date, guest count and budget clearly laid out.",
  },
  {
    icon: MessagesSquare,
    title: "Event group chat",
    body: "Coordinate day-of cues directly with the client, planner and partner crews in one thread.",
  },
  {
    icon: CreditCard,
    title: "Milestone payment plans",
    body: "See the client's attached payment schedule before you accept any work order.",
  },
  {
    icon: LayoutDashboard,
    title: "Dashboard & calendar",
    body: "Track enquiries, quotes, confirmed events and open dates for every hall or crew.",
  },
  {
    icon: FolderKanban,
    title: "Live event workspaces",
    body: "Shared workspace per confirmed event with plans, approvals and pull sheets.",
  },
];

const VENDOR_TYPES = [
  "Audio & DJ",
  "Lighting & Truss",
  "Catering & F&B",
  "Decor & Mandap",
  "Photography & Video",
  "Mehendi Artist",
  "Makeup & Bridal",
  "Stage & Power (DG)",
  "Live Band & Anchor",
  "Production & Fabrication",
];

const VENUE_TYPES = [
  "Marriage Lawn / Garden",
  "Banquet Hall",
  "Convention Centre",
  "Resort / Hotel",
  "Heritage Palace",
  "Auditorium",
  "Open Ground / Farm",
  "Rooftop / Terrace",
];

const WORK_ORDER_TIMELINE = [
  { phase: "Load-in", time: "06:00 – 10:00", note: "Dock & gate access" },
  { phase: "Setup", time: "10:00 – 15:00", note: "Stage, seating & AV" },
  { phase: "Show", time: "17:00 – 23:00", note: "Live event cues" },
  { phase: "Strike", time: "23:00 – 01:00", note: "Teardown & handover" },
];

function AppLink({
  children,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  variant?: "primary" | "outline" | "darkOutline";
  className?: string;
}) {
  const styles =
    variant === "primary"
      ? "gradient-cta text-white shadow-glow"
      : variant === "darkOutline"
        ? "border border-white/20 bg-white/5 text-white hover:border-[#D4AF37] hover:bg-white/10"
        : "border border-ink/15 bg-white text-textPrimary hover:border-accent";
  return (
    <a
      href={PARTNER_APP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition ${styles} ${className}`}
    >
      {children}
    </a>
  );
}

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
      {/* Stage */}
      <rect x="220" y="46" width="200" height="46" rx="4" fill="rgba(139,92,246,0.32)" stroke="#A78BFA" strokeWidth="1.4" />
      <text x="320" y="73" textAnchor="middle" fontSize="11" fontWeight="700" fill="#EDE9FE">
        STAGE 10 × 4 m
      </text>
      <text x="320" y="104" textAnchor="middle" fontSize="8" fill="#93C5FD">
        STAGE CLEARANCE 1.5 m
      </text>
      {/* Dance floor */}
      <rect x="248" y="120" width="144" height="72" rx="4" fill="rgba(212,175,55,0.16)" stroke="#F5D77A" strokeDasharray="5 3" />
      <text x="320" y="160" textAnchor="middle" fontSize="10" fill="#F5D77A">
        DANCE FLOOR
      </text>
      {/* Tables */}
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
      {/* Buffet & bar */}
      <rect x="220" y="298" width="92" height="18" rx="3" fill="rgba(212,175,55,0.25)" stroke="#F5D77A" />
      <text x="266" y="311" textAnchor="middle" fontSize="8.5" fill="#FBF3DE">
        BUFFET · 2.4 m
      </text>
      <rect x="342" y="298" width="76" height="18" rx="3" fill="rgba(212,175,55,0.25)" stroke="#F5D77A" />
      <text x="380" y="311" textAnchor="middle" fontSize="8.5" fill="#FBF3DE">
        BAR
      </text>
      {/* Main aisle */}
      <rect x="320" y="196" width="92" height="102" fill="rgba(96,165,250,0.08)" stroke="#60A5FA" strokeDasharray="4 3" />
      <text x="366" y="250" textAnchor="middle" fontSize="8.5" fill="#93C5FD" transform="rotate(-90 366 250)">
        MAIN AISLE 2.0 m
      </text>
      {/* Exits */}
      <rect x="40" y="160" width="20" height="44" fill="rgba(52,211,153,0.2)" stroke="#34D399" />
      <text x="30" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#6EE7B7" transform="rotate(-90 30 186)">
        EXIT
      </text>
      <rect x="580" y="160" width="20" height="44" fill="rgba(52,211,153,0.2)" stroke="#34D399" />
      <text x="612" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#6EE7B7" transform="rotate(90 612 186)">
        EXIT
      </text>
      {/* Generator & Green Room */}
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

export default function PartnerPage() {
  return (
    <div className="bg-background text-textPrimary antialiased">
      {/* ── 1. LIGHT EDITORIAL HERO ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-background py-14 sm:py-20 lg:py-24">
        <div className="pointer-events-none absolute inset-0 tech-grid-light" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 360px at 8% 12%, rgba(212,175,55,0.18) 0%, transparent 70%), radial-gradient(circle 380px at 92% 35%, rgba(197,155,39,0.14) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
          <div className="space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark shadow-sm">
              <Store className="h-3.5 w-3.5" /> Eventalogy Partner Network
            </p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.04em] text-textPrimary sm:text-5xl lg:text-[3.45rem]">
              Grow your venue or crew with{" "}
              <span className="gradient-text">zero vendor commission.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-textSecondary sm:text-base">
              Get verified, receive AI-scoped work orders with real dimensions and schedules, and
              keep 100% of your accepted quote. Eventalogy charges a planning fee to the client only
              — never a listing or signup fee to you.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <AppLink>
                <span>Register in Partner app</span>
                <ArrowRight className="h-4 w-4" />
              </AppLink>
              <AppLink variant="outline">Partner login</AppLink>
              <a
                href="#onboarding-timeline"
                className="px-2 text-xs font-bold text-textSecondary underline underline-offset-4 transition hover:text-accent-dark"
              >
                See 6-step timeline ↓
              </a>
            </div>
            <p className="flex items-start gap-2 text-xs text-textMuted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-dark" />
              <span>
                All onboarding, document review and inventory upload happen in the Partner app at{" "}
                <strong className="font-semibold text-textPrimary">app.eventalogy.com</strong>. This
                page is information only and collects no details. By registering you agree to our{" "}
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

          <div className="rounded-[2rem] border border-ink/10 bg-white p-3 shadow-card sm:p-4">
            <div className="rounded-[1.45rem] bg-ink p-4 text-white sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">
                  Sample work order layout
                </p>
                <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#F5D77A]">
                  Illustrative
                </span>
              </div>
              <DemoPlanSvg />
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ["₹0", "Listing fee"],
                  ["₹0", "Signup fee"],
                  ["100%", "Of accepted quote"],
                ].map(([value, label]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2.5"
                  >
                    <p className="font-display text-lg font-extrabold text-[#F5D77A]">{value}</p>
                    <p className="text-[10px] text-white/60">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. OPEN-CANVAS TWO TRACKS ───────────────────────────────────────── */}
      <section className="border-b border-ink/10 bg-surface py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
              Two tracks
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              Built for both Vendors &amp; Venues
            </h2>
            <p className="mt-2 text-sm text-textSecondary sm:text-base">
              Pick one track inside the Partner app. Each has its own verification checks,
              categories and CSV/XLSX inventory template.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 divide-y divide-ink/10 border-y border-ink/10 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {[
              {
                icon: Wrench,
                eyebrow: "Event services & crews",
                title: "Vendors",
                body: "For teams that quote and execute work on site — list crews, equipment, menus and packages with starting prices.",
                items: VENDOR_TYPES,
                note: "Import equipment or services via CSV/XLSX with dimensions, units and starting rates.",
              },
              {
                icon: Building2,
                eyebrow: "Spaces & properties",
                title: "Venues",
                body: "For lawns, banquet halls, convention centres, resorts, heritage palaces and auditoriums — list every hall or space under one profile.",
                items: VENUE_TYPES,
                note: "Import spaces via CSV/XLSX with seating capacity, dimensions, amenities and starting rent.",
              },
            ].map((track, idx) => (
              <div
                key={track.title}
                className={`py-8 lg:py-10 ${idx === 0 ? "lg:pr-10" : "lg:pl-10"}`}
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-accent/25 bg-[#FFF8E7] text-accent-dark">
                    <track.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-textMuted">
                      {track.eyebrow}
                    </p>
                    <h3 className="font-display text-2xl font-extrabold text-textPrimary">
                      {track.title}
                    </h3>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-textSecondary">{track.body}</p>
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {track.items.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-borderLight bg-background px-3 py-1 text-[11px] font-semibold text-textPrimary"
                    >
                      {item}
                    </span>
                  ))}
                </div>
                <p className="mt-5 text-xs text-textMuted">{track.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3. DARK ONBOARDING MILESTONE TIMELINE (01 → 06) ─────────────────── */}
      <section
        id="onboarding-timeline"
        className="scroll-mt-20 relative overflow-hidden border-b border-white/10 bg-ink py-16 text-white sm:py-24"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 380px at 88% 14%, rgba(212,175,55,0.16) 0%, transparent 72%), radial-gradient(circle 340px at 8% 88%, rgba(197,155,39,0.12) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                Onboarding timeline
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-white sm:text-4xl">
                Six milestones from sign-up to verified badge
              </h2>
              <p className="text-sm text-white/65 sm:text-base">
                Save and resume at any milestone inside the Partner app.
              </p>
            </div>
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 py-2 text-xs font-semibold text-[#F5D77A]">
              <Timer className="h-4 w-4 shrink-0" />
              <span>Target: 2 working weeks (VL-01)</span>
            </div>
          </div>

          {/* Vertical Gold Milestone Spine */}
          <ol className="relative mt-10 space-y-0">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-6 left-[19px] top-6 w-[2px] bg-gradient-to-b from-[#D4AF37] via-[#D4AF37]/50 to-emerald-400/70 sm:left-[23px]"
            />
            {REGISTER_MILESTONES.map((item, idx) => {
              const Icon = item.icon;
              const isFinal = idx === REGISTER_MILESTONES.length - 1;
              return (
                <li
                  key={item.step}
                  className="relative grid grid-cols-[44px_1fr] items-start gap-4 pb-8 last:pb-0 sm:grid-cols-[52px_1fr] sm:gap-6"
                >
                  <span
                    className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 sm:h-12 sm:w-12 ${
                      isFinal
                        ? "border-emerald-400 bg-emerald-400/15 text-emerald-300"
                        : "border-[#D4AF37] bg-[#141518] text-[#F5D77A]"
                    }`}
                  >
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-[#D4AF37]/45 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#D4AF37]">
                          MILESTONE {item.step}
                        </span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/75">
                          {item.eta}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-extrabold text-white sm:text-lg">
                        {item.title}
                      </h3>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/70 sm:text-sm">
                        {item.body}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Honest SLA strip */}
          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-xs text-white/70">
            {[
              "Manual admin document review (DigiLocker coming soon)",
              "Upload ID, GST/PAN, licences and portfolio",
              "CSV / XLSX or in-app inventory",
              "Enquiry SLA: 24h · Work order SLA: 36h",
            ].map((text) => (
              <span key={text} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {text}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. PRODUCTION & EVENT-DAY MILESTONE TRACK ───────────────────────── */}
      <section className="border-b border-ink/10 bg-surface py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
              Production workflow
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              From AI brief to pull sheets, step by step
            </h2>
            <p className="text-sm text-textSecondary sm:text-base">
              Every confirmed booking follows one clean operational timeline so crews always know
              what arrives, where it goes and when doors open.
            </p>
          </div>

          {/* Horizontal 4-phase Work Order Day Schedule */}
          <div className="mt-8 rounded-3xl border border-ink/10 bg-background p-5 sm:p-6">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
              <ClipboardList className="h-3.5 w-3.5" /> Example work-order day schedule
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {WORK_ORDER_TIMELINE.map((slot, idx) => (
                <div key={slot.phase} className="relative pt-4">
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-[3px] rounded-full ${
                      idx === 2 ? "bg-accent" : "bg-ink/15"
                    }`}
                  />
                  <p className="font-display text-sm font-extrabold text-textPrimary">
                    {slot.phase}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-accent-dark">{slot.time}</p>
                  <p className="mt-0.5 text-[11px] text-textMuted">{slot.note}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-textMuted">
              Illustrative times — actual windows come from the approved venue access schedule.
            </p>
          </div>

          {/* Clean numbered hairline milestone rows */}
          <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-6 border-t border-ink/10 pt-8 sm:grid-cols-2 lg:grid-cols-3">
            {PRODUCTION_MILESTONES.map((item) => (
              <div key={item.step} className="space-y-1.5 border-b border-ink/10 pb-6">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-accent-dark">{item.step}</span>
                  <item.icon className="h-4 w-4 text-accent-dark" />
                </div>
                <h3 className="font-display text-base font-extrabold text-textPrimary">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-textSecondary sm:text-[13px]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. PARTNER BENEFITS + APP PREVIEW MOCKUPS ───────────────────────── */}
      <section className="border-b border-ink/10 bg-background py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
              What you get
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              Tools that remove back-and-forth from every booking
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-7 border-y border-ink/10 py-9 sm:grid-cols-2 lg:grid-cols-4">
            {OFFERINGS.map((item) => (
              <div key={item.title} className="space-y-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <item.icon className="h-4 w-4" />
                </span>
                <h3 className="font-display text-sm font-extrabold text-textPrimary">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-textSecondary">{item.body}</p>
              </div>
            ))}
          </div>

          {/* Compact crisp Partner App mockups (clearly labeled Demo) */}
          <div className="mt-14">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
                  Inside the Partner app
                </p>
                <h3 className="mt-1 font-display text-2xl font-extrabold text-textPrimary">
                  Sample screens from onboarding &amp; day-to-day ops
                </h3>
              </div>
              <span className="rounded-full border border-ink/15 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
                Illustrative UI mockups
              </span>
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              {/* Enquiry */}
              <div className="rounded-3xl border border-ink/10 bg-white p-5 shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    New enquiry
                  </span>
                  <span className="text-[10px] text-textMuted">Reply within 24h</span>
                </div>
                <p className="mt-3 font-display text-base font-extrabold text-textPrimary">
                  Ananya &amp; Rohan · Reception
                </p>
                <div className="mt-3 space-y-1.5 text-xs text-textSecondary">
                  <p className="flex justify-between"><span>City</span><strong className="text-textPrimary">Jaipur</strong></p>
                  <p className="flex justify-between"><span>Date</span><strong className="text-textPrimary">14 Feb 2027</strong></p>
                  <p className="flex justify-between"><span>Guests</span><strong className="text-textPrimary">220</strong></p>
                  <p className="flex justify-between"><span>Budget</span><strong className="text-textPrimary">₹8.5L – ₹12L</strong></p>
                  <p className="flex justify-between"><span>Scope</span><strong className="text-textPrimary">Decor · Lighting</strong></p>
                </div>
                <div className="mt-4 flex gap-2">
                  <span className="gradient-cta flex-1 rounded-full py-2 text-center text-[11px] font-bold text-white">
                    Send quote
                  </span>
                  <span className="rounded-full border border-ink/15 px-3 py-2 text-[11px] font-semibold text-textSecondary">
                    Decline
                  </span>
                </div>
              </div>

              {/* Work order */}
              <div className="rounded-3xl border border-ink/10 bg-white p-5 shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#FFF8E7] px-2.5 py-0.5 text-[10px] font-bold text-accent-dark">
                    WO-2041
                  </span>
                  <span className="text-[10px] text-textMuted">Respond within 36h</span>
                </div>
                <p className="mt-3 font-display text-base font-extrabold text-textPrimary">
                  Open-ground Reception
                </p>
                <div className="mt-3 divide-y divide-ink/10 text-xs">
                  {[
                    ["Stage & truss", "1 set"],
                    ["Round tables", "24"],
                    ["Chiavari chairs", "240"],
                    ["Line array + mics", "1 rig"],
                  ].map(([item, qty]) => (
                    <div key={item} className="flex items-center justify-between py-1.5">
                      <span className="text-textSecondary">{item}</span>
                      <span className="font-mono font-bold text-textPrimary">{qty}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-center text-[11px] font-bold text-emerald-700">
                  Payout: 100% of accepted quote
                </p>
              </div>

              {/* Calendar */}
              <div className="rounded-3xl border border-ink/10 bg-white p-5 shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    <BadgeCheck className="h-3 w-3" /> Verified partner
                  </span>
                  <span className="text-[10px] text-textMuted">Admin reviewed</span>
                </div>
                <p className="mt-3 font-display text-base font-extrabold text-textPrimary">
                  February 2027
                </p>
                <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] text-textMuted">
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
                        className={`rounded-md py-1 text-[10px] font-bold ${
                          booked
                            ? "bg-ink text-white"
                            : hold
                              ? "border border-accent bg-[#FFF8E7] text-accent-dark"
                              : "bg-background text-textMuted"
                        }`}
                      >
                        {day}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-4 text-[10px] font-semibold text-textSecondary">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-ink" /> Booked
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm border border-accent bg-[#FFF8E7]" /> On hold
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. LIGHT FAQS ───────────────────────────────────────────────────── */}
      <section className="border-b border-ink/10 bg-surface py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">FAQs</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              Straight answers for vendors &amp; venues
            </h2>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <VendorFaq />
            <VenueFaq />
          </div>
        </div>
      </section>

      {/* ── 7. DARK CLOSING CTA ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink py-16 text-white sm:py-20">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 420px at 50% 0%, rgba(212,175,55,0.20) 0%, transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5D77A]">
            <Zap className="h-3.5 w-3.5" /> Start in the Partner app
          </p>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Ready to get verified and receive work orders?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/70">
            Create your account, upload your business documents for manual admin verification
            (DigiLocker is coming soon), add your inventory and submit for review at
            app.eventalogy.com.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <AppLink>
              <span>Open Partner app</span>
              <ArrowRight className="h-4 w-4" />
            </AppLink>
            <Link
              href="/support"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 py-3 text-sm font-bold text-white transition hover:border-[#D4AF37]"
            >
              Contact support
            </Link>
          </div>
          <p className="mt-6 text-xs text-white/55">
            Read the{" "}
            <Link
              href="/partner-terms"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              Partner Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              Privacy Policy
            </Link>
            . Partnership enquiries:{" "}
            <a
              href="mailto:partners@eventalogy.com?subject=Partnership%20enquiry"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              partners@eventalogy.com
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
