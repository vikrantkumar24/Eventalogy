import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Eventalogy brings venues, production partners and planning tools together in Raipur and across India so teams can compare quotes and track bookings in one place.",
  alternates: { canonical: "/about" },
};

const PAST_WORK = [
  {
    title: "Chhattisgarh Cricket Premier League (CCPL) & CSCS",
    detail: "Operations, gating and infrastructure management across large-scale cricket league matchdays.",
    tags: ["Sports league", "Gating", "Infrastructure"],
  },
  {
    title: "Raipur Comedy Festival",
    detail: "Central India's biggest comedy festival — on-ground operations and production support.",
    tags: ["Live comedy", "Production"],
  },
  {
    title: "E-Summit NIT Raipur & Chhattisgarh Startup Summit 2025, Durg",
    detail: "Campus and startup summits handled from stage planning to delegate experience.",
    tags: ["Campus", "Summit"],
  },
  {
    title: "ISIE Formula Imperial & Indian Karting Race 2025",
    detail: "Ground operations for motorsport events, from gating to participant movement.",
    tags: ["Motorsport", "Operations"],
  },
  {
    title: "AI Impact Summit 2026, Bharat & AIIMS Raipur programmes",
    detail: "Institutional programme operations and production execution for flagship summits.",
    tags: ["Institutional", "Summit"],
  },
  {
    title: "Weddings, sangeets & private celebrations",
    detail: "Entrance decor, stage and mandap setups, hospitality flow and on-day coordination.",
    tags: ["Weddings", "Decor", "Coordination"],
  },
];

export default function AboutPage() {
  return (
    <SitemapPageShell
      eyebrow="About Eventalogy"
      title="Event planning without the guesswork"
      subtitle="Eventalogy brings venues, production partners and planning tools together so you can compare real options and keep every decision in one place."
      cards={[
        {
          tag: "For customers",
          title: "Plan and compare in one workspace",
          body: "Describe your event, review matching venues and vendor quotes, and see the itemised budget before you commit.",
        },
        {
          tag: "For venues & vendors",
          title: "Clear briefs, fewer calls",
          body: "Partners receive structured requests with dates, guest counts and requirements, and can send quotes from their dashboard.",
        },
        {
          tag: "How we work",
          title: "Plain records, no surprises",
          body: "Quotes, approvals and payment milestones are recorded on each booking so both sides know what is confirmed.",
          href: "/escrow",
          cta: "See how payments work",
        },
      ]}
      note="Eventalogy is based in Raipur, Chhattisgarh and works with venues and production partners across India."
    >
      <div className="mt-16 border-t border-ink/10 pt-10">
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
        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {PAST_WORK.map((event) => (
            <div key={event.title} className="border-t border-ink/10 pt-5">
              <h3 className="font-display text-base font-bold leading-snug tracking-tight text-textPrimary">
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
      </div>
    </SitemapPageShell>
  );
}
