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
  Palette,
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

const OFFERINGS = [
  {
    icon: Sparkles,
    title: "AI plans & work orders",
    body: "Clients plan with Stud, our AI planner. Once approved, work orders come to you with scope items, quantities and site schedules.",
  },
  {
    icon: MessageSquare,
    title: "In-app enquiries",
    body: "Receive structured requirement briefs with city, date, guest count and budget — not vague phone calls.",
  },
  {
    icon: MessagesSquare,
    title: "Event group chat",
    body: "Coordinate day-of details with the client, planner and other partners in one event group chat.",
  },
  {
    icon: CreditCard,
    title: "Client instalment plans",
    body: "Clients pay through milestone plans. You see the payment schedule attached to each work order before you accept.",
  },
  {
    icon: Wallet,
    title: "100% of accepted quote",
    body: "Eventalogy does not deduct commission from vendors. We earn a planning fee from the client only.",
  },
  {
    icon: BadgeCheck,
    title: "Verified badge",
    body: "Admin review of your business documents places you in verified-only suggestions. A verified badge is an admin check, not a government certification.",
  },
  {
    icon: LayoutDashboard,
    title: "Dashboard & calendar",
    body: "Track enquiries, quotes, confirmed events and open dates for every hall or crew in one place.",
  },
  {
    icon: FolderKanban,
    title: "Live event workspaces",
    body: "Every confirmed event gets a shared space with plans, approvals, change requests and pull sheets.",
  },
];

const REGISTER_STEPS = [
  {
    step: "01",
    icon: UserCheck,
    title: "Business profile",
    body: "Business name, city, service areas, contact person and a short description. Takes about two minutes.",
  },
  {
    step: "02",
    icon: Layers,
    title: "Category & track",
    body: "Choose Vendor or Venue, then pick your categories (catering, decor, lighting, banquet hall, lawn, etc.).",
  },
  {
    step: "03",
    icon: ShieldCheck,
    title: "Business documents",
    body: "Upload ID, GST/PAN, business registration and licences for manual admin review. DigiLocker verification is coming soon.",
  },
  {
    step: "04",
    icon: FileSpreadsheet,
    title: "Inventory upload",
    body: "Upload your items or spaces as CSV/XLSX, or add them in the app with sizes, capacity and starting prices.",
  },
  {
    step: "05",
    icon: PackageCheck,
    title: "Submit for review",
    body: "Review your profile and submit. Our team checks documents, categories and pricing before going live.",
  },
  {
    step: "06",
    icon: BadgeCheck,
    title: "Approval & verified badge",
    body: "Approved partners get the verified badge and start receiving suggestions, enquiries and work orders.",
  },
];

const PRODUCTION_FLOW = [
  {
    icon: Sparkles,
    title: "AI brief",
    body: "Client answers grouped questions in Studio: event type, date, city, guests, budget, venue and must-haves.",
  },
  {
    icon: PenTool,
    title: "2D / 3D plan",
    body: "Studio generates 2D floor plan options. The client picks one and opens the edited plan, with 3D view by event tier.",
  },
  {
    icon: ShieldCheck,
    title: "Admin approval",
    body: "Our team checks scope, quantities and safety clearances against the venue before production begins.",
  },
  {
    icon: Truck,
    title: "Load-in & setup",
    body: "Work orders carry a load-in, setup, show and strike schedule with access windows and site rules.",
  },
  {
    icon: CalendarDays,
    title: "Day sheet",
    body: "One timeline for every partner: arrival, setup deadlines, show calls, vendor meals and strike.",
  },
  {
    icon: ListChecks,
    title: "Pull sheets",
    body: "Item-level lists by category and truck so crews know exactly what to bring and where it goes.",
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

function AppLink({
  children,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  const styles =
    variant === "primary"
      ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308] hover:brightness-105 shadow-[0_18px_50px_-22px_rgba(214,178,94,0.75)]"
      : variant === "secondary"
        ? "border border-[#d6b25e]/60 bg-[#1c160e] text-[#f2d593] hover:border-[#e4bf72] hover:bg-[#241c12]"
        : "border border-[#3a3024] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white";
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
      className="h-auto w-full"
    >
      <defs>
        <pattern id="demoGrid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#2b241b" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="640" height="360" rx="16" fill="#0d0b09" />
      <rect x="40" y="34" width="560" height="292" fill="#14110d" stroke="#c9a24f" strokeWidth="2" />
      <rect x="40" y="34" width="560" height="292" fill="url(#demoGrid)" opacity="0.7" />
      {/* Stage */}
      <rect x="220" y="46" width="200" height="46" rx="4" fill="rgba(167,139,250,0.28)" stroke="#a78bfa" strokeWidth="1.5" />
      <text x="320" y="73" textAnchor="middle" fontSize="11" fontWeight="700" fill="#efe7ff">STAGE 10 × 4 m</text>
      <text x="320" y="104" textAnchor="middle" fontSize="8" fill="#93c5fd">STAGE CLEARANCE 1.5 m</text>
      {/* Dance floor */}
      <rect x="248" y="120" width="144" height="72" rx="4" fill="rgba(244,212,140,0.18)" stroke="#f4d48c" strokeDasharray="5 3" />
      <text x="320" y="160" textAnchor="middle" fontSize="10" fill="#f4d48c">DANCE FLOOR</text>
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
          <circle cx={cx} cy={cy} r="20" fill="rgba(251,146,60,0.26)" stroke="#fb923c" strokeWidth="1.3" />
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            return (
              <circle
                key={i}
                cx={cx + Math.cos(angle) * 26}
                cy={cy + Math.sin(angle) * 26}
                r="3.2"
                fill="#fb923c"
                opacity="0.8"
              />
            );
          })}
        </g>
      ))}
      {/* Buffet & bar */}
      <rect x="220" y="298" width="92" height="18" rx="3" fill="rgba(251,191,36,0.3)" stroke="#fbbf24" />
      <text x="266" y="311" textAnchor="middle" fontSize="8.5" fill="#fde68a">BUFFET · 2.4 m QUEUE</text>
      <rect x="342" y="298" width="76" height="18" rx="3" fill="rgba(251,191,36,0.3)" stroke="#fbbf24" />
      <text x="380" y="311" textAnchor="middle" fontSize="8.5" fill="#fde68a">BAR</text>
      {/* Aisles */}
      <rect x="320" y="196" width="92" height="102" fill="rgba(96,165,250,0.10)" stroke="#60a5fa" strokeDasharray="4 3" />
      <text x="366" y="250" textAnchor="middle" fontSize="8.5" fill="#93c5fd" transform="rotate(-90 366 250)">MAIN AISLE 2.0 m</text>
      {/* Exits */}
      <rect x="40" y="160" width="20" height="44" fill="rgba(248,113,113,0.2)" stroke="#f87171" />
      <text x="30" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fca5a5" transform="rotate(-90 30 186)">EXIT</text>
      <rect x="580" y="160" width="20" height="44" fill="rgba(248,113,113,0.2)" stroke="#f87171" />
      <text x="612" y="186" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fca5a5" transform="rotate(90 612 186)">EXIT</text>
      {/* Generator */}
      <rect x="56" y="52" width="46" height="24" rx="3" fill="rgba(52,211,153,0.22)" stroke="#34d399" />
      <text x="79" y="67" textAnchor="middle" fontSize="8" fill="#a7f3d0">GEN 40 kVA</text>
      {/* Green room */}
      <rect x="520" y="50" width="62" height="38" rx="3" fill="rgba(244,114,182,0.2)" stroke="#f472b6" />
      <text x="551" y="73" textAnchor="middle" fontSize="8" fill="#fbcfe8">GREEN ROOM</text>
      {/* Title block */}
      <text x="321" y="346" textAnchor="middle" fontSize="8.5" fill="#8f7f66">
        DEMO PREVIEW · 28 × 18 m · 180 guests · V2 · Not to scale
      </text>
    </svg>
  );
}

export default function PartnerPage() {
  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2] selection:bg-[#d6b25e] selection:text-[#1b1308]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 10% 6%, rgba(214,178,94,0.14), transparent 58%), radial-gradient(760px circle at 90% 28%, rgba(201,154,65,0.09), transparent 60%), radial-gradient(700px circle at 50% 100%, rgba(232,160,168,0.06), transparent 62%)",
        }}
      />

      <div className="relative">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-16 sm:px-6 sm:pt-20 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#e4bf72]">
                <Store className="h-3.5 w-3.5" /> Eventalogy Partner Network
              </p>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] text-[#fbf5e8] sm:text-5xl lg:text-[3.4rem]">
                Grow your venue or event business with{" "}
                <span className="bg-gradient-to-r from-[#f1d184] via-[#d6b25e] to-[#c99a41] bg-clip-text text-transparent">
                  zero vendor commission.
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#b8aa93] sm:text-base">
                Get discovered by clients planning real events, receive AI-scoped work orders and
                keep 100% of your accepted quote. There is no listing fee and no signup fee —
                Eventalogy earns a planning fee from the client only.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <AppLink>
                  Register in Partner app <ArrowRight className="h-4 w-4" />
                </AppLink>
                <AppLink variant="secondary">Partner login</AppLink>
                <Link
                  href="/browse"
                  className="inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-[#b8aa93] transition hover:text-white"
                >
                  Browse live partners
                </Link>
              </div>
              <p className="mt-4 flex items-center gap-2 text-[11px] text-[#8f8069]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#c9a24f]" />
                All registration, document review and inventory upload happen in the Partner app
                at <span className="font-semibold text-[#c9a24f]">app.eventalogy.com</span>. This
                page is information only and collects no details. By registering you agree to our{" "}
                <Link
                  href="/partner-terms"
                  className="font-semibold text-[#e4bf72] underline decoration-[#6b5529] underline-offset-2 hover:text-[#f2d593]"
                >
                  Partner Terms
                </Link>
                .
              </p>
            </div>

            <div className="relative rounded-3xl border border-[#3b3123] bg-[#12100c]/95 p-4 shadow-[0_40px_120px_-50px_rgba(0,0,0,0.95)] sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                  Demo — sample Studio plan preview
                </p>
                <span className="rounded-full border border-[#4b3c23] bg-[#1c160e] px-2.5 py-0.5 text-[9.5px] font-semibold text-[#e4bf72]">
                  Illustrative
                </span>
              </div>
              <DemoPlanSvg />
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  ["₹0", "Listing fee"],
                  ["₹0", "Signup fee"],
                  ["100%", "Of accepted quote"],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-xl border border-[#2f281f] bg-[#15110d] px-2 py-2.5">
                    <p className="text-base font-extrabold text-[#f2d593]">{value}</p>
                    <p className="text-[10px] text-[#9c8e79]">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Two tracks */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
              Two tracks
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
              Vendors and venues, built for how you work
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#a99c88]">
              Pick one track inside the Partner app. Each track has its own categories, verification
              checks and inventory format.
            </p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            {[
              {
                icon: Wrench,
                title: "Vendors",
                eyebrow: "Event services & crews",
                body: "For event service businesses that quote and deliver work on site. List your crew, equipment, menus and packages.",
                items: VENDOR_TYPES,
                note: "Upload equipment or service lists as CSV/XLSX with dimensions, units and starting prices.",
              },
              {
                icon: Building2,
                title: "Venues",
                eyebrow: "Spaces & properties",
                body: "For lawns, banquet halls, convention centres, hotels, resorts and heritage properties. List every hall, lawn or room.",
                items: VENUE_TYPES,
                note: "Upload spaces with seating capacity, dimensions, amenities and starting rent as CSV/XLSX.",
              },
            ].map((track) => (
              <div
                key={track.title}
                className="rounded-3xl border border-[#3b3123] bg-gradient-to-br from-[#19140e] via-[#14100c] to-[#110e0b] p-6 sm:p-7"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#221a10] text-[#e4bf72]">
                    <track.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                      {track.eyebrow}
                    </p>
                    <h3 className="font-display text-2xl font-extrabold text-[#fbf5e8]">
                      {track.title}
                    </h3>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#b8aa93]">{track.body}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {track.items.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-[#3a3024] bg-[#14100c] px-3 py-1 text-[11px] font-medium text-[#d0c2aa]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
                <p className="mt-5 border-t border-[#2a231a] pt-4 text-[11px] leading-relaxed text-[#8f8069]">
                  {track.note}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 6-step registration */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
                Registration flow
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
                Six steps from sign-up to verified badge
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a99c88]">
                Everything happens inside the Partner app. You can save and resume at any step.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[#4b3c23] bg-[#19140e] px-4 py-3 text-xs text-[#e6cf9c]">
              <Timer className="h-4 w-4 shrink-0 text-[#d6b25e]" />
              <span>
                Target timeline: full submission within{" "}
                <strong className="font-bold">2 working weeks</strong> (VL-01)
              </span>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {REGISTER_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-[#2f281f] bg-[#120f0c] p-5 transition hover:border-[#6b5736]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                    <item.icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="font-display text-2xl font-extrabold text-[#3a3024]">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-bold text-[#f7f0e2]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#a99c88]">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[#2f281f] bg-[#120f0c] px-5 py-4 text-[11px] text-[#a99c88]">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#8fe3b3]" /> Manual admin document review
              (DigiLocker coming soon)
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#8fe3b3]" /> Upload ID, GST/PAN, licences
              and portfolio
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#8fe3b3]" /> CSV / XLSX or in-app inventory
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#8fe3b3]" /> Enquiries answered within 24h;
              work orders within 36h
            </span>
          </div>
        </section>

        {/* Offerings */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
              What you get
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
              Everything you need to win and run events
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#a99c88]">
              No commissions on payouts, no listing fees and no signup fees. Just tools that remove
              back-and-forth from every booking.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {OFFERINGS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-5 transition hover:border-[#6b5736]"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                  <item.icon className="h-4.5 w-4.5" />
                </span>
                <h3 className="mt-4 text-sm font-bold text-[#f7f0e2]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#a99c88]">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Production planning */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-[#3b3123] bg-gradient-to-br from-[#1a150f] via-[#130f0c] to-[#0f0c0a] p-6 sm:p-9">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
                  Production planning
                </p>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
                  From AI brief to pull sheets, without the guesswork
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#a99c88]">
                  Clients plan in Studio. Our team checks the plan and turns it into work orders with
                  a complete load-in, setup, show and strike schedule so every vendor knows exactly
                  where and when to work.
                </p>
                <div className="mt-6 rounded-2xl border border-[#332b20] bg-[#110e0b] p-4">
                  <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                    <ClipboardList className="h-3.5 w-3.5" /> Work order schedule
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ["Load-in", "06:00 – 10:00"],
                      ["Setup", "10:00 – 15:00"],
                      ["Show", "17:00 – 23:00"],
                      ["Strike", "23:00 – 01:00"],
                    ].map(([label, time]) => (
                      <div key={label} className="rounded-xl border border-[#2c251c] bg-[#15110d] px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]">
                          {label}
                        </p>
                        <p className="mt-0.5 text-[11px] font-bold text-[#f2d593]">{time}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[10.5px] leading-relaxed text-[#8f8069]">
                    Example schedule shown for illustration. Actual times come from the approved
                    venue access window.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {PRODUCTION_FLOW.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-[#2f281f] bg-[#120f0c]/90 p-4"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <h3 className="mt-3 text-xs font-bold text-[#f7f0e2]">{item.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#a99c88]">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Preview / demo */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
                Preview · demo
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
                A look at the Partner app experience
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a99c88]">
                These are illustrative UI mockups only — not live data. Sign in to the Partner app to
                see the real onboarding, calendar and work orders for your business.
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#4b3c23] bg-[#1c160e] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#e4bf72]">
              <Palette className="h-3.5 w-3.5" /> Demo mockups
            </span>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {/* Mock app screen: enquiry */}
            <div className="rounded-3xl border border-[#3b3123] bg-[#12100c] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                  Sample app screen
                </p>
                <span className="rounded-full bg-[#221a10] px-2 py-0.5 text-[9px] font-semibold text-[#e4bf72]">
                  Demo
                </span>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#0f0c09] p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-[#3f5a48] bg-[#13241a] px-2.5 py-0.5 text-[9.5px] font-semibold text-[#8fe3b3]">
                    New enquiry
                  </span>
                  <span className="text-[9.5px] text-[#7d705e]">Reply within 24h</span>
                </div>
                <p className="mt-3 text-sm font-bold text-[#f7f0e2]">Ananya &amp; Rohan · Reception</p>
                <div className="mt-3 space-y-2 text-[11px] text-[#b8aa93]">
                  <p className="flex justify-between gap-2">
                    <span className="text-[#8f8069]">City</span> <span>Jaipur</span>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span className="text-[#8f8069]">Date</span> <span>14 Feb 2027 · flexible</span>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span className="text-[#8f8069]">Guests</span> <span>220</span>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span className="text-[#8f8069]">Budget</span> <span>₹8.5L – ₹12L</span>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span className="text-[#8f8069]">Scope</span> <span>Decor · Lighting</span>
                  </p>
                </div>
                <div className="mt-4 flex gap-2">
                  <span className="flex-1 rounded-lg bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-3 py-2 text-center text-[10.5px] font-bold text-[#1b1308]">
                    Send quote
                  </span>
                  <span className="rounded-lg border border-[#3a3024] px-3 py-2 text-[10.5px] font-semibold text-[#c9bca6]">
                    Decline
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-[#7d705e]">
                Demo preview of an in-app enquiry card with structured brief fields.
              </p>
            </div>

            {/* Mock app screen: work order */}
            <div className="rounded-3xl border border-[#3b3123] bg-[#12100c] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                  Sample app screen
                </p>
                <span className="rounded-full bg-[#221a10] px-2 py-0.5 text-[9px] font-semibold text-[#e4bf72]">
                  Demo
                </span>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#0f0c09] p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-[#4b3c23] bg-[#1c160e] px-2.5 py-0.5 text-[9.5px] font-semibold text-[#f2d593]">
                    Work order · WO-2041
                  </span>
                  <span className="text-[9.5px] text-[#7d705e]">Respond within 36h</span>
                </div>
                <p className="mt-3 text-sm font-bold text-[#f7f0e2]">Open-ground Reception</p>
                <div className="mt-3 space-y-2">
                  {[
                    ["Stage & truss", "1 set"],
                    ["Round tables", "24"],
                    ["Chiavari chairs", "240"],
                    ["Line array + mics", "1 rig"],
                  ].map(([item, qty]) => (
                    <div
                      key={item}
                      className="flex items-center justify-between rounded-lg border border-[#2c251c] bg-[#15110d] px-3 py-2 text-[11px]"
                    >
                      <span className="text-[#d0c2aa]">{item}</span>
                      <span className="font-semibold text-[#f2d593]">{qty}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
                  <div className="rounded-lg border border-[#2c251c] bg-[#15110d] px-3 py-2">
                    <p className="text-[#8f8069]">Schedule</p>
                    <p className="mt-0.5 font-semibold text-[#e8dcc8]">Setup 10:00 · Show 17:00</p>
                  </div>
                  <div className="rounded-lg border border-[#2c251c] bg-[#15110d] px-3 py-2">
                    <p className="text-[#8f8069]">Payout</p>
                    <p className="mt-0.5 font-semibold text-[#8fe3b3]">100% to vendor</p>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-[#7d705e]">
                Demo preview of a scoped work order with day-sheet timings and payout note.
              </p>
            </div>

            {/* Mock app screen: calendar + verification */}
            <div className="rounded-3xl border border-[#3b3123] bg-[#12100c] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                  Sample app screen
                </p>
                <span className="rounded-full bg-[#221a10] px-2 py-0.5 text-[9px] font-semibold text-[#e4bf72]">
                  Demo
                </span>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#0f0c09] p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3f5a48] bg-[#13241a] px-2.5 py-0.5 text-[9.5px] font-semibold text-[#8fe3b3]">
                    <BadgeCheck className="h-3 w-3" /> Verified partner
                  </span>
                  <span className="text-[9.5px] text-[#7d705e]">Admin reviewed</span>
                </div>
                <p className="mt-3 text-sm font-bold text-[#f7f0e2]">February 2027</p>
                <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[9px] text-[#8f8069]">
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
                        className={`rounded-md py-1.5 text-[9.5px] font-semibold ${
                          booked
                            ? "bg-[#3a2418] text-[#f4b57a]"
                            : hold
                              ? "border border-[#4b3c23] bg-[#1c160e] text-[#f2d593]"
                              : "border border-[#211b14] bg-[#14100c] text-[#8f8069]"
                        }`}
                      >
                        {day}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-3 text-[9.5px] text-[#9c8e79]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-[#3a2418]" /> Booked
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm border border-[#4b3c23] bg-[#1c160e]" /> On hold
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-[#7d705e]">
                Demo preview of the availability calendar and verification badge.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
              FAQs
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
              Straight answers for vendors and venues
            </h2>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <VendorFaq />
            <VenueFaq />
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-[#5a4826] bg-gradient-to-br from-[#221a10] via-[#17120d] to-[#120f0c] px-6 py-10 text-center sm:px-10">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(520px circle at 50% 0%, rgba(214,178,94,0.22), transparent 65%)",
              }}
            />
            <div className="relative">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#5b492a] bg-[#1c160e] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                <Zap className="h-3.5 w-3.5" /> Start in the Partner app
              </p>
              <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
                Ready to get verified and receive work orders?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#b8aa93]">
                Create your account, upload your business documents for manual admin verification
                (DigiLocker is coming soon), add your inventory and submit for review. It all
                happens at app.eventalogy.com.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <AppLink>
                  Open Partner app <ArrowRight className="h-4 w-4" />
                </AppLink>
                <Link
                  href="/support"
                  className="inline-flex items-center gap-2 rounded-full border border-[#3a3024] px-6 py-3 text-sm font-semibold text-[#d0c2aa] transition hover:border-[#c9a24f] hover:text-white"
                >
                  Contact support
                </Link>
              </div>
              <p className="mt-5 text-[11px] text-[#8f8069]">
                Read the{" "}
                <Link
                  href="/partner-terms"
                  className="font-semibold text-[#c9a24f] underline decoration-[#6b5529] underline-offset-2 hover:text-[#f2d593]"
                >
                  Partner Terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  className="font-semibold text-[#c9a24f] underline decoration-[#6b5529] underline-offset-2 hover:text-[#f2d593]"
                >
                  Privacy Policy
                </Link>
                . Questions? Email{" "}
                <a
                  href="mailto:contact@eventalogy.com?subject=Partnership%20enquiry"
                  className="font-semibold text-[#c9a24f] underline decoration-[#6b5529] underline-offset-2 hover:text-[#f2d593]"
                >
                  contact@eventalogy.com
                </a>
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
