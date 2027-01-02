import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Partner Terms",
  description:
    "Terms for venues and vendors onboarding and working with Eventalogy: verification and documents, no listing fee or commission, response windows, payment and settlement rules, safety obligations, data protection and termination.",
  alternates: { canonical: "/partner-terms" },
};

const linkClass = "font-semibold text-brand-goldDark hover:underline";

export default function PartnerTermsPage() {
  return (
    <div className="min-h-screen bg-background text-textPrimary">
      <PageHero
        eyebrow="Legal · Venues & Vendors"
        title="Eventalogy Partner Terms"
        subtitle="Effective date: 2 January 2027 · For venue and vendor partners using the Eventalogy Partner app and platform"
        backHref="/partner"
        backLabel="Back to Partner page"
      >
        <div className="flex flex-wrap gap-2">
          <a
            href="#onboarding"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Onboarding & documents
          </a>
          <a
            href="#payments"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Fees & payments
          </a>
          <Link
            href="/terms"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Client Terms
          </Link>
        </div>
      </PageHero>

      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="space-y-8 rounded-[1.8rem] border border-ink/10 bg-white p-6 text-sm leading-relaxed text-textSecondary shadow-sm sm:p-10">
          <section className="space-y-3">
            <p className="rounded-2xl border border-ink/10 bg-surface p-4 text-xs leading-relaxed">
              <strong className="text-textPrimary">Plain note:</strong> These Partner Terms are a
              practical business agreement, not a claim that every clause is guaranteed to be
              enforceable in court. Nothing here takes away rights you have under Indian law that
              cannot be waived. Please read them with your own adviser if needed.
            </p>
            <p>
              These Partner Terms apply to every venue, vendor, production partner, crew or event
              service business (&ldquo;Partner&rdquo;, &ldquo;you&rdquo;) that creates an account or
              accepts a work order on Eventalogy. They sit alongside our{" "}
              <Link href="/terms" className={linkClass}>
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className={linkClass}>
                Privacy Policy
              </Link>
              . By registering or accepting a work order, you agree to these Partner Terms.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">1. Eligibility and business capacity</h2>
            <p>
              <strong>1.1</strong> You must be at least 18 years old and legally able to provide
              your services in India. You confirm that you own or are authorised to represent the
              business you register, and that you have all licences, registrations and permits
              needed for the services you offer.
            </p>
            <p>
              <strong>1.2</strong> You are an independent business. Nothing in these Partner Terms
              makes you an employee, agent, franchisee, joint venturer or legal partner of
              Eventalogy.
            </p>
            <p>
              <strong>1.3</strong> If you use subcontractors, crew or third-party equipment, you
              remain responsible for their work, conduct, documents, safety and payments.
            </p>
          </section>

          <section id="onboarding" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">2. Onboarding, documents and verification</h2>
            <p>
              <strong>2.1</strong> You must give accurate, complete and current business
              information and documents. Depending on your business and services, this can include:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>owner/contact identity proof and business contact details;</li>
              <li>GST registration certificate, or a declaration where GST is not applicable;</li>
              <li>trade licence or shop and establishment registration where applicable;</li>
              <li>company registration documents (CIN, incorporation or partnership deed) for companies and firms;</li>
              <li>FSSAI licence for food/catering, PSRA permission where applicable, DGCA or drone permissions where relevant, vehicle RC for transport, fire permission/NOC or venue documents where relevant;</li>
              <li>ownership, lease or venue permission documents where you list a space;</li>
              <li>portfolio images, equipment lists, rate cards and inventory details.</li>
            </ul>
            <p>
              <strong>2.2</strong> Verification is currently done manually by the Eventalogy admin
              team. DigiLocker verification is displayed as &ldquo;Coming Soon&rdquo; and is not
              active yet. We do not claim that any document has been verified through DigiLocker
              until that integration is live and actually completes.
            </p>
            <p>
              <strong>2.3</strong> Our team may approve, ask for more documents, limit categories
              or reject a profile. A &ldquo;verified&rdquo; badge means that we reviewed the
              documents or details submitted at that time. It is not a government certification and
              is not a guarantee of your quality, solvency, safety or continuing compliance.
            </p>
            <p>
              <strong>2.4</strong> You must update your details and renew expired licences
              promptly. We may ask for fresh documents at any time. Repeated failure to provide
              valid documents can lead to suspension or removal.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">3. Leads, enquiries and work orders</h2>
            <p>
              <strong>3.1</strong> Eventalogy does not guarantee any number of leads, enquiries,
              work orders or bookings. Listings, matches and work orders depend on client demand,
              your categories, city, capacity, pricing and response behaviour.
            </p>
            <p>
              <strong>3.2</strong> Response windows:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                onboarded Partners are expected to respond to enquiries and work orders within{" "}
                <strong>24 hours</strong>;
              </li>
              <li>
                work orders sent to client-supplied external contacts are expected to be answered
                within <strong>36 hours</strong>;
              </li>
              <li>
                if you do not respond in time, the request may expire, be reassigned to another
                partner or be cancelled. Repeated non-response may affect your ranking or listing
                status.
              </li>
            </ul>
            <p>
              <strong>3.3</strong> Only quote work you can actually deliver on the stated date,
              scope, quantities and venue rules. Quotes and work orders must clearly state price,
              inclusions, exclusions, taxes, payment milestones, cancellation terms and any
              dependency on third parties or permissions.
            </p>
            <p>
              <strong>3.4</strong> Do not contact clients outside the platform to pressure them,
              divert a platform booking, or collect payment outside the recorded process.
            </p>
          </section>

          <section id="payments" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">4. Fees, pricing and payments</h2>
            <p>
              <strong>4.1</strong> There is no listing fee and no signup fee. Eventalogy does not
              take a commission from the vendor. You receive <strong>100% of your accepted
              quote</strong>, subject to refunds, chargebacks, adjustments or statutory deductions
              that apply.
            </p>
            <p>
              <strong>4.2</strong> Eventalogy earns a separate planning fee from the client. You
              set your own prices and are responsible for your own costs, staff, equipment,
              insurance and taxes.
            </p>
            <p>
              <strong>4.3</strong> Client payments are collected through Razorpay. Payment for a
              work order opens only after you accept the work order and the client accepts your
              quote. Do not start paid production work before the required booking milestone is
              confirmed, unless you choose to take that commercial risk in writing.
            </p>
            <p>
              <strong>4.4</strong> Payment schedules chosen by the client (such as 30-50-20,
              80-20, 50-50, 100% or legacy 25-50-25) describe when the client pays. They do not
              change your quoted price.
            </p>
            <p>
              <strong>4.5</strong> The milestone ledger is a platform record, not a regulated
              escrow or nodal account. Vendor settlements are recorded on the platform after the
              event team reviews the completion details and approvals. Actual bank transfers depend
              on your payout details being complete and on RazorpayX payout integration being
              configured. Payouts may be delayed or not live until then. When enabled, payouts may
              be made through RazorpayX and are subject to bank processing times.
            </p>
            <p>
              <strong>4.6</strong> You are responsible for your own GST, income tax and other
              statutory dues, filings and invoices for your services. Taxes/GST are not currently
              configured on Eventalogy platform invoices; tax details and invoices will be updated
              when that configuration is live. Provide correct tax details when requested.
            </p>
            <p>
              <strong>4.7</strong> If a client cancels, disputes or obtains a chargeback, we may
              pause the settlement, request evidence from both sides and adjust future settlements
              for amounts already refunded or reversed, to the extent permitted by law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">5. Change orders and cancellations</h2>
            <p>
              <strong>5.1</strong> Changes must be recorded as a change order and approved by the
              event owner before work starts. An approved change order adds the approved difference
              to the final unpaid milestone. Paid milestones are not reopened or increased by a
              later change order.
            </p>
            <p>
              <strong>5.2</strong> Do not make extra commitments, purchases or price changes
              outside the approved scope. If a change is urgent on event day, record it in the
              workspace or get written confirmation as soon as possible.
            </p>
            <p>
              <strong>5.3</strong> If you need to cancel a confirmed work order, tell the client
              and Eventalogy immediately and help suggest a replacement where possible. Cancellation
              consequences, including refunds already owed to the client and your liability for
              committed costs, are governed by your accepted quote, the client terms and applicable
              law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">6. Quality, safety and compliance</h2>
            <p>
              <strong>6.1</strong> You must deliver services with reasonable skill and care, using
              trained and supervised staff and safe, maintained equipment. You must follow all
              applicable laws and the venue&apos;s written rules, access windows, load-in limits,
              noise limits and authority permissions.
            </p>
            <p>
              <strong>6.2</strong> Do not build unsafe rigging, overload trusses, block exits or
              fire lanes, bypass electrical safety, overcrowd a venue, use banned items or ignore
              fire, police, municipal or venue instructions. Structural, fire and electrical
              designs that need licensed engineers must be checked and certified by qualified
              professionals engaged by the responsible party.
            </p>
            <p>
              <strong>6.3</strong> Insurance is advisable and, for higher-risk work, may be required
              by the client, venue or law. That can include public liability, worker cover and
              equipment insurance. We do not provide insurance and do not claim that any partner is
              insured.
            </p>
            <p>
              <strong>6.4</strong> You must report accidents, damage, safety incidents, food
              complaints, police or authority notices and service failures to Eventalogy promptly
              and cooperate with a review.
            </p>
            <p>
              <strong>6.5</strong> Our layout or safety flags are planning aids only. You remain
              responsible for site checks, load calculations, permissions and safe execution on the
              ground.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">7. Content, portfolio and intellectual property</h2>
            <p>
              <strong>7.1</strong> You keep ownership of your business content, portfolio images
              and documents. You grant Eventalogy a non-exclusive, royalty-free licence to host,
              copy, resize, display and share your public listing content to operate the catalog,
              generate suggestions and run the platform. The licence ends when you delete the
              content, except for copies already shared with clients, partners or backups.
            </p>
            <p>
              <strong>7.2</strong> You confirm that you own or have permission to use every image,
              logo, document, music, design and text you upload, and that you have consent from
              people shown in photos or videos. Do not upload another business&apos;s documents or
              someone else&apos;s portfolio.
            </p>
            <p>
              <strong>7.3</strong> You must not copy Eventalogy&apos;s software, design, text,
              pricing database or other users&apos; data, or use platform data to build a competing
              database.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">8. Data protection and confidentiality</h2>
            <p>
              <strong>8.1</strong> Eventalogy shares client details (name, phone, event brief,
              venue, dates, scope and related notes) with you only so you can respond to the
              enquiry and deliver the event. You must use that data only for that event, keep it
              confidential, and not sell it, add it to marketing lists, share it with unrelated
              people or use it for spam.
            </p>
            <p>
              <strong>8.2</strong> If you handle client personal data, you must follow applicable
              Indian data protection law, keep it secure and tell us promptly if you become aware
              of a leak or misuse.
            </p>
            <p>
              <strong>8.3</strong> Verification documents you upload are kept private to you and
              authorised Eventalogy admins. Public listing details you choose to publish appear in
              the catalog. See our{" "}
              <Link href="/privacy" className={linkClass}>
                Privacy Policy
              </Link>{" "}
              for retention periods and rights.
            </p>
            <p>
              <strong>8.4</strong> You can request account deletion from the Partner app (Profile →
              Delete account → Request deletion, when available) or by email to{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>
              . See our{" "}
              <Link href="/account-deletion" className={linkClass}>
                Account Deletion page
              </Link>{" "}
              for what is deleted and what financial, work-order, tax or dispute records are kept.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">9. Suspension and removal</h2>
            <p>
              <strong>9.1</strong> We may pause, restrict, suspend or remove a listing or account
              if we reasonably believe there is:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>false, forged, expired or mismatched documents or business details;</li>
              <li>a serious safety violation, unsafe rigging, blocked exits, food safety breach or authority action;</li>
              <li>fraud, payment diversion, fake bookings, review manipulation or impersonation;</li>
              <li>persistent poor performance, no-shows, repeated cancellations or failure to respond;</li>
              <li>harassment, discrimination, illegal activity or a breach of these Partner Terms or the law.</li>
            </ul>
            <p>
              <strong>9.2</strong> For urgent safety, fraud or legal matters we may act immediately
              without prior notice. In other cases we will try to give notice and a chance to
              respond. You can ask for a review by emailing{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">10. Liability and indemnity</h2>
            <p>
              <strong>10.1</strong> You are responsible for your services, staff, subcontractors,
              equipment, taxes, licences, safety and any loss or injury caused by your work. To
              the extent permitted by law, you agree to indemnify Eventalogy against claims, losses,
              penalties and reasonable costs arising from your breach of these Partner Terms, your
              services, your content, your tax obligations or your violation of another
              person&apos;s rights.
            </p>
            <p>
              <strong>10.2</strong> To the extent permitted by law, Eventalogy is not liable for
              indirect or consequential losses, lost profits, or losses caused by clients, other
              partners, venues, payment providers or third parties. Eventalogy does not guarantee
              bookings, client payments, ticket sales or event attendance.
            </p>
            <p>
              <strong>10.3</strong> Nothing in this section limits liability that cannot be limited
              under Indian law, including fraud, wilful misconduct or non-waivable statutory
              rights.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">11. Term and termination</h2>
            <p>
              <strong>11.1</strong> These Partner Terms start when you register or accept a work
              order and continue while your account is active. Either party may end the
              relationship by giving reasonable written notice, or immediately for breach, safety,
              fraud or legal reasons.
            </p>
            <p>
              <strong>11.2</strong> Confirmed work orders, payment obligations, refunds, disputes,
              confidentiality and data protection obligations continue after termination until they
              are resolved. Sections that by their nature should survive will survive.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">12. Governing law and disputes</h2>
            <p>
              <strong>12.1</strong> These Partner Terms are governed by the laws of India. Subject
              to mandatory statutory rights, courts at Raipur, Chhattisgarh have exclusive
              jurisdiction.
            </p>
            <p>
              <strong>12.2</strong> Raise any dispute first with Eventalogy&apos;s Grievance Officer
              so we can try to resolve it. If it is not resolved, either party may use legal
              remedies available under Indian law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">13. Changes and contact</h2>
            <p>
              <strong>13.1</strong> We may update these Partner Terms when the product, fees or law
              changes. The effective date at the top will change, and we will notify material
              changes in the Partner app or by email before they take effect where practical.
              Continued use after the effective date means you accept the updated terms.
            </p>
            <p>
              <strong>13.2</strong> If any clause is found unenforceable, the remaining clauses
              continue to apply. Our failure to enforce a clause is not a waiver. These Partner
              Terms, the Terms of Service, the Privacy Policy and any accepted quote or work order
              form the agreement between you and Eventalogy.
            </p>
            <p>
              <strong>13.3</strong> Contact: Grievance Officer (designation), Eventalogy, Raipur,
              Chhattisgarh, India. Email{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>{" "}
              or call/WhatsApp <strong>+91 80000 93812</strong>. We aim to acknowledge messages
              within 24–48 hours on working days and resolve them within applicable statutory
              timelines.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
