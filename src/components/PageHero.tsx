import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PageHero({
  eyebrow,
  title,
  subtitle,
  backHref,
  backLabel = "Back to home",
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  backHref?: string;
  backLabel?: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-ink/10 bg-background">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 340px at 10% 12%, rgba(212,175,55,0.14) 0%, transparent 72%), radial-gradient(circle 360px at 92% 20%, rgba(197,155,39,0.10) 0%, transparent 72%)",
        }}
      />
      <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        {backHref && (
          <Link
            href={backHref}
            className="mb-6 inline-flex items-center gap-1.5 text-xs font-bold text-accent-dark transition-colors hover:text-textPrimary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        )}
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
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}
