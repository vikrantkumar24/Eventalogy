import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle, Sparkles } from "lucide-react";

interface SitemapCard {
  title: string;
  body: string;
  tag?: string;
  href?: string;
  cta?: string;
}

interface SitemapPageProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  cards: SitemapCard[];
  ctaLabel?: string;
  ctaHref?: string;
  note?: string;
  children?: ReactNode;
}

export default function SitemapPageShell({
  eyebrow,
  title,
  subtitle,
  cards,
  ctaLabel = "Plan your event",
  ctaHref = "/#quick-brief",
  note,
  children,
}: SitemapPageProps) {
  return (
    <div className="bg-background text-textPrimary">
      <section className="relative overflow-hidden border-b border-ink/10 bg-background">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 340px at 10% 12%, rgba(212,175,55,0.14) 0%, transparent 72%), radial-gradient(circle 360px at 92% 20%, rgba(197,155,39,0.10) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-textSecondary shadow-sm">
            <span className="h-2 w-2 rounded-full bg-accent" />
            {eyebrow}
          </span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-textPrimary sm:text-5xl lg:text-[3.4rem]">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-textSecondary sm:text-lg">
            {subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={ctaHref}
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
            >
              <Sparkles className="h-4 w-4" />
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/browse"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
            >
              <span>Browse venues &amp; vendors</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 gap-x-12 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const inner = (
              <>
                {card.tag && (
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                    {card.tag}
                  </p>
                )}
                <h2 className="mt-2.5 font-display text-xl font-bold leading-snug tracking-tight text-textPrimary">
                  {card.title}
                </h2>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-textSecondary">
                  {card.body}
                </p>
                {card.href && (
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-accent-dark transition-colors group-hover:text-textPrimary">
                    {card.cta || "Read more"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </>
            );

            if (card.href) {
              return (
                <Link
                  key={card.title}
                  href={card.href}
                  className="group flex flex-col border-t border-ink/10 pt-6 transition-colors hover:border-accent"
                >
                  {inner}
                </Link>
              );
            }

            return (
              <div key={card.title} className="flex flex-col border-t border-ink/10 pt-6">
                {inner}
              </div>
            );
          })}
        </div>

        {note && (
          <p className="mt-12 max-w-3xl border-l-2 border-accent/50 pl-4 text-sm leading-relaxed text-textSecondary">
            {note}
          </p>
        )}

        {children}
      </section>

      <section className="border-t border-ink/10 bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-4 py-12 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <h2 className="font-display text-xl font-bold text-textPrimary">
              Still have a question?
            </h2>
            <p className="mt-1 text-sm text-textSecondary">
              Message us on WhatsApp and we&apos;ll reply there, or start with a quick brief.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/#quick-brief"
              className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-dark"
            >
              Plan your event
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20have%20a%20question."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
