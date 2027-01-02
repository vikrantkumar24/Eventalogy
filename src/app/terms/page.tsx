import type { Metadata } from "next";
import Link from "next/link";
import { Clock, MessageCircle, ShieldCheck } from "lucide-react";
import PageHero from "@/components/PageHero";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Terms of Service & Refund Policy",
  description:
    "Read Eventalogy's Terms of Service, planning fee tiers, milestone payment and ledger rules, cancellation and refund review process, vendor partner terms and grievance contacts.",
  alternates: { canonical: "/terms" },
};

const REFUND_STEPS = [
  {
    icon: Clock,
    title: "1. Submit a cancellation request",
    body: "Request cancellation from your booking page or contact our team with your booking reference. Requests are reviewed against the partner's written policy and payments already recorded.",
  },
  {
    icon: ShieldCheck,
    title: "2. Review & partner confirmation",
    body: "We confirm the eligible refund or adjustment with the booked venue or vendor partner and log the decision, reason and exact rupee amount on your booking record.",
  },
  {
    icon: MessageCircle,
    title: "3. Bank settlement timeline",
    body: "Once approved, online refunds are initiated through Razorpay back to your original payment method. Actual credit timing depends on your bank or UPI provider (typically 5–7 business days after approval).",
  },
];

const TERMS_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/terms#page`,
      url: `${SITE_URL}/terms`,
      name: "Terms of Service & Refund Policy — Eventalogy",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Terms & Refund Policy", item: `${SITE_URL}/terms` },
      ],
    },
  ],
};

export default function TermsOfServicePage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(TERMS_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="Legal"
        title="Terms of Service & Refund Policy"
        subtitle="Effective date: 2 January 2027 · Governing law: India · Jurisdiction: Raipur, Chhattisgarh (subject to non-waivable rights)"
        backHref="/"
        backLabel="Back to home"
      >
        <div className="flex flex-wrap gap-2">
          <a
            href="#terms"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Terms of Service
          </a>
          <a
            href="#refund-policy"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Refund Policy
          </a>
          <Link
            href="/partner-terms"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Partner Terms
          </Link>
        </div>
      </PageHero>

      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div id="terms" className="scroll-mt-24 space-y-9 text-sm leading-relaxed text-textSecondary">
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">1. What Eventalogy is</h2>
            <p>
              <strong>1.1</strong> Eventalogy (India) (&ldquo;Eventalogy&rdquo;, &ldquo;we&rdquo;,
              &ldquo;us&rdquo;) runs a technology and event-planning marketplace website, planning
              studio and mobile app. These Terms of Service govern your use of the website,
              planning studio, checkout and mobile app.
            </p>
            <p>
              <strong>1.2</strong> Eventalogy is not an event organiser, venue, vendor, insurer,
              bank or regulated escrow service. Venues, vendors and production partners are
              independent businesses. They set their own quotes and provide their own services
              under their own responsibility. Eventalogy provides the platform, planning tools,
              records and coordination support described on the site.
            </p>
            <p>
              <strong>1.3</strong> Venue and vendor partners must also accept our{" "}
              <Link href="/partner-terms" className="font-semibold text-brand-goldDark hover:underline">
                Partner Terms
              </Link>
              . Where a partner&apos;s written quote or work order contains specific terms, those
              terms apply to that booking alongside these Terms.
            </p>
            <p>
              <strong>1.4</strong> By using Eventalogy, creating an account, making a payment or
              using the studio or app, you agree to these Terms and our{" "}
              <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                Privacy Policy
              </Link>
              . If you do not agree, please do not use the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">2. Eligibility and accounts</h2>
            <p>
              <strong>2.1</strong> You must be at least 18 years old and legally able to enter
              into a contract under Indian law. The service is not intended for children (anyone
              under 18 under the DPDP Act).
            </p>
            <p>
              <strong>2.2</strong> Give accurate, current and complete information when creating
              an account, submitting an event brief, accepting a quote or onboarding a business.
              Keep your login credentials private and tell us promptly about unauthorised use.
            </p>
            <p>
              <strong>2.3</strong> If you use Eventalogy for a company, partnership or other
              organisation, you confirm that you are authorised to accept these Terms for it.
            </p>
            <p>
              <strong>2.4</strong> You may request account deletion through the Partner app
              (Profile → Delete account → Request deletion, when the option is available) or by
              following our{" "}
              <Link href="/account-deletion" className="font-semibold text-brand-goldDark hover:underline">
                Account Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">3. Planning studio, outputs and checks</h2>
            <p>
              <strong>3.1</strong> Floorplans, 3D layouts, budgets, bills of materials, schedules,
              checklists and other files generated in the studio are planning aids. They are not
              licensed engineering, structural, fire, electrical or legal certification, and they
              are not a guarantee that a layout, load, rigging plan or event complies with building
              codes, fire rules, venue rules or any law.
            </p>
            <p>
              <strong>3.2</strong> Layout checks and flags (such as a narrow exit, overlap or
              capacity note) are automated or admin review prompts for human review only. Before
              booking, load-in or production, you and your vendors must confirm layout, load-in,
              power, rigging, fire safety and accessibility requirements with the venue, licensed
              engineers and competent authorities.
            </p>
            <p>
              <strong>3.3</strong> AI-assisted outputs may be incomplete or wrong. Review every
              plan, budget, quantity and checklist before relying on it or sending it to a partner.
            </p>
            <p>
              <strong>3.4</strong> Published starter plans, catalog starting prices and package
              examples are price signals and planning examples only. They are not binding quotes.
              A binding price comes from the specific written quote or work order accepted for your
              event.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">4. Planning fees</h2>
            <p>
              <strong>4.1</strong> Eventalogy charges the client a one-time planning fee based on
              the event value tier shown at checkout:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Tier 1</strong> (event value under ₹2,00,000): <strong>₹4,999</strong> —
                2D planning only.
              </li>
              <li>
                <strong>Tier 2</strong> (event value ₹2,00,000 to under ₹5,00,000):{" "}
                <strong>₹9,999</strong> — 3D available as an optional add-on or selection where
                offered.
              </li>
              <li>
                <strong>Tier 3</strong> (event value ₹5,00,000 and above): <strong>₹19,999</strong>{" "}
                — 3D included.
              </li>
            </ul>
            <p>
              <strong>4.2</strong> The fee shown at checkout is the applicable fee for that order.
              It is billed to the client separately and is never deducted from a vendor&apos;s
              accepted quote.
            </p>
            <p>
              <strong>4.3</strong> There is no listing fee and no signup fee for venue or vendor
              partners, and Eventalogy does not take a commission from a vendor. The vendor
              receives 100% of the accepted quote, subject to refunds, chargebacks, adjustments or
              statutory deductions that apply.
            </p>
            <p>
              <strong>4.4</strong> Taxes and GST are not currently configured on platform invoices.
              The tax treatment of platform fees and the invoicing format will be updated when GST
              invoicing is configured. Vendors are responsible for their own taxes and GST on
              their services.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">5. Quotes, work orders and payment opening</h2>
            <p>
              <strong>5.1</strong> A vendor sets its own quote. When a vendor accepts a work order
              and the client accepts the quote, the agreed scope, amount and milestones are recorded
              on the booking.
            </p>
            <p>
              <strong>5.2</strong> Payment for a vendor&apos;s work opens only after the vendor
              accepts the work order. Before acceptance, a request is only an enquiry or draft and
              no payment should be sent outside the platform.
            </p>
            <p>
              <strong>5.3</strong> Work orders sent to onboarded partners are expected to be
              answered within the response windows in the Partner Terms (currently 24 hours for
              onboarding/enquiries and 36 hours for client-supplied external contacts, as described
              there). If a request expires, we may reassign it or ask you to choose another partner.
              We do not guarantee that any partner will accept a request or that an event will be
              booked.
            </p>
            <p>
              <strong>5.4</strong> Clients may add their own external venue/vendor contacts who are
              not onboarded partners. Eventalogy may share the work order with them, but it cannot
              control or guarantee their response, documents, quality or conduct. Any booking with
              an external contact is directly at the client&apos;s risk unless that contact accepts
              our Partner Terms.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">6. Payment schedules, milestones and platform ledger</h2>
            <p>
              <strong>6.1</strong> Clients choose a payment schedule at checkout. The supported
              schedules are:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>30-50-20</strong> (default): 30% booking, 50% production, 20% completion;</li>
              <li><strong>80-20</strong>: 80% booking, 20% completion;</li>
              <li><strong>50-50</strong>: 50% booking, 50% completion;</li>
              <li><strong>100%</strong>: full payment at once;</li>
              <li><strong>25-50-25</strong> (legacy): still supported for existing or legacy flows.</li>
            </ul>
            <p>
              <strong>6.2</strong> These percentages describe the client&apos;s payment timing
              against the booking amount. They are not a promise that a vendor has started
              production or that a milestone has been earned. The work order and completion records
              show what stage applies.
            </p>
            <p>
              <strong>6.3</strong> Online payments are collected through our payment partner
              Razorpay. A payment is marked paid only after Razorpay&apos;s response is verified on
              our server. Eventalogy records each milestone, payment, approval, refund and
              settlement on a platform milestone ledger.
            </p>
            <p>
              <strong>6.4</strong> The milestone ledger is a record-keeping feature. It is not a
              regulated escrow account, nodal account or trust account, and we do not hold client
              money as a trustee or pay interest. Payments are collected by Razorpay and, when
              configured, vendor settlements may be made through RazorpayX. Vendor payouts may be
              delayed or may not be live until the payout integration and vendor payout details are
              fully configured.
            </p>
            <p>
              <strong>6.5</strong> Change orders approved by the event owner add the approved
              difference to the final unpaid milestone. Paid milestones are not re-opened or
              increased by a later change order; any refund or credit for a reduction is reviewed
              separately under the refund policy.
            </p>
            <p>
              <strong>6.6</strong> You authorise us and Razorpay to process the amounts you approve
              at checkout, and you agree to pay any applicable bank, card, UPI or payment gateway
              charges shown at checkout or in the quote.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">7. User obligations and acceptable use</h2>
            <p>
              <strong>7.1</strong> You must:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>provide accurate event, contact, business and payment information;</li>
              <li>upload only content and documents you own or have permission to share;</li>
              <li>use other people&apos;s data only for the event you are planning;</li>
              <li>follow venue rules, safety rules and applicable law;</li>
              <li>review quotes, work orders, change orders and payment amounts before approving them.</li>
            </ul>
            <p>
              <strong>7.2</strong> You must not:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>upload unlawful, abusive, obscene, defamatory, infringing or malware content;</li>
              <li>impersonate another person or business, or submit fake bookings, fake documents or fake reviews;</li>
              <li>scrape, reverse engineer, overload, probe or bypass the platform&apos;s security or payment checks;</li>
              <li>use the platform to harass, spam or send unsolicited marketing to other users;</li>
              <li>ask or pressure anyone to pay outside the platform to avoid records or fees;</li>
              <li>organise unsafe rigging, overcrowding, fire hazards or anything that breaks venue or authority rules.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">8. Venue and vendor partners</h2>
            <p>
              <strong>8.1</strong> Partners are independent businesses, not employees, agents or
              partners of Eventalogy. They are responsible for their own licences, staff, taxes,
              insurance, safety, equipment, services and conduct.
            </p>
            <p>
              <strong>8.2</strong> Our admin review and &ldquo;verified&rdquo; badge mean that we
              reviewed the documents or details submitted at that time. It is not a government
              certification, a guarantee of quality, financial standing or safety, or a continuing
              audit. Licences and availability can change; confirm current details before paying.
            </p>
            <p>
              <strong>8.3</strong> Partner onboarding, fees, payments, data use, suspension and
              termination are governed by the{" "}
              <Link href="/partner-terms" className="font-semibold text-brand-goldDark hover:underline">
                Partner Terms
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">9. Content, intellectual property and licence</h2>
            <p>
              <strong>9.1</strong> Eventalogy owns the platform, software, design, text, logos,
              planning tools and underlying technology. These Terms do not transfer ownership of
              our intellectual property to you.
            </p>
            <p>
              <strong>9.2</strong> You keep ownership of the content you upload (such as business
              details, portfolio images, event briefs, plans and documents). You grant Eventalogy a
              non-exclusive, royalty-free licence to host, copy, process, display, share with
              relevant clients/partners on the platform, create backups and use the content only as
              needed to operate, support and improve the service.
            </p>
            <p>
              <strong>9.3</strong> Public partner listings may be displayed in the catalog, search
              results and event suggestions. We do not use private event content or private
              documents for public marketing without your permission.
            </p>
            <p>
              <strong>9.4</strong> You confirm that your content does not infringe any
              third-party copyright, trademark, privacy or other rights, and that you have consent
              from people shown in photos or videos you upload.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">10. Third-party links and services</h2>
            <p>
              <strong>10.1</strong> The platform links to or uses third-party services such as
              Razorpay, Firebase/Google, WhatsApp/Meta, maps, AI providers and partner websites.
              We do not control their services, and their own terms and privacy policies apply.
              We are not responsible for third-party outages, acts or omissions except to the extent
              the law requires.
            </p>
            <p>
              <strong>10.2</strong> Our{" "}
              <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                Privacy Policy
              </Link>{" "}
              explains how personal data is handled across these services.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">11. Suspension and termination</h2>
            <p>
              <strong>11.1</strong> We may suspend, restrict or terminate an account or listing if
              we reasonably believe these Terms, the Partner Terms or the law have been breached,
              or if there is fraud, abuse, a safety risk, a payment dispute or a legal requirement.
              Where it is safe and practical, we will give notice and a chance to respond.
            </p>
            <p>
              <strong>11.2</strong> You may stop using the service at any time. Existing work
              orders, payment obligations, refund reviews and disputes continue until resolved.
            </p>
            <p>
              <strong>11.3</strong> After closure, data is handled as described in the Privacy
              Policy and on our{" "}
              <Link href="/account-deletion" className="font-semibold text-brand-goldDark hover:underline">
                Account Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">12. Disclaimers and limitation of liability</h2>
            <p>
              <strong>12.1</strong> The platform, planning tools and records are provided on an
              &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis, to the extent permitted by
              law. We do not guarantee uninterrupted, error-free or secure availability, or that any
              partner will accept a request, perform on time, meet a particular standard or obtain
              a permit or approval.
            </p>
            <p>
              <strong>12.2</strong> To the extent permitted by law, Eventalogy is not liable for
              indirect, incidental, special or consequential losses, loss of profit, loss of
              business, loss of event data or losses caused by a venue, vendor, external contact,
              payment provider or other third party.
            </p>
            <p>
              <strong>12.3</strong> Nothing in these Terms excludes or limits any right or remedy
              you have under the Consumer Protection Act, 2019 or any other Indian law that cannot
              be waived by contract, or our liability for fraud, wilful misconduct or anything else
              the law does not allow us to exclude.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">13. Indemnity</h2>
            <p>
              <strong>13.1</strong> To the extent permitted by law, you agree to indemnify and hold
              Eventalogy, its directors, employees and agents harmless from claims, losses,
              penalties and reasonable costs arising from your breach of these Terms, unlawful
              content you upload, misuse of the platform or violation of another person&apos;s
              rights. This does not cover claims caused by Eventalogy&apos;s own negligence, wilful
              misconduct or breach, and it does not reduce your statutory consumer rights.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">14. Cancellations and disputes</h2>
            <p>
              <strong>14.1</strong> Cancellation and refund requests for venue or vendor bookings
              are reviewed against the partner&apos;s written cancellation policy agreed in the
              quote or work order and against payments already recorded for the booking. See the{" "}
              <a href="#refund-policy" className="font-semibold text-brand-goldDark hover:underline">
                Refund Policy below
              </a>
              .
            </p>
            <p>
              <strong>14.2</strong> Raise a dispute first with the other party through the booking
              or event workspace. If it is not resolved, contact Eventalogy with the booking
              reference and supporting details (messages, photos, invoices, approval records) so
              our team can review the platform record and help facilitate a resolution. We are not
              a court or arbitrator, and our review does not take away either party&apos;s legal
              remedies.
            </p>
          </section>

          {/* Merged Refund & Cancellation Policy */}
          <section id="refund-policy" className="scroll-mt-24 space-y-6 border-t border-ink/10 pt-12">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Cancellation &amp; refunds
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
                15. Refund &amp; Cancellation Policy
              </h2>
              <p className="mt-2 text-sm text-textSecondary">
                Clear expectations for planning fee refunds, booking cancellations, eligibility
                review and bank settlement timelines.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {REFUND_STEPS.map((step) => (
                <div key={step.title} className="rounded-2xl border border-ink/10 bg-surface p-5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-base font-bold text-textPrimary">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-textSecondary">{step.body}</p>
                </div>
              ))}
            </div>

            <div className="space-y-4 rounded-2xl border border-ink/10 bg-white p-6">
              <h3 className="font-display text-base font-bold text-textPrimary">
                Planning fee: cancellation and refunds
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  The planning fee is charged for digital planning, 2D/3D design and advisor work.
                  Once planning work, a 3D design or advisor time for your chosen tier has been
                  delivered, the fee is generally non-refundable, except where required by
                  applicable law.
                </li>
                <li>
                  If you cancel before any planning work for that order has started, email{" "}
                  <a href="mailto:privacy@eventalogy.com" className="font-semibold text-brand-goldDark hover:underline">
                    privacy@eventalogy.com
                  </a>{" "}
                  with your order reference and we will review it.
                </li>
                <li>
                  We will review genuine cases such as a duplicate or unauthorised charge, a payment
                  captured without a completed order, or a paid feature that was not delivered. We
                  may ask for payment details and screenshots. Approved refunds follow the same
                  Razorpay and bank timeline below.
                </li>
                <li>
                  The planning fee is separate from vendor quotes. It is not held in escrow and is
                  not a deposit towards a vendor&apos;s booking amount.
                </li>
              </ul>
            </div>

            <div className="space-y-4 rounded-2xl border border-ink/10 bg-white p-6">
              <h3 className="font-display text-base font-bold text-textPrimary">
                Vendor booking cancellations
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  Refund eligibility for a venue or vendor booking depends on that partner&apos;s
                  written cancellation terms agreed in the quote or work order, the payments
                  already recorded and applicable law. We review each request against those terms;
                  we do not invent a separate refund entitlement that the partner has not agreed.
                </li>
                <li>
                  Payment gateway fees or non-refundable vendor commitments already incurred (such
                  as custom fabrication, confirmed date holds or third-party bookings) may be
                  deducted only where stated in the quote or permitted by law.
                </li>
                <li>
                  Once approved, refunds are processed back to the original payment source through
                  Razorpay; bank/UPI processing generally takes <strong>5–7 business days</strong>{" "}
                  after approval. Your bank or UPI provider may take longer.
                </li>
                <li>
                  If a booking is cancelled after a change order, the approved change order and the
                  original quote are both considered when calculating any refund or balance.
                </li>
              </ul>
            </div>

            <div className="space-y-3 rounded-2xl border border-ink/10 bg-white p-6">
              <h3 className="font-display text-base font-bold text-textPrimary">
                Important notes on refund timelines
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  Refund eligibility depends on the specific venue or vendor partner&apos;s written
                  cancellation terms agreed at the time of booking.
                </li>
                <li>
                  Payment gateway fees or non-refundable vendor commitments already incurred (such as
                  custom fabrication or confirmed date holds) may be deducted where stated in the
                  quote.
                </li>
                <li>
                  Once approved, refunds are processed back to the original payment source; bank/UPI
                  processing generally takes <strong>5–7 business days</strong>.
                </li>
                <li>
                  For escalations, contact our{" "}
                  <Link
                    href="/privacy#grievance"
                    className="font-semibold text-brand-goldDark hover:underline"
                  >
                    Grievance Officer
                  </Link>{" "}
                  at{" "}
                  <a
                    href="mailto:privacy@eventalogy.com"
                    className="font-semibold text-brand-goldDark hover:underline"
                  >
                    privacy@eventalogy.com
                  </a>{" "}
                  with your booking reference and supporting documents.
                </li>
              </ul>
            </div>
          </section>

          <section className="space-y-3 border-t border-ink/10 pt-8">
            <h2 className="text-xl font-bold text-textPrimary">16. Governing law and jurisdiction</h2>
            <p>
              <strong>16.1</strong> These Terms are governed by the laws of India. Subject to any
              non-waivable right to approach a consumer forum, regulator or statutory authority in
              your place of residence, disputes are subject to the exclusive jurisdiction of the
              courts at Raipur, Chhattisgarh, India.
            </p>
            <p>
              <strong>16.2</strong> Before starting court proceedings, please raise the issue with
              our Grievance Officer so we can try to resolve it.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">17. Changes, severability and entire agreement</h2>
            <p>
              <strong>17.1</strong> We may update these Terms when the product or law changes. The
              effective date at the top will change, and we will give notice of material changes by
              email or a prominent platform notice where required. Continued use after the effective
              date means you accept the updated Terms.
            </p>
            <p>
              <strong>17.2</strong> If any part of these Terms is held to be unenforceable, the rest
              continues to apply. Our failure to enforce a provision is not a waiver.
            </p>
            <p>
              <strong>17.3</strong> These Terms, the Privacy Policy, the Partner Terms (for
              partners) and any accepted quote or work order form the entire agreement between you
              and Eventalogy about the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">18. Grievance Officer and contact</h2>
            <p>
              <strong>18.1</strong> For complaints, questions or notices under these Terms, contact
              our Grievance Officer:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Grievance Officer (designation), Eventalogy, Raipur, Chhattisgarh, India</strong>
              </li>
              <li>
                Email:{" "}
                <a
                  href="mailto:privacy@eventalogy.com"
                  className="font-semibold text-brand-goldDark hover:underline"
                >
                  privacy@eventalogy.com
                </a>
              </li>
              <li>
                Phone / WhatsApp:{" "}
                <a
                  href="https://wa.me/918000093812"
                  className="font-semibold text-brand-goldDark hover:underline"
                >
                  +91 80000 93812
                </a>
              </li>
            </ul>
            <p>
              We aim to acknowledge messages within 24–48 hours on working days and resolve them
              within the timelines applicable under the Information Technology Rules, 2021, the
              Consumer Protection (E-Commerce) Rules, 2020 and the DPDP Rules, 2025. For privacy
              requests, see the{" "}
              <Link href="/privacy#grievance" className="font-semibold text-brand-goldDark hover:underline">
                Privacy Policy grievance section
              </Link>
              .
            </p>
            <p>
              See also our{" "}
              <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                Privacy Policy
              </Link>
              ,{" "}
              <Link href="/partner-terms" className="font-semibold text-brand-goldDark hover:underline">
                Partner Terms
              </Link>
              ,{" "}
              <Link href="/account-deletion" className="font-semibold text-brand-goldDark hover:underline">
                Account Deletion page
              </Link>{" "}
              and{" "}
              <Link href="/pricing#payments" className="font-semibold text-brand-goldDark hover:underline">
                how payments work
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
