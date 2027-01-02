import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FileCode2,
  Layers,
  MessageCircle,
  Ruler,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import PageHero from "@/components/PageHero";
import AmbientVideoCard from "@/components/AmbientVideoCard";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "About Eventalogy — Story, Team, Careers, Reviews & Technology",
  description:
    "Learn how Eventalogy brings venues, production partners, 2D/3D planning tools and transparent budgets together across India. Built in Raipur at NIT Raipur.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Eventalogy — Story, Team, Careers & Platform Technology",
    description:
      "Meet the team behind Eventalogy, see past event work across India, explore careers, read our review policy, and learn how our 2D/3D studio works.",
    url: `${SITE_URL}/about`,
  },
};

const JUMP_LINKS = [
  { label: "Our Story", href: "#story" },
  { label: "Past Work", href: "#work" },
  { label: "Our Team", href: "#team" },
  { label: "Careers", href: "#careers" },
  { label: "Reviews", href: "#reviews" },
  { label: "Technology", href: "#technology" },
];

const PAST_WORK = [
  {
    title: "E-Summit NIT Raipur & Chhattisgarh Startup Summit 2025, Durg",
    detail: "Campus and startup summits handled from stage planning to delegate experience.",
    tags: ["Campus", "Summit"],
    role: "Organised by Eventalogy",
  },
  {
    title: "Weddings, sangeets & private celebrations",
    detail: "Entrance decor, stage and mandap setups, hospitality flow and on-day coordination.",
    tags: ["Weddings", "Decor", "Coordination"],
    role: "Organised by Eventalogy",
  },
  {
    title: "Chhattisgarh Cricket Premier League (CCPL) & CSCS",
    detail:
      "Operations, gating and infrastructure management across large-scale cricket league matchdays.",
    tags: ["Sports league", "Gating", "Infrastructure"],
    role: "Partnered",
  },
  {
    title: "Raipur Comedy Festival",
    detail: "Central India's biggest comedy festival — on-ground operations and production support.",
    tags: ["Live comedy", "Production"],
    role: "Partnered",
  },
  {
    title: "ISIE Formula Imperial & Indian Karting Race 2025",
    detail: "Ground operations for motorsport events, from gating to participant movement.",
    tags: ["Motorsport", "Operations"],
    role: "Partnered",
  },
  {
    title: "AI Impact Summit 2026, Bharat & AIIMS Raipur programmes",
    detail: "Institutional programme operations and production execution for flagship summits.",
    tags: ["Institutional", "Summit"],
    role: "Partnered",
  },
];

const TEAM_AREAS = [
  {
    tag: "Product & engineering",
    title: "Planning tools and apps",
    body: "We design and build the planning studio, vendor dashboards, payment tracking and venue layout tools.",
  },
  {
    tag: "Partnerships",
    title: "partners@eventalogy.com",
    body: "Venue, vendor & production onboarding across India. Reach out to keep your listing accurate and active.",
    href: "mailto:partners@eventalogy.com?subject=Partnership%20enquiry",
    cta: "Email partners",
  },
  {
    tag: "Sponsorship",
    title: "sponsorship@eventalogy.com",
    body: "Brand sponsorships, flagship summits, leagues and co-branded event partnerships.",
    href: "mailto:sponsorship@eventalogy.com?subject=Sponsorship%20enquiry",
    cta: "Email sponsorship",
  },
  {
    tag: "Client planning",
    title: "plan@eventalogy.com",
    body: "Want to plan your event with our AI? Email us and our team will get back to you within one working day.",
    href: "mailto:plan@eventalogy.com?subject=Event%20planning%20enquiry",
    cta: "Email us",
  },
];

const CAREER_TRACKS = [
  {
    tag: "Product & engineering",
    title: "Web and Flutter apps",
    body: "We build the planning studio, vendor dashboards, payment flows and venue layout tools.",
  },
  {
    tag: "Partnerships",
    title: "Partner onboarding",
    body: "We work with venues, caterers and production teams to keep listings accurate and helpful.",
  },
  {
    tag: "Support",
    title: "Customer help desk",
    body: "We help customers and partners over WhatsApp and email when a booking or listing needs attention.",
  },
  {
    tag: "HR & careers",
    title: "hr@eventalogy.com",
    body: "Send your CV, portfolio or a short introduction with what you would like to work on.",
    href: "mailto:hr@eventalogy.com",
    cta: "Email HR",
  },
];

const TECH_FEATURES = [
  {
    icon: Ruler,
    title: "2D floor planning",
    body: "Set room dimensions, doors, stage, seating zones and equipment areas so everyone works from the same layout.",
  },
  {
    icon: Layers,
    title: "Layout checks that flag issues",
    body: "The studio highlights things worth a second look, such as narrow exits, overlapping zones or equipment that does not fit. These checks are a planning aid, not a safety certificate.",
  },
  {
    icon: FileCode2,
    title: "Shareable previews & drawings",
    body: "Share read-only 3D event previews with family and clients, or prepare clear layout drawings so venues and production crews review the exact same plan.",
  },
  {
    icon: Wallet,
    title: "Clear, line-by-line budgets",
    body: "Costs are grouped by category, and vendor quotes are recorded against the same brief so you can compare them fairly.",
  },
];

const ABOUT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "AboutPage",
      "@id": `${SITE_URL}/about#page`,
      url: `${SITE_URL}/about`,
      name: "About Eventalogy — Story, Team, Careers, Reviews & Technology",
      description:
        "Eventalogy brings venues, production partners, 2D/3D planning tools and transparent budgets together across India.",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "About", item: `${SITE_URL}/about` },
      ],
    },
  ],
};

export default function AboutPage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ABOUT_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="About Eventalogy"
        title="Event planning without the guesswork"
        subtitle="Eventalogy brings venues, production partners and planning tools together so you can compare real options and keep every decision in one place."
      >
        <nav aria-label="About sections" className="flex flex-wrap gap-2">
          {JUMP_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </PageHero>

      <div className="mx-auto max-w-6xl space-y-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        {/* Story */}
        <section id="story" className="scroll-mt-24 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
              Our story
            </p>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
              Built for hosts, planners &amp; partners across India
            </h2>
            <p className="text-sm leading-relaxed text-textSecondary">
              Eventalogy is based in Raipur, Chhattisgarh and works with venues and production
              partners across India — keeping briefs, quotes and milestones in one clear record.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-3">
            <div className="border-t border-ink/10 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                For customers
              </p>
              <h3 className="mt-2 font-display text-lg font-bold tracking-tight text-textPrimary">
                Plan and compare in one workspace
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                Tell us your event, compare local partner quotes side by side, and see every rupee
                clearly before you book.
              </p>
              <Link
                href="/browse"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                Browse Partners <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="border-t border-ink/10 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                For partners
              </p>
              <h3 className="mt-2 font-display text-lg font-bold tracking-tight text-textPrimary">
                Clear briefs, fewer calls
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                Partners receive structured requests with dates, guest counts and requirements, and
                can send quotes from their dashboard.
              </p>
              <Link
                href="/partner"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                Join as a Partner <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="border-t border-ink/10 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                How we work
              </p>
              <h3 className="mt-2 font-display text-lg font-bold tracking-tight text-textPrimary">
                Plain records, no surprises
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                Quotes, approvals and 4 flexible payment plans are
                recorded on each booking so both sides know what is confirmed.
              </p>
              <Link
                href="/pricing#payments"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                See how payments work <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Past work */}
        <section id="work" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            Past work
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Events our team has helped run
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            From cricket league matchdays to comedy festivals and national summits — a snapshot of
            on-ground operations and production work across India.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            <AmbientVideoCard
              src="/videos/wedding-stage-pyro.mp4"
              poster="/videos/wedding-stage-pyro-poster.jpg"
              badge="Live production"
              title="Stage, LED & cold-pyro setups"
              subtitle="Real Eventalogy event production running lighting, truss and stage effects."
              aspectClass="aspect-video"
            />
            <AmbientVideoCard
              src="/videos/wedding-decor-stage.mp4"
              poster="/videos/wedding-decor-stage-poster.jpg"
              badge="Decor & styling"
              title="Floral & mandap setups"
              subtitle="End-to-end staging, draping and hospitality coordination."
              aspectClass="aspect-video"
            />
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
            {PAST_WORK.map((event) => (
              <div key={event.title} className="border-t border-ink/10 pt-5">
                <span className="inline-block rounded-full border border-ink/10 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-dark">
                  {event.role}
                </span>
                <h3 className="mt-2.5 font-display text-base font-bold leading-snug tracking-tight text-textPrimary">
                  {event.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">{event.detail}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {event.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[10px] font-semibold text-textSecondary"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Team */}
        <section id="team" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <Users className="h-3.5 w-3.5" />
            <span>Our team</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            How Eventalogy is built
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Eventalogy is built by a small team at NIT Raipur, combining product engineering with
            real-world event operations.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TEAM_AREAS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5"
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                    {item.tag}
                  </p>
                  <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-textSecondary">{item.body}</p>
                </div>
                {item.href && item.cta && (
                  <a
                    href={item.href}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Careers */}
        <section id="careers" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                <Briefcase className="h-3.5 w-3.5" />
                <span>Careers</span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
                Come build Eventalogy with us
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
                No specific roles are listed right now. If you&apos;d like to introduce yourself,
                email{" "}
                <a
                  href="mailto:hr@eventalogy.com"
                  className="font-semibold text-brand-goldDark hover:underline"
                >
                  hr@eventalogy.com
                </a>{" "}
                or message us on WhatsApp with what you do and a link to your work.
              </p>
            </div>
            <a
              href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%27d%20like%20to%20talk%20about%20working%20with%20you."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition-colors hover:border-ink/35"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <span>Message us on WhatsApp</span>
            </a>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CAREER_TRACKS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5"
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                    {item.tag}
                  </p>
                  <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-textSecondary">{item.body}</p>
                </div>
                {item.href && item.cta && (
                  <a
                    href={item.href}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Reviews */}
        <section id="reviews" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <Star className="h-3.5 w-3.5" />
            <span>Reviews &amp; customer stories</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Honest review policy
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            We only publish reviews shared directly by customers — no invented quotes or stories.
            New reviews will appear here as they are added and approved.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-ink/10 bg-surface p-6">
              <ShieldCheck className="h-5 w-5 text-accent-dark" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                No invented quotes
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                We will not publish a story, customer name or budget we cannot verify with the
                customer.
              </p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-surface p-6">
              <MessageCircle className="h-5 w-5 text-emerald-700" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                Completed an event with us?
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                Message us on WhatsApp with your booking reference and tell us how it went.
              </p>
              <Link
                href="/support#contact"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                Share feedback <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-surface p-6">
              <Star className="h-5 w-5 text-amber-600" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                How ratings appear on listings
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                Reviews left for a venue or vendor are checked before they appear on the listing. We
                never edit a customer&apos;s rating.
              </p>
            </div>
          </div>
        </section>

        {/* Technology */}
        <section id="technology" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            Inside the studio
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Planning tools that show their working
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Eventalogy combines floor planning, budget estimates and vendor quotes in one workspace.
            Here is what the tools do — and what they do not.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2">
            {TECH_FEATURES.map((feature) => (
              <div key={feature.title} className="border-t border-ink/10 pt-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-textPrimary">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-textSecondary">{feature.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-[1.6rem] border border-ink/10 bg-surface p-6 sm:p-8">
            <h3 className="font-display text-lg font-bold tracking-tight text-textPrimary">
              What the checks are not
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-textSecondary">
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  They are not a structural, fire or electrical certification. A qualified
                  professional and the venue must approve the final layout, rigging and power setup.
                </span>
              </li>
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Budget figures are estimates until a vendor confirms them in a quote. Final
                  amounts appear on the booking and its payment milestones.
                </span>
              </li>
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/#quick-brief"
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
            >
              <span>Plan your event</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/services"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
            >
              <span>Explore services</span>
            </Link>
            <Link
              href="/releases"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
            >
              <span>MCP &amp; Releases</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
