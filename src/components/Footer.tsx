"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail, MapPin, MessageCircle, Phone, Sparkles } from "lucide-react";

const FOOTER_LINKS = [
  {
    title: "Product",
    links: [
      { label: "Our Services", href: "/services" },
      { label: "Partners", href: "/browse" },
      { label: "Cost Estimate", href: "/pricing#cost-guide" },
      { label: "Stud AI", href: "/app#stud-ai" },
      { label: "Create Your Event", href: "/app" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog & Newsroom", href: "/resources#blog" },
      { label: "Case Studies", href: "/resources#case-studies" },
      { label: "Event Templates", href: "/resources#templates" },
      { label: "How payments work", href: "/pricing#payments" },
      { label: "Refund Policy", href: "/terms#refund-policy" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about#story" },
      { label: "Our Team", href: "/about#team" },
      { label: "Careers", href: "/about#careers" },
      { label: "Partner With Us", href: "/partner" },
      { label: "Testimonials", href: "/about#reviews" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Helpdesk", href: "/support#helpdesk" },
      { label: "FAQs", href: "/support#faqs" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
      { label: "Partner Terms", href: "/partner-terms" },
      { label: "Account Deletion", href: "/account-deletion" },
    ],
  },
];

export default function Footer() {
  const pathname = usePathname();
  if (pathname?.startsWith("/masoom-sharma")) return null;

  return (
    <footer className="relative z-10 overflow-hidden bg-ink px-4 pb-28 pt-16 text-slate-300 sm:px-6 md:pb-12 lg:px-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 300px at 8% 18%, rgba(212,175,55,0.14) 0%, transparent 72%), radial-gradient(circle 300px at 92% 92%, rgba(197,155,39,0.12) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl space-y-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand */}
          <div className="space-y-5 lg:col-span-4">
            <Link href="/" className="inline-flex items-center" aria-label="Eventalogy home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/eventalogy-logo.png"
                alt="Eventalogy — India ka apna event platform"
                className="h-12 w-auto object-contain brightness-0 invert"
              />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-slate-300">
              Plan your event with venue &amp; vendor partners and a clear budget — with 4 flexible
              payment plans
              and support on event day.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20would%20like%20to%20plan%20an%20event."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>WhatsApp</span>
              </a>
              <a
                href="mailto:plan@eventalogy.com?subject=Event%20planning%20enquiry"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Mail className="h-3.5 w-3.5 text-accent" />
                <span>plan@eventalogy.com</span>
              </a>
            </div>
            <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-300 sm:grid-cols-2">
              <a href="mailto:plan@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">Clients:</span> plan@eventalogy.com
              </a>
              <a href="mailto:partners@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">Partners:</span> partners@eventalogy.com
              </a>
              <a href="mailto:sponsorship@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">Sponsorship:</span> sponsorship@eventalogy.com
              </a>
              <a href="mailto:hr@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">HR / Careers:</span> hr@eventalogy.com
              </a>
              <a href="mailto:privacy@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">Privacy:</span> privacy@eventalogy.com
              </a>
              <a href="mailto:support@eventalogy.com" className="hover:text-white">
                <span className="font-semibold text-slate-400">Support:</span> support@eventalogy.com
              </a>
            </div>
            <div className="space-y-1.5 text-xs text-slate-300">
              <p className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-accent" />
                +91 7217895106
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-accent" />
                NIT Raipur, GE Road, Raipur, Chhattisgarh
              </p>
            </div>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
            {FOOTER_LINKS.map((group) => (
              <div key={group.title}>
                <h3 className="mb-3.5 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-white">
                  {group.title}
                </h3>
                <ul className="space-y-2.5 text-xs sm:text-[13px]">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-slate-400 transition-colors hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-accent" />
            <p className="text-xs text-slate-300">
              Based in Raipur · Working across India
            </p>
          </div>
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-white"
          >
            Plan your event
          </Link>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-300 sm:flex-row sm:items-center">
          <p>
            &copy; {new Date().getFullYear()} Eventalogy International Pvt Ltd. All rights reserved.
            <span className="hidden text-slate-400 sm:inline"> · CIN: U56210CT2026PTC021046</span>
          </p>
          <div className="flex flex-wrap items-center gap-5 md:pr-16">
            <Link href="/partner" className="font-semibold text-[#F5D77A] transition-colors hover:text-white">
              Join as a Partner
            </Link>
            <Link href="/terms#refund-policy" className="text-slate-300 transition-colors hover:text-white">
              Refund Policy
            </Link>
            <Link href="/privacy#grievance" className="text-slate-300 transition-colors hover:text-white">
              Grievance Officer
            </Link>
            <Link href="/terms" className="text-slate-300 transition-colors hover:text-white">
              Terms
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("eventalogy:open-consent"))}
              className="text-slate-300 transition-colors hover:text-white"
            >
              Cookie settings
            </button>
            <Link href="/privacy" className="text-slate-300 transition-colors hover:text-white">
              Privacy
            </Link>
            <Link href="/pricing#payments" className="text-slate-300 transition-colors hover:text-white">
              How payments work
            </Link>
            <Link href="/releases" className="text-slate-400 transition-colors hover:text-white">
              Releases
            </Link>
            <Link href="/download" className="text-slate-400 transition-colors hover:text-white">
              App downloads
            </Link>
            <Link href="/competition" className="text-slate-300 transition-colors hover:text-white">
              Competition demo
            </Link>
            <Link href="/admin" className="text-slate-400 transition-colors hover:text-white">
              Admin console
            </Link>
            <a href="/llms.txt" className="text-slate-300 transition-colors hover:text-white">
              llms.txt
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
