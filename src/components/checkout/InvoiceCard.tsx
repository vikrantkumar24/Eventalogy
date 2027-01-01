"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Printer,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import {
  formatDateTime,
  formatInr,
  paymentModelLabel,
  threeDModeLabel,
  tierBandLabel,
  tierShortLabel,
  type CheckoutInvoice,
  type InvoiceMilestone,
  type PlanningFeeOrderRecord,
} from "@/lib/checkout";

interface InvoiceCardProps {
  invoice: CheckoutInvoice;
  planningFeeOrder?: PlanningFeeOrderRecord | null;
  backHref?: string;
  onPrint?: () => void;
  showPrintButton?: boolean;
}

function statusView(status: CheckoutInvoice["status"]) {
  if (status === "paid") {
    return {
      label: "Payment verified",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
      Icon: CheckCircle2,
    };
  }
  if (status === "verify_failed") {
    return {
      label: "Verification failed",
      className: "border-red-200 bg-red-50 text-red-700",
      Icon: ShieldAlert,
    };
  }
  return {
    label: "Pending payment",
    className: "border-amber-200 bg-amber-50 text-amber-800",
    Icon: Clock,
  };
}

function milestoneStatusLabel(milestone: InvoiceMilestone, invoice: CheckoutInvoice): string {
  if (String(milestone.status || "").toLowerCase() === "paid") return "Paid";
  if (milestone.paidNow) {
    if (invoice.status === "paid") return "Paid";
    if (invoice.status === "verify_failed") return "Verification failed";
    return "Payment pending";
  }
  return "Scheduled";
}

export default function InvoiceCard({
  invoice,
  planningFeeOrder = null,
  backHref = "",
  onPrint,
  showPrintButton = true,
}: InvoiceCardProps) {
  const badge = statusView(invoice.status);
  const BadgeIcon = badge.Icon;
  const taxConfigured =
    invoice.taxConfigured === true &&
    typeof invoice.taxAmount === "number" &&
    Number.isFinite(invoice.taxAmount);
  const taxNote = invoice.taxNote || "GST/tax not configured";
  const planningOrder = planningFeeOrder;
  const pfBadge = planningOrder ? statusView(planningOrder.status) : null;
  const PfBadgeIcon = pfBadge?.Icon || Clock;

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    if (typeof window !== "undefined") window.print();
  };

  return (
    <div className="invoice-print-area rounded-3xl border border-ink/10 bg-white p-5 text-textPrimary shadow-soft sm:p-9">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-ink/10 pb-5 sm:flex-row sm:items-start">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Eventalogy"
            className="h-11 w-11 rounded-xl border border-ink/10 bg-white object-contain p-1"
          />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent-dark">
              Eventalogy
            </p>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
              Proforma invoice &amp; payment receipt
            </h2>
            <p className="mt-0.5 text-[11px] text-textMuted">
              Eventalogy International · Raipur, Chhattisgarh, India
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${badge.className}`}
          >
            <BadgeIcon className="h-3.5 w-3.5" />
            {badge.label}
          </span>
          <p className="text-[10px] text-textMuted">
            Generated from your Eventalogy payment order
            {planningOrder ? " · includes separate planning-fee order" : ""}
          </p>
        </div>
      </div>

      {invoice.status === "pending" && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <strong className="font-bold">Not paid yet.</strong> This receipt shows an order that
          has been created and is awaiting payment or server verification. It changes to
          &ldquo;Payment verified&rdquo; only after Eventalogy confirms the payment on the server.
        </div>
      )}
      {invoice.status === "verify_failed" && (
        <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800">
          <strong className="font-bold">Payment not verified.</strong>{" "}
          {invoice.statusMessage ||
            "Eventalogy could not verify this payment. Do not pay again — contact support with your order reference."}
        </div>
      )}
      {invoice.status === "paid" && invoice.statusMessage && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-800">
          <strong className="font-bold">Payment verified.</strong> {invoice.statusMessage}
        </div>
      )}

      {/* Meta grid */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">
            {planningOrder ? "Package invoice no." : "Invoice no."}
          </p>
          <p className="mt-1 break-all text-sm font-bold text-textPrimary">{invoice.invoiceNumber}</p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">Date</p>
          <p className="mt-1 text-sm font-semibold text-textPrimary">
            {formatDateTime(invoice.createdAt)}
          </p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">
            Order ID (Razorpay)
          </p>
          <p className="mt-1 break-all text-xs font-semibold text-textPrimary">
            {invoice.orderId || "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">
            Payment record
          </p>
          <p className="mt-1 break-all text-xs font-semibold text-textPrimary">
            {invoice.paymentId || "—"}
          </p>
        </div>
      </div>

      {/* Client */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
            Billed to
          </p>
          <p className="mt-1 text-sm font-bold text-textPrimary">{invoice.client.name || "Client"}</p>
          {invoice.client.email && (
            <p className="text-xs text-textSecondary">{invoice.client.email}</p>
          )}
          {invoice.client.phone && (
            <p className="text-xs text-textSecondary">{invoice.client.phone}</p>
          )}
          {invoice.client.address && (
            <p className="mt-1 whitespace-pre-line text-xs text-textSecondary">
              {invoice.client.address}
            </p>
          )}
        </div>
        <div className="sm:text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
            Payment plan
          </p>
          <p className="mt-1 text-sm font-bold text-textPrimary">
            {paymentModelLabel(invoice.paymentModel)}
          </p>
          <p className="text-xs text-textSecondary">
            Planning fee tier: {tierShortLabel(invoice.planningTier)}
          </p>
          <p className="text-xs text-textSecondary">{threeDModeLabel(invoice.threeDMode)}</p>
        </div>
      </div>

      {/* Line items */}
      <div className="mt-7 overflow-hidden rounded-2xl border border-borderLight">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-background text-[10px] font-bold uppercase tracking-wide text-textMuted">
              <th className="px-4 py-2.5">Description</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-borderLight align-top">
              <td className="px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-accent-dark">
                  Package / event estimate
                </p>
                <p className="mt-0.5 font-semibold text-textPrimary">{invoice.packageName}</p>
                {invoice.packageDescription && (
                  <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-textSecondary">
                    {invoice.packageDescription}
                  </p>
                )}
                {typeof invoice.eventValue === "number" && invoice.eventValue > 0 && (
                  <p className="mt-1 text-[11px] text-textMuted">
                    Planning value basis: {formatInr(invoice.eventValue)}
                  </p>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-textPrimary">
                {formatInr(invoice.packagePrice)}
              </td>
            </tr>
            <tr className="border-t border-borderLight align-top bg-brand-goldCream/50">
              <td className="px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-accent-dark">
                  Eventalogy one-time planning fee
                </p>
                <p className="mt-0.5 font-semibold text-textPrimary">
                  {tierShortLabel(invoice.planningTier)}
                  {tierBandLabel(invoice.planningTier)
                    ? ` · ${tierBandLabel(invoice.planningTier)}`
                    : ""}
                </p>
                <p className="mt-0.5 text-xs text-textSecondary">
                  {threeDModeLabel(invoice.threeDMode)} · billed separately from vendor payments
                </p>
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-textPrimary">
                {formatInr(invoice.planningFee)}
              </td>
            </tr>
            <tr className="border-t border-borderLight">
              <td className="px-4 py-2.5 text-xs text-textSecondary">Subtotal</td>
              <td className="px-4 py-2.5 text-right text-sm font-semibold text-textPrimary">
                {formatInr(invoice.packagePrice + invoice.planningFee)}
              </td>
            </tr>
            <tr className="border-t border-borderLight">
              <td className="px-4 py-2.5 text-xs text-textSecondary">
                GST / taxes <span className="text-textMuted">— {taxNote}</span>
              </td>
              <td className="px-4 py-2.5 text-right text-xs font-semibold text-textMuted">
                {taxConfigured && typeof invoice.taxAmount === "number"
                  ? formatInr(invoice.taxAmount)
                  : "Not added"}
              </td>
            </tr>
            <tr className="border-t-2 border-ink/15 bg-background">
              <td className="px-4 py-3.5 font-display text-base font-extrabold text-textPrimary">
                Total payable
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-display text-lg font-extrabold text-textPrimary">
                {formatInr(invoice.totalPayable)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* This order */}
      <div className="mt-6 rounded-2xl border border-borderLight bg-surfaceWarm p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
              Amount in this order
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-textPrimary">
              {formatInr(invoice.payableNow)}
            </p>
            <p className="mt-1 text-xs text-textSecondary">
              {invoice.payableNowMilestoneLabel
                ? `Selected instalment: ${invoice.payableNowMilestoneLabel}`
                : "Selected instalment of the package price"}
              {invoice.isExisting ? " · Existing pending order reused" : ""}
            </p>
          </div>
          <div className="space-y-1 text-xs text-textSecondary sm:text-right">
            {invoice.razorpayPaymentId && (
              <p>
                <span className="font-semibold text-textPrimary">Razorpay payment ID:</span>{" "}
                <span className="break-all">{invoice.razorpayPaymentId}</span>
              </p>
            )}
            {invoice.verifiedAt && (
              <p>
                <span className="font-semibold text-textPrimary">Verified at:</span>{" "}
                {formatDateTime(invoice.verifiedAt)}
              </p>
            )}
            {invoice.isTestMode && <p>Payment gateway test mode was reported by the server.</p>}
            {invoice.statusMessage && invoice.status !== "paid" && (
              <p className="max-w-sm">{invoice.statusMessage}</p>
            )}
          </div>
        </div>
        <p className="mt-3 border-t border-borderLight pt-3 text-[11px] leading-relaxed text-textSecondary">
          This order charges the selected package instalment only. The planning fee is shown
          separately and is billed separately from vendor payments. The payment schedule below is
          client instalment timing only — vendor receives 100% of the accepted quote.
        </p>
      </div>

      {/* Separate planning-fee order, if one was created in this session */}
      {planningOrder && pfBadge && (
        <div className="mt-6 rounded-2xl border border-borderLight bg-background/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                Separate planning-fee order
              </p>
              <p className="mt-1 text-sm font-bold text-textPrimary">
                One-time Eventalogy planning fee · {formatInr(planningOrder.amount)}
              </p>
              <p className="mt-0.5 text-xs text-textSecondary">
                {tierShortLabel(planningOrder.tier)}
                {tierBandLabel(planningOrder.tier)
                  ? ` · ${tierBandLabel(planningOrder.tier)}`
                  : ""}{" "}
                · {threeDModeLabel(planningOrder.threeDMode)}
              </p>
              {typeof planningOrder.eventValue === "number" && planningOrder.eventValue > 0 && (
                <p className="text-[11px] text-textMuted">
                  Planning value: {formatInr(planningOrder.eventValue)}
                </p>
              )}
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${pfBadge.className}`}
            >
              <PfBadgeIcon className="h-3.5 w-3.5" />
              {pfBadge.label}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-textSecondary sm:grid-cols-2">
            <p>
              <span className="font-semibold text-textPrimary">Planning-fee invoice no.:</span>{" "}
              <span className="break-all">{planningOrder.invoiceNumber || "—"}</span>
            </p>
            <p>
              <span className="font-semibold text-textPrimary">Order ID:</span>{" "}
              <span className="break-all">{planningOrder.orderId || "—"}</span>
            </p>
            <p>
              <span className="font-semibold text-textPrimary">Payment record:</span>{" "}
              <span className="break-all">{planningOrder.paymentId || "—"}</span>
            </p>
            <p>
              <span className="font-semibold text-textPrimary">Placed:</span>{" "}
              {formatDateTime(planningOrder.createdAt)}
            </p>
            {planningOrder.razorpayPaymentId && (
              <p>
                <span className="font-semibold text-textPrimary">Razorpay payment ID:</span>{" "}
                <span className="break-all">{planningOrder.razorpayPaymentId}</span>
              </p>
            )}
            {planningOrder.verifiedAt && (
              <p>
                <span className="font-semibold text-textPrimary">Verified at:</span>{" "}
                {formatDateTime(planningOrder.verifiedAt)}
              </p>
            )}
          </div>
          {planningOrder.statusMessage && (
            <p className="mt-2 text-[11px] text-textSecondary">{planningOrder.statusMessage}</p>
          )}
          <p className="mt-2 border-t border-borderLight pt-2 text-[10px] leading-relaxed text-textMuted">
            This separate order pays only the one-time planning fee. Package instalments shown
            above are a different order and are never reduced by this fee.
          </p>
        </div>
      )}

      {/* Payment schedule */}
      <div className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-textPrimary">
              Client payment plan
            </h3>
            <p className="text-[11px] text-textSecondary">
              {paymentModelLabel(invoice.paymentModel)} · instalments cover the package price only
            </p>
          </div>
          <p className="text-[11px] font-semibold text-accent-dark">
            Vendor receives 100% of accepted quote
          </p>
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl border border-borderLight">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-background text-[10px] font-bold uppercase tracking-wide text-textMuted">
                <th className="px-4 py-2.5">Instalment</th>
                <th className="px-4 py-2.5 text-right">Share</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoice.milestones.map((milestone) => (
                <tr
                  key={milestone.key}
                  className={`border-t border-borderLight ${
                    milestone.paidNow ? "bg-brand-goldCream/60" : ""
                  }`}
                >
                  <td className="px-4 py-2.5 font-semibold text-textPrimary">
                    {milestone.label}
                    {milestone.paidNow && (
                      <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        This order
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-textSecondary">{milestone.percent}%</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-textPrimary">
                    {formatInr(milestone.amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-textSecondary">
                    {milestoneStatusLabel(milestone, invoice)}
                  </td>
                </tr>
              ))}
              {invoice.milestones.length === 0 && (
                <tr className="border-t border-borderLight">
                  <td colSpan={4} className="px-4 py-3 text-textSecondary">
                    No payment schedule was returned with this order.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tax + notes */}
      <div className="mt-6 space-y-2 border-t border-borderLight pt-4 text-[11px] leading-relaxed text-textSecondary">
        <p className="flex items-start gap-1.5">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            <strong className="font-semibold text-textPrimary">GST / tax note:</strong>{" "}
            {taxConfigured
              ? `${taxNote}.`
              : `${taxNote}. No tax amount has been added or invented on this receipt. This is a proforma invoice/payment receipt, not a GST tax invoice.`}
          </span>
        </p>
        <p>
          The Eventalogy planning fee is a one-time client fee that is billed separately and is
          never deducted from the vendor&apos;s accepted quote. Payment plans describe client
          instalment timing only.
        </p>
        <p>
          Questions about this receipt? Write to{" "}
          <a href="mailto:plan@eventalogy.com" className="font-semibold text-accent-dark underline">
            plan@eventalogy.com
          </a>{" "}
          or WhatsApp{" "}
          <a
            href="https://wa.me/918000093812"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent-dark underline"
          >
            +91 80000 93812
          </a>{" "}
          with your order reference.
        </p>
      </div>

      {/* Actions (hidden in print) */}
      {(showPrintButton || backHref) && (
        <div className="no-print mt-6 flex flex-wrap items-center gap-3 border-t border-borderLight pt-5">
          {showPrintButton && (
            <button
              type="button"
              onClick={handlePrint}
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-glow transition"
            >
              <Printer className="h-4 w-4" />
              <span>Print / Save PDF</span>
            </button>
          )}
          {backHref && (
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2.5 text-xs font-bold text-textPrimary transition-colors hover:border-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to checkout</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
