import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Planning Studio Technology",
  description:
    "Explore Eventalogy's 2D floor planning, layout issue checks, PDF/SVG/DXF drawing exports and itemised budget and quote comparison tools.",
  alternates: { canonical: "/technology" },
};
import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Layers,
  Ruler,
  Wallet,
} from "lucide-react";

const FEATURES = [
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
    title: "Shareable drawings",
    body: "Floorplans can be exported as PDF, vector files and DXF for CAD tools, so venues and production crews can review the same plan.",
  },
  {
    icon: Wallet,
    title: "Itemised budgets and quotes",
    body: "Costs are grouped by category, and vendor quotes are recorded against the same brief so you can compare them fairly.",
  },
];

export default function TechnologyPage() {
  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Inside the studio"
        title="Planning tools that show their working"
        subtitle="Eventalogy combines floor planning, budget estimates and vendor quotes in one workspace. Here is what the tools do — and what they do not."
      />

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 gap-x-12 gap-y-12 md:grid-cols-2">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="border-t border-ink/10 pt-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                <feature.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-textPrimary">
                {feature.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{feature.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 rounded-[1.6rem] border border-ink/10 bg-surface p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold tracking-tight text-textPrimary">
            What the checks are not
          </h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-textSecondary">
            <li className="flex gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                They are not a structural, fire or electrical certification. A qualified professional
                and the venue must approve the final layout, rigging and power setup.
              </span>
            </li>
            <li className="flex gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Budget figures are estimates until a vendor confirms them in a quote. Final amounts
                appear on the booking and its payment milestones.
              </span>
            </li>
          </ul>
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Plan your event</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/escrow"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
          >
            <span>How payments work</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
