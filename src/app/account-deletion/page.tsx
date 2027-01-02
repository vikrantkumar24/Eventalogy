import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Account Deletion",
  description:
    "How to request deletion of your Eventalogy account and personal data from the Partner app or by email, what is deleted, what financial and legal records are retained, and how long it takes.",
  alternates: { canonical: "/account-deletion" },
};

const linkClass = "font-semibold text-brand-goldDark hover:underline";

export default function AccountDeletionPage() {
  return (
    <div className="min-h-screen bg-background text-textPrimary">
      <PageHero
        eyebrow="Privacy · Account controls"
        title="Delete your Eventalogy account"
        subtitle="How to request deletion of your Eventalogy account and personal data, what we remove, what we must keep, and how long it takes."
        backHref="/privacy"
        backLabel="Back to Privacy Policy"
      >
        <div className="flex flex-wrap gap-2">
          <a
            href="#how-to-request"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            How to request
          </a>
          <a
            href="#what-is-deleted"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            What is deleted
          </a>
          <a
            href="#what-is-retained"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            What is retained
          </a>
          <a
            href="#timeline"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Timeline
          </a>
        </div>
      </PageHero>

      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="space-y-8 rounded-[1.8rem] border border-ink/10 bg-white p-6 text-sm leading-relaxed text-textSecondary shadow-sm sm:p-10">
          <section className="space-y-3">
            <p>
              You can ask Eventalogy to delete your account and personal data at any time. This
              page explains the two ways to request deletion and what happens next. It should be
              read with our{" "}
              <Link href="/privacy" className={linkClass}>
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section id="how-to-request" className="scroll-mt-24 space-y-4">
            <h2 className="text-lg font-bold text-[#18181B]">1. How to request account deletion</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-ink/10 bg-surface p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  Option A · In the Partner app
                </p>
                <h3 className="mt-1.5 font-display text-base font-bold text-textPrimary">
                  Profile → Delete account → Request deletion
                </h3>
                <p className="mt-2 text-xs leading-relaxed">
                  When this option is visible in the Partner app, open your profile, choose{" "}
                  <strong>Delete account</strong>, then <strong>Request deletion</strong> and
                  confirm. The app sends the request from your signed-in account.
                </p>
                <p className="mt-2 text-xs leading-relaxed">
                  The in-app button is being added. If you do not see it, use the email option
                  below.
                </p>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-surface p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  Option B · Email / web request
                </p>
                <h3 className="mt-1.5 font-display text-base font-bold text-textPrimary">
                  privacy@eventalogy.com
                </h3>
                <p className="mt-2 text-xs leading-relaxed">
                  Email{" "}
                  <a href="mailto:privacy@eventalogy.com?subject=Account%20deletion%20request" className={linkClass}>
                    privacy@eventalogy.com
                  </a>{" "}
                  with the subject <strong>&ldquo;Account deletion request&rdquo;</strong>. Send it
                  from your registered email address and include:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                  <li>your full name and registered email;</li>
                  <li>your registered phone number;</li>
                  <li>vendor/venue business name, if you have a partner account;</li>
                  <li>your account role (client or partner) and city.</li>
                </ul>
              </div>
            </div>
            <p className="text-xs leading-relaxed">
              We may ask for reasonable verification (such as a reply from the registered email or
              a one-time code to the registered phone) before acting, to stop someone else from
              deleting your account. An authorised representative can request on your behalf with
              written proof of authority. If you only want a copy or correction of your data, or
              want to withdraw analytics consent, email the same address — you do not need to
              delete your whole account.
            </p>
          </section>

          <section id="what-is-deleted" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">2. What is deleted</h2>
            <p>After we verify a valid deletion request, we delete or de-identify:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>your account and profile details (name, phone, email, city, sign-in profile);</li>
              <li>your venue/vendor business profile and public listing, if you are a partner;</li>
              <li>uploaded verification documents and identity/business proofs, subject to the retention below;</li>
              <li>inventory, rate cards, menus, spaces, portfolio uploads and availability data;</li>
              <li>push notification device tokens and notification preferences;</li>
              <li>optional analytics identifiers linked to your account, where we can link them;</li>
              <li>saved shortlists, preferences and other account-only content.</li>
            </ul>
            <p className="text-xs leading-relaxed">
              Content shared with other people on an event (such as a work order, quote, group chat
              message, approval, floorplan or completion record) may remain with the other event
              participants and in the event record where needed to honour the event, resolve a
              dispute or meet the retention reasons below. We will remove your personal contact
              details from active use where possible.
            </p>
          </section>

          <section id="what-is-retained" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">3. What we retain and why</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-ink/15 text-[10px] uppercase tracking-wide text-textPrimary">
                    <th className="py-2 pr-3 font-bold">Record</th>
                    <th className="py-2 pr-3 font-bold">What is kept</th>
                    <th className="py-2 font-bold">How long</th>
                  </tr>
                </thead>
                <tbody className="align-top">
                  <tr className="border-b border-ink/10">
                    <td className="py-3 pr-3 font-semibold text-textPrimary">Financial &amp; tax records</td>
                    <td className="py-3 pr-3">
                      Planning fee orders, booking payments, invoices, refunds, settlements,
                      chargebacks and payment references.
                    </td>
                    <td className="py-3">Up to 8 years from the transaction or end of the financial year, or longer if law requires.</td>
                  </tr>
                  <tr className="border-b border-ink/10">
                    <td className="py-3 pr-3 font-semibold text-textPrimary">Work orders, quotes &amp; disputes</td>
                    <td className="py-3 pr-3">
                      Accepted quotes, purchase orders, work orders, change orders, approvals,
                      completion evidence and dispute records.
                    </td>
                    <td className="py-3">While active and afterwards as needed for contract, tax and limitation periods (typically up to 8 years if linked to payment, otherwise up to 3 years after the event).</td>
                  </tr>
                  <tr className="border-b border-ink/10">
                    <td className="py-3 pr-3 font-semibold text-textPrimary">Legal &amp; security logs</td>
                    <td className="py-3 pr-3">
                      Admin audit logs, security events, fraud/abuse records, consent records and
                      system logs.
                    </td>
                    <td className="py-3">Up to 180 days, or longer if needed for an investigation, legal claim or security incident.</td>
                  </tr>
                  <tr className="border-b border-ink/10">
                    <td className="py-3 pr-3 font-semibold text-textPrimary">Verification documents</td>
                    <td className="py-3 pr-3">
                      Copies needed to prove a licence, tax record, payment dispute or safety/fraud
                      investigation.
                    </td>
                    <td className="py-3">Up to 12 months after deletion for ordinary records; longer if linked to financial/tax records or an open dispute, up to the periods above.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-textPrimary">Anonymised analytics</td>
                    <td className="py-3 pr-3">
                      Aggregated statistics that cannot identify you. No account profile is kept for
                      this.
                    </td>
                    <td className="py-3">Kept only while it remains anonymous.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed">
              We also keep data where required by a court order, tax authority, regulator, police
              request or to establish, exercise or defend legal claims. Backups are deleted or
              overwritten on the normal backup cycle, currently up to 90 days.
            </p>
          </section>

          <section id="timeline" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">4. Timeline</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Acknowledgement:</strong> within 24–48 hours on working days.
              </li>
              <li>
                <strong>Verification:</strong> we confirm your identity or authority, usually
                within a few working days.
              </li>
              <li>
                <strong>Deletion:</strong> we aim to complete valid requests within 30 days. Under
                the DPDP Rules, 2025, the outer grievance response period is currently up to 90
                days; if a request needs longer (for example because of an open dispute or legal
                hold), we will tell you why and give a new date.
              </li>
              <li>
                <strong>Confirmation:</strong> we email you when the account is closed and what
                records remain under the retention table above.
              </li>
            </ul>
            <p className="text-xs leading-relaxed">
              Deletion of an account removes access to the Partner app and studio. Any active
              event, work order or payment obligation should be closed or resolved first. If you
              need help, contact the Grievance Officer below.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#18181B]">5. Grievance Officer and rights</h2>
            <p>
              Grievance Officer (designation), Eventalogy, Raipur, Chhattisgarh, India
              <br />
              Email:{" "}
              <a href="mailto:privacy@eventalogy.com" className={linkClass}>
                privacy@eventalogy.com
              </a>
              <br />
              Phone / WhatsApp: <strong>+91 80000 93812</strong>
            </p>
            <p>
              You can also read about access, correction, erasure, consent withdrawal, nomination
              and complaint rights in our{" "}
              <Link href="/privacy#your-rights" className={linkClass}>
                Privacy Policy rights section
              </Link>
              , or read the{" "}
              <Link href="/terms" className={linkClass}>
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/partner-terms" className={linkClass}>
                Partner Terms
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
