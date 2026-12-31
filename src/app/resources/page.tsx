import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckSquare, Cpu, Layers, ShieldCheck, Wallet } from "lucide-react";
import PageHero from "@/components/PageHero";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Event Planning Resources — Notes, Guides & Checklists",
  description:
    "Practical event planning guides, run-of-show checklists, how teams plan weddings and summits on Eventalogy, and links to our MCP developer tools.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "Event Planning Resources — Guides, Examples & Checklists",
    description:
      "Compare vendor quotes like-for-like, plan venue power and load-in, and use practical run-of-show checklists for your next event.",
    url: `${SITE_URL}/resources`,
  },
};

const PLANNING_NOTES = [
  {
    tag: "Budget",
    title: "Three questions before you accept a quote",
    body: "What's included, what's extra, and when is each payment due? Always compare the full line-by-line total — never just the starting price.",
  },
  {
    tag: "Venues",
    title: "Check power and access for large setups",
    body: "Ask the venue about available power load, load-in times and lift or ramp access for your audio, lighting and staging plan.",
  },
  {
    tag: "Schedule",
    title: "Build a run of show you can actually follow",
    body: "List load-in, soundcheck, doors, main programme and pack-down with times and owners, then share it with every vendor.",
  },
];

const HOW_TEAMS_PLAN = [
  {
    tag: "Corporate events",
    title: "Summits and launches",
    body: "Collect venue options, stage and AV quotes and a clear budget in one brief before confirming anything.",
  },
  {
    tag: "Weddings & sangeets",
    title: "Multi-day celebrations",
    body: "Keep venue, catering, decor and production quotes together, with dates and guest counts in one place.",
  },
  {
    tag: "Concerts & fests",
    title: "Stages, sound and power",
    body: "Put stage, audio, lighting and power requirements in a shared plan that vendors can quote against.",
  },
];

const CHECKLISTS = [
  {
    tag: "Event brief",
    title: "What to include",
    body: "Date, city, venue preference, guest count, budget range, services you need, and any must-have requirements.",
  },
  {
    tag: "Run of show",
    title: "Basic schedule blocks",
    body: "Load-in, soundcheck, guest entry, main programme, vendor meal breaks and pack-down — each with a time and a responsible person.",
  },
  {
    tag: "Quotes",
    title: "Compare like with like",
    body: "Ask every vendor the same scope questions and check what is included, what is extra and when payment is due.",
  },
];

const RESOURCES_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": `${SITE_URL}/resources#page`,
      url: `${SITE_URL}/resources`,
      name: "Event Planning Resources — Notes, Guides & Checklists",
      description:
        "Practical event planning guides, checklists and workspace examples from Eventalogy.",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Resources", item: `${SITE_URL}/resources` },
      ],
    },
  ],
};

export default function ResourcesPage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(RESOURCES_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="Resources"
        title="Guides, examples & planning checklists"
        subtitle="Everything worth checking before you book a venue, accept a vendor quote or finalise a show-day schedule — all in one place."
      >
        <nav aria-label="Resource sections" className="flex flex-wrap gap-2">
          <a
            href="#blog"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Planning notes
          </a>
          <a
            href="#case-studies"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            How teams plan
          </a>
          <a
            href="#templates"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Checklists
          </a>
          <Link
            href="/releases"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            MCP &amp; Releases →
          </Link>
        </nav>
      </PageHero>

      <div className="mx-auto max-w-6xl space-y-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        {/* Planning notes (#blog) */}
        <section id="blog" className="scroll-mt-24">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Planning notes</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Event planning notes
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Practical things worth checking before you book a venue, accept a vendor quote or
            finalise a schedule. General guidance, not a substitute for advice from your venue or a
            qualified professional.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PLANNING_NOTES.map((item) => (
              <article
                key={item.title}
                className="rounded-2xl border border-ink/10 bg-surface p-6 transition-shadow hover:shadow-sm"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  {item.tag}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold leading-snug text-textPrimary">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How teams plan (#case-studies) */}
        <section id="case-studies" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <Layers className="h-3.5 w-3.5" />
            <span>How teams plan</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Ways teams plan with Eventalogy
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Examples of how the workspace fits different kinds of events. We do not publish customer
            names or budgets without permission.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_TEAMS_PLAN.map((item) => (
              <div key={item.title} className="rounded-2xl border border-ink/10 bg-surface p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  {item.tag}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold text-textPrimary">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Checklists (#templates) */}
        <section id="templates" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <CheckSquare className="h-3.5 w-3.5" />
            <span>Checklists &amp; templates</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Checklists to use before you send a brief
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Use these lists as a guide, or start a brief in the planning studio and the plan will
            fill in the structure for you.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {CHECKLISTS.map((item) => (
              <div key={item.title} className="rounded-2xl border border-ink/10 bg-surface p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  {item.tag}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold text-textPrimary">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related tools & hubs */}
        <section className="border-t border-ink/10 pt-14">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
            Connected guides &amp; tools
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Link
              href="/pricing#payments"
              className="group rounded-2xl border border-ink/10 bg-surface p-6 transition hover:border-accent"
            >
              <ShieldCheck className="h-5 w-5 text-accent-dark" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                How payments work
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">
                Understand our 4 flexible payment models (80-20, 30-50-20, 50-50, 100%) and milestone
                verification.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark">
                Read payment guide <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              href="/pricing#cost-guide"
              className="group rounded-2xl border border-ink/10 bg-surface p-6 transition hover:border-accent"
            >
              <Wallet className="h-5 w-5 text-accent-dark" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                Event cost guide
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">
                See how budgets split across venue, production, decor and catering before booking.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark">
                Open cost guide <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              href="/releases"
              className="group rounded-2xl border border-ink/10 bg-surface p-6 transition hover:border-accent"
            >
              <Cpu className="h-5 w-5 text-accent-dark" />
              <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                MCP server &amp; connectors
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">
                Download @eventology/mcp packages, 7 client config presets, and remote endpoint setup.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-accent-dark">
                Open releases <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
