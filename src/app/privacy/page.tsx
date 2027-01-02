import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Eventalogy (India) collects, uses, shares, stores and protects personal data across its website, planning studio and partner app, including cookies, analytics choices, retention and your rights under Indian law.",
  alternates: { canonical: "/privacy" },
};

const linkClass = "text-[#B8860B] font-semibold hover:underline";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background text-textPrimary">
      <PageHero
        eyebrow="Privacy & data protection"
        title="Privacy Policy – Eventalogy"
        subtitle="Effective date: 2 January 2027 · Applies to eventalogy.com, the Eventalogy Studio and the Eventalogy mobile app"
        backHref="/"
        backLabel="Back to Eventalogy Home"
      />

      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="space-y-8 rounded-[1.8rem] border border-ink/10 bg-white p-6 text-sm leading-relaxed text-textSecondary shadow-sm sm:p-10">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">1. Who we are and what this policy covers</h2>
            <p>
              <strong>1.1</strong> Eventalogy (&ldquo;Eventalogy&rdquo;, &ldquo;we&rdquo;,
              &ldquo;us&rdquo;, &ldquo;our&rdquo;) is an event planning and partner marketplace
              operated in India under the name Eventalogy (India). For the personal data described
              in this policy, Eventalogy (India) acts as the data fiduciary (controller) under
              India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act) and the Digital
              Personal Data Protection Rules, 2025 (DPDP Rules).
            </p>
            <p>
              <strong>1.2</strong> This policy applies to our website (eventalogy.com), the
              Eventalogy planning studio, the Eventalogy mobile app (including the Partner app),
              and any support, WhatsApp, email or phone conversations connected with them.
            </p>
            <p>
              <strong>1.3</strong> It does not cover websites or services run by independent venues,
              vendors, payment providers or other third parties. Please read their privacy policies
              separately.
            </p>
            <p>
              <strong>1.4</strong> We are not claiming any security certification or guaranteed
              legal compliance in this policy. It explains what we actually do today and how we are
              preparing for the DPDP Rules. It is not legal advice.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">2. Personal data we collect</h2>
            <p>
              <strong>2.1 Account and profile data.</strong> Name, phone number, email address,
              city or state, profile details you add, your role on the platform (client, venue or
              vendor partner, admin), sign-in information handled through Google Firebase
              Authentication, and your privacy/analytics choices.
            </p>
            <p>
              <strong>2.2 Partner onboarding and business data.</strong> If you register as a venue
              or vendor partner, we collect business name, business type, owner or contact person
              details, business phone and email, business address and service areas, GSTIN, PAN,
              CIN or company registration details, trade licence details, and where relevant
              FSSAI, PSRA, DGCA, vehicle RC, fire permission or other licence details. We also
              collect the bank or payout details you submit for settlements. Payout processing
              through RazorpayX is only enabled when that integration is configured.
            </p>
            <p>
              <strong>2.3 Verification documents.</strong> Identity proof, business registration
              documents, GST or tax documents, licences, ownership or lease documents, portfolio
              photos and other documents you upload for verification. Documents are currently
              reviewed manually by our admin team. DigiLocker verification is shown as
              &ldquo;Coming Soon&rdquo; and is not active yet; if it is enabled later, we will
              update this policy and the app notice.
            </p>
            <p>
              <strong>2.4 Inventory and listing data.</strong> Venue spaces, capacities,
              dimensions, amenities, equipment, menus, packages, service categories, starting
              prices, availability and portfolio images that you list publicly or keep private in
              your account.
            </p>
            <p>
              <strong>2.5 Event, planning and collaboration content.</strong> Event briefs, dates,
              guest counts, budgets, city, venue and vendor shortlists, floorplans, 3D designs,
              party or event layouts, bills of materials, schedules, quotes, work orders, change
              orders, approvals, invoices, payment milestones, group chat messages, uploaded files
              and completion evidence. Some of this content can be seen by the client, partners on
              the event, and our admin team as needed to run the service.
            </p>
            <p>
              <strong>2.6 Payments and transaction data.</strong> Order references, payment IDs,
              amounts, payment status, refund and settlement records, and limited transaction
              metadata received from Razorpay (and RazorpayX when payouts are enabled). We do not
              receive or store your full card number, CVV or UPI PIN; those are handled by the
              payment provider.
            </p>
            <p>
              <strong>2.7 Communications.</strong> Enquiries, support messages, emails, WhatsApp
              or Instagram/Meta messages if you contact us through those channels or an integration
              is enabled, notification records, and notes from calls or dispute reviews. If we
              enable SMS or email delivery, providers process your phone number or email address to
              deliver those messages.
            </p>
            <p>
              <strong>2.8 Device and push-notification data.</strong> Firebase Cloud Messaging
              (FCM) device token, device type, operating system, app version and notification
              preferences so we can send booking, work-order and account alerts.
            </p>
            <p>
              <strong>2.9 Optional analytics data (only with consent).</strong> The website uses
              Google Analytics 4 (GA4, Google) and a self-hosted Matomo installation at
              analytics.eventalogy.com, plus our own backend analytics endpoint. Only after you
              accept analytics do we load GA4 and Matomo and send:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>page path, page title, page URL (including query strings) and referring page;</li>
              <li>button or link clicks (label, tag name and link URL, capped in length);</li>
              <li>event names, timestamps and a random session ID stored in your browser&apos;s local storage.</li>
            </ul>
            <p>
              We do not send passwords, payment details or text typed into form fields to
              analytics. GA4 and Matomo may set their own cookies or similar identifiers after
              consent. We do not use advertising pixels or sell data to ad networks. The 3D studio
              pages on the web exclude the analytics provider. The mobile app has its own
              first-party analytics consent setting and sends no analytics before you allow it.
            </p>
            <p>
              <strong>2.10 Logs and technical data.</strong> IP address, browser type, device
              identifiers, timestamps, request logs, security and audit logs, error logs and
              essential cookies or browser storage needed for sign-in, security, shortlist and
              remembering your consent choice.
            </p>
            <p>
              <strong>2.11 Optional sensitive details you choose to share.</strong> If you put
              details such as dietary needs, accessibility requirements or religious/cultural
              preferences into an event brief, chat or note, we use them only to plan or deliver
              your event. Please do not upload identity documents, health records or other
              sensitive information that is not needed for the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">3. Why we use your data</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>To create and manage accounts, sign you in and keep your shortlist and plans working.</li>
              <li>To run the planning studio, generate floorplans, 3D layouts, budgets and work orders, and produce quotes and change orders.</li>
              <li>To send briefs, quotes and work orders to venues and vendors you choose or approve, and to coordinate events.</li>
              <li>To onboard, verify and display venue and vendor partners, including admin review of documents.</li>
              <li>To process planning fees, booking payments, refunds and settlements through Razorpay and, when enabled, RazorpayX.</li>
              <li>To provide support, handle complaints, disputes, chargebacks and safety issues.</li>
              <li>To send booking, work-order, payment and account notifications by app push, email, WhatsApp or SMS where enabled.</li>
              <li>To detect fraud, secure the platform, prevent abuse and keep audit logs.</li>
              <li>To meet legal, tax, accounting and regulatory duties.</li>
              <li>To understand how the website and app are used and improve them, where you have allowed analytics.</li>
              <li>To contact you about material changes to our policies or services.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">4. Legal basis and consent</h2>
            <p>
              <strong>4.1</strong> We process most account, planning, partner and transaction data
              because you ask us to provide the service when you create an account, submit a brief,
              onboard as a partner, accept a quote or use a feature. We also process data to comply
              with legal obligations (such as tax and accounting records, court orders or lawful
              requests) and for uses permitted under Section 7 of the DPDP Act (such as responding
              to emergencies or protecting the safety of people).
            </p>
            <p>
              <strong>4.2</strong> We rely on your consent for optional analytics, optional
              marketing messages and optional integrations. You can withdraw consent at any time;
              withdrawing does not affect processing already carried out before withdrawal, but it
              may mean we can no longer provide a feature that needs that data.
            </p>
            <p>
              <strong>4.3</strong> The DPDP Rules, 2025 were notified on 13 November 2025 and apply
              in phases. Rules on the Data Protection Board are already in place; most duties for
              data fiduciaries, including consent notices, breach intimation, rights requests and
              grievance response periods, apply from 13 May 2027. We are working toward those
              requirements and follow the practices described in this policy now.
            </p>
            <p>
              <strong>4.4</strong> Our services are intended for people aged 18 and above. Under
              the DPDP Act, anyone under 18 is a child. We do not knowingly collect or process
              personal data of children. If you believe a child has created an account or shared
              data, email us at{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>{" "}
              and we will delete it.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">5. Who we share data with</h2>
            <p>
              <strong>5.1</strong> We do not sell or rent personal data. We share it only as
              described below:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Clients and partners on an event.</strong> When you approve or ask us to
                share a brief, quote or work order, we share the relevant scope, event details and
                contact details with the venue or vendor involved, and with other partners on the
                same event workspace and group chat.
              </li>
              <li>
                <strong>Public listings.</strong> Partner business names, categories, city,
                starting prices, capacities and portfolio items you mark public appear in the
                public catalog. Private verification documents and bank details are not shown
                publicly.
              </li>
              <li>
                <strong>Service providers (processors).</strong> We use the providers listed in
                Section 6. They process data on our instructions or as independent businesses
                under their own terms where they act as payment or communication providers.
              </li>
              <li>
                <strong>Professional advisers and authorities.</strong> We may share data with
                lawyers, accountants or auditors when needed, and with courts, regulators, police,
                tax authorities or the Data Protection Board where required or permitted by law,
                or to protect rights and safety.
              </li>
              <li>
                <strong>Business changes.</strong> If our business is reorganised, merged or sold,
                data may be transferred to the successor entity subject to this policy and
                applicable law.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">6. Third-party processors and integrations</h2>
            <p>
              <strong>6.1</strong> The main providers we use or may use when the relevant feature
              is configured:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Google Firebase and Google Cloud:</strong> Firebase Authentication,
                Firestore database, Cloud Run backend, Cloud Storage for partner documents (when
                configured, otherwise documents are stored in Firestore), and Firebase Cloud
                Messaging (FCM) for push notifications.
              </li>
              <li>
                <strong>Hosting and infrastructure:</strong> Vercel for the web application, and
                MilesWeb for website, domain or email hosting services where used.
              </li>
              <li>
                <strong>Payments and payouts:</strong> Razorpay for collecting planning fees,
                booking payments and refunds; RazorpayX for vendor payouts when enabled.
              </li>
              <li>
                <strong>AI and planning providers:</strong> Google Gemini and OpenRouter (and the
                model providers behind it) when AI planning features are configured and used.
              </li>
              <li>
                <strong>Messaging:</strong> Resend for transactional email; Twilio or MSG91 for
                SMS when SMS is enabled; WhatsApp Cloud API / Meta, and Instagram messaging
                integrations when enabled.
              </li>
              <li>
                <strong>DigiLocker:</strong> when enabled in future, DigiLocker (National
                e-Governance Services Limited) to fetch documents you consent to share. It is not
                enabled right now.
              </li>
              <li>
                <strong>Analytics:</strong> Google Analytics 4 (Google) only after consent, and
                our self-hosted Matomo instance at analytics.eventalogy.com only after consent.
              </li>
            </ul>
            <p>
              <strong>6.2</strong> We choose providers that we reasonably believe apply appropriate
              safeguards, and we share only the data needed for their function. We are not
              claiming that every provider is certified to a particular standard or that processing
              is risk-free.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">7. Where data is stored and cross-border processing</h2>
            <p>
              <strong>7.1</strong> Our Firestore database for user data (named database
              &ldquo;user-data&rdquo;) is hosted in Google Cloud&apos;s Mumbai region
              (asia-south1), and our backend Cloud Run service runs in Google Cloud&apos;s
              Singapore region (asia-southeast1). Our website is delivered through hosting
              providers and our self-hosted Matomo server is at analytics.eventalogy.com.
            </p>
            <p>
              <strong>7.2</strong> Some providers, including Google/Firebase, Razorpay, Vercel,
              Resend, Twilio/MSG91, Meta and AI providers, may process or store data in India or in
              other countries as part of their global infrastructure. By using the service you
              understand that personal data may be processed outside India. We take reasonable
              steps to use providers with appropriate safeguards, and we will follow any cross-border
              requirements notified under the DPDP Act and DPDP Rules (including any restrictions
              the Government may apply).
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">8. How long we keep data</h2>
            <p>
              <strong>8.1</strong> We keep personal data only as long as needed for the purposes
              above, and then delete or anonymise it. Our current retention approach:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Account, profile and event content:</strong> while your account is active,
                and up to 12 months after a valid deletion request, unless we need it longer for a
                legal, tax, dispute, chargeback, fraud or safety reason.
              </li>
              <li>
                <strong>Financial, payment and tax records</strong> (planning fee orders, booking
                payments, invoices, refunds, settlement records): up to 8 years from the
                transaction or end of the relevant financial year, or longer where Indian law
                requires. Tax and company law can require records for several years; 8 years is
                our conservative retention period.
              </li>
              <li>
                <strong>Vendor and venue verification documents:</strong> while the partner account
                is active, and up to 12 months after a valid deletion request. Copies linked to
                payments, tax, disputes or an open fraud/safety investigation may be kept longer
                (up to the statutory financial period or until the matter is closed and the
                limitation period ends).
              </li>
              <li>
                <strong>Work orders, quotes, change orders, approvals, disputes and completion
                evidence:</strong> while the event record is active and afterwards as needed for
                contract, tax, dispute and limitation-period reasons (typically up to 8 years where
                linked to payment, otherwise up to 3 years after the event).
              </li>
              <li>
                <strong>Analytics data:</strong> our target retention is up to 24 months, unless a
                shorter retention setting is configured in GA4 or Matomo. Aggregated or anonymised
                statistics that cannot identify you may be kept longer.
              </li>
              <li>
                <strong>Security and technical logs:</strong> up to 180 days, unless needed longer
                for an investigation, security incident or legal claim.
              </li>
              <li>
                <strong>Consent records:</strong> kept for as long as needed to show that you gave
                or withdrew consent.
              </li>
              <li>
                <strong>Backups:</strong> deleted or overwritten on the normal backup cycle, which
                is currently up to 90 days.
              </li>
            </ul>
            <p>
              <strong>8.2</strong> See our{" "}
              <Link href="/account-deletion" className={linkClass}>
                Account Deletion page
              </Link>{" "}
              for the step-by-step process and what is deleted or retained.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">9. Security and data breach notification</h2>
            <p>
              <strong>9.1</strong> We use reasonable technical and organisational safeguards,
              including HTTPS, Firebase Authentication, role-based admin access, Firestore security
              rules, restricted access to verification documents, audit logs and backups. No
              internet service is completely secure, and we cannot promise that unauthorised
              access will never happen.
            </p>
            <p>
              <strong>9.2</strong> If we become aware of a personal data breach that affects you,
              we will notify affected users and the Data Protection Board of India without delay
              where required, and send a detailed report to the Board within 72 hours of becoming
              aware (or a longer period if the Board allows it). The notice will explain what
              happened, the likely impact, what we have done, what you can do and who to contact.
            </p>
          </section>

          <section id="your-rights" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">10. Your rights and how to use them</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Access:</strong> ask for a summary of the personal data we hold about you
                and how we process it.
              </li>
              <li>
                <strong>Correction:</strong> ask us to correct wrong or incomplete data.
              </li>
              <li>
                <strong>Erasure:</strong> ask us to delete your account and personal data, subject
                to the retention reasons in Section 8.
              </li>
              <li>
                <strong>Withdraw consent:</strong> change analytics consent using{" "}
                <strong>Cookie settings</strong> in the footer, or withdraw other consent by
                emailing us.
              </li>
              <li>
                <strong>Grievance redressal:</strong> raise a complaint using the contact details
                in Section 14.
              </li>
              <li>
                <strong>Nomination:</strong> where applicable under the DPDP Act, nominate another
                person to exercise your rights in case of death or incapacity.
              </li>
              <li>
                <strong>Complain to the Board:</strong> after using our grievance process, you may
                approach the Data Protection Board of India under the DPDP Act.
              </li>
            </ul>
            <p>
              <strong>10.1</strong> To exercise a right, email{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>{" "}
              from your registered email, or call/WhatsApp{" "}
              <strong>+91 80000 93812</strong>. We may ask for reasonable details (such as your
              registered email or phone and, if needed, identity proof) to protect your account.
              An authorised representative can request on your behalf with written proof of
              authority. These rights are being made available ahead of the DPDP Rules&apos; full
              compliance date of 13 May 2027; we accept and act on requests now.
            </p>
            <p id="account-deletion" className="scroll-mt-24">
              <strong>10.2 Account deletion:</strong> in the Partner app (when the option is
              visible), go to <strong>Profile → Delete account → Request deletion</strong>. You can
              also email{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>{" "}
              with the subject &ldquo;Account deletion request&rdquo; or follow the steps on our{" "}
              <Link href="/account-deletion" className={linkClass}>
                Account Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">11. Cookies, browser storage and analytics choices</h2>
            <p>
              <strong>11.1 Essential storage.</strong> We use cookies and browser local storage
              that are needed for sign-in sessions, security, shortlist, app features and to
              remember your consent choice. These are always on because the service cannot work
              properly without them.
            </p>
            <p>
              <strong>11.2 Optional analytics.</strong> If you click <strong>Accept all</strong> on
              the consent banner, we load Google Analytics 4 (G-1S2VP9J9WY) and our self-hosted
              Matomo tracker (analytics.eventalogy.com), and send first-party analytics events to
              our backend. If you click <strong>Essential only</strong>, we do not load GA4 or
              Matomo, and we do not send first-party analytics events.
            </p>
            <p>
              <strong>11.3 No advertising trackers.</strong> We do not run Meta Pixel, Google Ads
              remarketing or other third-party advertising trackers on the website, and we do not
              use marketing cookies.
            </p>
            <p>
              <strong>11.4 Changing or withdrawing consent.</strong> Use{" "}
              <strong>Cookie settings</strong> in the footer at any time to reopen the banner and
              change your choice. Choosing <strong>Essential only</strong> stores a denial, tells
              GA4 and Matomo to deny consent, and stops new analytics events. Clearing your
              browser&apos;s site data removes the stored choice and analytics identifiers, and the
              banner will ask again on your next visit. In the mobile app, use the app&apos;s own
              analytics consent setting or clear app data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">12. Third-party links and integrations</h2>
            <p>
              <strong>12.1</strong> The platform may link to Razorpay checkout, Google services,
              WhatsApp, partner websites, maps or other third-party tools. Their privacy practices
              are governed by their own policies. When you open a third-party page or pay through
              Razorpay, that provider handles your data under its own terms.
            </p>
          </section>

          <section id="grievance" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">13. Grievance Officer and contact</h2>
            <p>
              <strong>13.1</strong> For privacy requests, complaints or questions about this
              policy, contact our Grievance Officer:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Grievance Officer (designation), Eventalogy, Raipur, Chhattisgarh, India</strong>
              </li>
              <li>
                Email:{" "}
                <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                  privacy@eventalogy.com
                </a>
              </li>
              <li>
                Phone / WhatsApp: <strong>+91 80000 93812</strong>
              </li>
            </ul>
            <p>
              <strong>13.2</strong> We aim to acknowledge your message within 24–48 hours on
              working days and resolve it within statutory timelines: within 15 days where the
              Information Technology Rules, 2021 apply, within 30 days for consumer marketplace
              complaints under the Consumer Protection (E-Commerce) Rules, 2020, and within the
              maximum period under the DPDP Rules, 2025 (currently up to 90 days) for data
              grievances. If a matter needs more time, we will explain why and give you an updated
              timeline. We are currently using the officer designation rather than publishing a
              named person; we will update this page if a named officer is appointed.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">14. Changes to this policy</h2>
            <p>
              <strong>14.1</strong> We may update this policy when our product, providers or legal
              duties change. The effective date at the top will change, and we will notify you by
              email or a prominent platform notice before material changes take effect where
              required. Please check this page periodically.
            </p>
            <p>
              <strong>14.2</strong> If any part of this policy conflicts with rights you have under
              Indian law that cannot be waived, those rights continue to apply.
            </p>
          </section>

          <section className="space-y-3 border-t border-ink/10 pt-6">
            <h2 className="text-lg font-bold text-[#18181B]">15. Related pages</h2>
            <p>
              Read our{" "}
              <Link href="/terms" className={linkClass}>
                Terms of Service &amp; Refund Policy
              </Link>
              ,{" "}
              <Link href="/partner-terms" className={linkClass}>
                Partner Terms
              </Link>{" "}
              and{" "}
              <Link href="/account-deletion" className={linkClass}>
                Account Deletion
              </Link>{" "}
              page. For support, visit{" "}
              <Link href="/support" className={linkClass}>
                Support &amp; FAQs
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
