import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown, HelpCircle, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { COMPANY_INFO } from "@/data/legacySiteData";
import PageHero from "@/components/PageHero";
import SupportContactForm from "@/components/SupportContactForm";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Support, FAQs & Contact Us",
  description:
    "Get help from the Eventalogy team via WhatsApp or email, read answers to common questions on planning, quotes and refunds, or send us your event details.",
  alternates: { canonical: "/support" },
  openGraph: {
    title: "Support, FAQs & Contact — Eventalogy",
    description:
      "WhatsApp helpdesk, frequently asked questions on booking & 5–7 business day refunds, and direct event inquiry form.",
    url: `${SITE_URL}/support`,
  },
};

const FAQ_ITEMS = [
  {
    tag: "Planning",
    title: "How do I start an event plan?",
    body: "Open the planning studio and share the date, city, guest count, budget and services you need. You can review and change the plan as you go.",
    href: "/app",
    cta: "Open the planning studio",
  },
  {
    tag: "Quotes",
    title: "How do vendor quotes work?",
    body: "Partners send clear, line-by-line quotes. Compare them side by side and accept only the ones that fit — then pick your payment plan.",
    href: "/browse",
    cta: "Browse Partners",
  },
  {
    tag: "Payments",
    title: "When is a booking marked paid?",
    body: "Only after the payment is verified on our server. Until then the booking shows as payment due.",
    href: "/pricing#payments",
    cta: "See how payments work",
  },
  {
    tag: "Listings",
    title: "How do I list my venue or business?",
    body: "Create a partner account and submit your business details for review. Approved listings appear in the public catalog.",
    href: "/partner",
    cta: "Partner with Eventalogy",
  },
  {
    tag: "Safety checks",
    title: "Are floorplans a safety certificate?",
    body: "No. Floorplan checks are planning aids that flag possible issues like narrow exits. Always confirm final layouts with the venue and qualified professionals.",
    href: "/terms",
    cta: "Read the terms",
  },
  {
    tag: "Refunds",
    title: "What is the refund timeline if I cancel?",
    body: "Cancellation eligibility depends on the partner's written policy and payments already recorded. Once a refund is approved, it is initiated back to your original payment method — bank/UPI credit typically takes 5–7 business days.",
    href: "/terms#refund-policy",
    cta: "Read refund policy",
  },
  {
    tag: "Support",
    title: "How do I reach a person?",
    body: "Message us on WhatsApp with your booking or event reference. We reply there in order during working hours.",
    href: "https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20need%20help.",
    cta: "Open WhatsApp",
  },
];

const SUPPORT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "ContactPage",
      "@id": `${SITE_URL}/support#page`,
      url: `${SITE_URL}/support`,
      name: "Support, FAQs & Contact — Eventalogy",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.title,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.body,
        },
      })),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Support & FAQs", item: `${SITE_URL}/support` },
      ],
    },
  ],
};

export default function SupportPage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(SUPPORT_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="Support & FAQs"
        title="Get help from the Eventalogy team"
        subtitle="WhatsApp is the fastest way to reach us. Browse quick answers below or send us your event details directly."
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="#helpdesk"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Helpdesk
          </a>
          <a
            href="#faqs"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            FAQs
          </a>
          <a
            href="#contact"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Send a message
          </a>
          <a
            href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20need%20help."
            target="_blank"
            rel="noopener noreferrer"
            className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-glow transition"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Chat on WhatsApp</span>
          </a>
        </div>
      </PageHero>

      <div className="mx-auto max-w-6xl space-y-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        {/* Helpdesk */}
        <section id="helpdesk" className="scroll-mt-24">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            Helpdesk
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Direct support channels
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            We do not provide a 24/7 phone line. Messages sent on WhatsApp are answered in order
            during working hours.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  WhatsApp
                </p>
                <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                  +91 80000 93812
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                  For help with an event plan, booking, or listing. Include your booking reference
                  if you have one.
                </p>
              </div>
              <a
                href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20need%20help."
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                Open WhatsApp <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  Data &amp; privacy
                </p>
                <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                  privacy@eventalogy.com
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                  To request a copy, correction or deletion of your personal data, or reach our
                  Grievance Officer.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
                <Link
                  href="/privacy#grievance"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                >
                  Grievance Officer <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/account-deletion"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                >
                  Delete account <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  Policies &amp; refunds
                </p>
                <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                  Terms &amp; Refund Policy
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                  Rules for using Eventalogy, cancellation review steps, 5–7 business day bank
                  settlement timelines and partner terms.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
                <Link
                  href="/terms#refund-policy"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                >
                  Read policy <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/partner-terms"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                >
                  Partner Terms <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  Payments
                </p>
                <h3 className="mt-2 font-display text-base font-bold text-textPrimary">
                  Milestones &amp; settlement
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                  Understand our 4 flexible payment plans and how milestone payments are
                  recorded and verified.
                </p>
              </div>
              <Link
                href="/pricing#payments"
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
              >
                Payment guide <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section id="faqs" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>FAQs</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            Frequently asked questions
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            Straight answers on planning, quotes, payments, listings, floorplan checks and refunds.
          </p>
          <div className="mt-8 divide-y divide-borderLight overflow-hidden rounded-2xl border border-ink/10 bg-surface">
            {FAQ_ITEMS.map((item, idx) => (
              <details key={item.title} open={idx === 0} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-background/60">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                      {item.tag}
                    </span>
                    <h3 className="mt-0.5 font-display text-base font-bold text-textPrimary">
                      {item.title}
                    </h3>
                  </div>
                  <ChevronDown className="h-4 w-4 shrink-0 text-textMuted transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-6 pb-5 text-sm leading-relaxed text-textSecondary">
                  <p>{item.body}</p>
                  {item.href && item.cta && (
                    /^https?:\/\//.test(item.href) ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                      >
                        {item.cta} <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-accent-dark hover:text-textPrimary"
                      >
                        {item.cta} <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* Contact Form */}
        <section id="contact" className="scroll-mt-24 border-t border-ink/10 pt-14">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                  Contact us
                </p>
                <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
                  Talk to the Eventalogy team
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                  Planning an event, listing a venue, or already have a booking? Send us a message
                  and we&apos;ll reply on WhatsApp.
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-borderLight bg-surface p-6 text-sm text-textSecondary">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-goldDark" />
                  <span>{COMPANY_INFO.address}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 shrink-0 text-brand-goldDark" />
                  <a
                    href="https://wa.me/918000093812"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-textPrimary hover:text-brand-goldDark"
                  >
                    +91 80000 93812 (WhatsApp)
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 shrink-0 text-brand-goldDark" />
                  <a
                    href="mailto:support@eventalogy.com"
                    className="font-semibold text-textPrimary hover:text-brand-goldDark"
                  >
                    support@eventalogy.com
                  </a>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-ink/10 pt-3 text-xs text-textSecondary">
                  <a href="mailto:plan@eventalogy.com" className="hover:text-brand-goldDark">
                    <strong className="text-textPrimary">Clients:</strong> plan@eventalogy.com
                  </a>
                  <a href="mailto:partners@eventalogy.com" className="hover:text-brand-goldDark">
                    <strong className="text-textPrimary">Partners:</strong> partners@eventalogy.com
                  </a>
                  <a href="mailto:sponsorship@eventalogy.com" className="hover:text-brand-goldDark">
                    <strong className="text-textPrimary">Sponsorship:</strong> sponsorship@eventalogy.com
                  </a>
                  <a href="mailto:hr@eventalogy.com" className="hover:text-brand-goldDark">
                    <strong className="text-textPrimary">HR / Careers:</strong> hr@eventalogy.com
                  </a>
                  <a href="mailto:privacy@eventalogy.com" className="hover:text-brand-goldDark">
                    <strong className="text-textPrimary">Privacy:</strong> privacy@eventalogy.com
                  </a>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-textSecondary">
                We use your details only to reply to this enquiry. See our{" "}
                <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                  privacy policy
                </Link>
                .
              </p>
            </div>

            <div className="lg:col-span-7">
              <SupportContactForm />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
