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
  threeDModeLabel,
  tierBandLabel,
  tierShortLabel,
  type PlanningFeeOrderRecord,
} from "@/lib/checkout";

interface PlanningFeeReceiptCardProps {
  record: PlanningFeeOrderRecord;
  backHref?: string;
  onPrint?: () => void;
  showPrintButton?: boolean;
}

function statusView(status: PlanningFeeOrderRecord["status"]) {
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

export default function PlanningFeeReceiptCard({
  record,
  backHref = "",
  onPrint,
  showPrintButton = true,
}: PlanningFeeReceiptCardProps) {
  const badge = statusView(record.status);
  const BadgeIcon = badge.Icon;
  const taxConfigured =
    record.taxConfigured === true &&
    typeof record.taxAmount === "number" &&
    Number.isFinite(record.taxAmount);
  const taxNote = record.taxNote || "GST/tax not configured";
  const client = record.client;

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
              Planning fee receipt &amp; proforma invoice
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
            One-time planning fee · billed separately from package instalments
          </p>
        </div>
      </div>

      {record.status === "pending" && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <strong className="font-bold">Not paid yet.</strong> This receipt shows a planning fee
          order that is awaiting payment or server verification. It changes to “Payment verified”
          only after Eventalogy confirms the payment on the server.
        </div>
      )}
      {record.status === "verify_failed" && (
        <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800">
          <strong className="font-bold">Payment not verified.</strong>{" "}
          {record.statusMessage ||
            "Eventalogy could not verify this payment. Do not pay again — contact support with your order reference."}
        </div>
      )}
      {record.status === "paid" && record.statusMessage && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-800">
          <strong className="font-bold">Payment verified.</strong> {record.statusMessage}
        </div>
      )}

      {/* Meta grid */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">Invoice no.</p>
          <p className="mt-1 break-all text-sm font-bold text-textPrimary">
            {record.invoiceNumber || "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">Date</p>
          <p className="mt-1 text-sm font-semibold text-textPrimary">
            {formatDateTime(record.createdAt)}
          </p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">
            Order ID (Razorpay)
          </p>
          <p className="mt-1 break-all text-xs font-semibold text-textPrimary">
            {record.orderId || "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-borderLight bg-background/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-textMuted">
            Payment record
          </p>
          <p className="mt-1 break-all text-xs font-semibold text-textPrimary">
            {record.paymentId || "—"}
          </p>
        </div>
      </div>

      {/* Client */}
      {client && (
        <div className="mt-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
            Billed to
          </p>
          <p className="mt-1 text-sm font-bold text-textPrimary">{client.name || "Client"}</p>
          {client.email && <p className="text-xs text-textSecondary">{client.email}</p>}
          {client.phone && <p className="text-xs text-textSecondary">{client.phone}</p>}
          {client.address && (
            <p className="mt-1 whitespace-pre-line text-xs text-textSecondary">{client.address}</p>
          )}
        </div>
      )}

      {/* Line item */}
      <div className="mt-7 overflow-hidden rounded-2xl border border-borderLight">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-background text-[10px] font-bold uppercase tracking-wide text-textMuted">
              <th className="px-4 py-2.5">Description</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-borderLight align-top bg-brand-goldCream/50">
              <td className="px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-accent-dark">
                  Eventalogy one-time planning fee
                </p>
                <p className="mt-0.5 font-semibold text-textPrimary">
                  {tierShortLabel(record.tier)}
                  {tierBandLabel(record.tier) ? ` · ${tierBandLabel(record.tier)}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-textSecondary">
                  {threeDModeLabel(record.threeDMode)} · billed separately from vendor payments
                </p>
                {typeof record.eventValue === "number" && record.eventValue > 0 && (
                  <p className="mt-1 text-[11px] text-textMuted">
                    Planning value basis: {formatInr(record.eventValue)}
                  </p>
                )}
                {record.packageName && (
                  <p className="mt-0.5 text-[11px] text-textMuted">
                    Linked package: {record.packageName}
                  </p>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-textPrimary">
                {formatInr(record.amount)}
              </td>
            </tr>
            <tr className="border-t border-borderLight">
              <td className="px-4 py-2.5 text-xs text-textSecondary">Subtotal</td>
              <td className="px-4 py-2.5 text-right text-sm font-semibold text-textPrimary">
                {formatInr(record.amount)}
              </td>
            </tr>
            <tr className="border-t border-borderLight">
              <td className="px-4 py-2.5 text-xs text-textSecondary">
                GST / taxes <span className="text-textMuted">— {taxNote}</span>
              </td>
              <td className="px-4 py-2.5 text-right text-xs font-semibold text-textMuted">
                {taxConfigured && typeof record.taxAmount === "number"
                  ? formatInr(record.taxAmount)
                  : "Not added"}
              </td>
            </tr>
            <tr className="border-t-2 border-ink/15 bg-background">
              <td className="px-4 py-3.5 font-display text-base font-extrabold text-textPrimary">
                Total payable
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-display text-lg font-extrabold text-textPrimary">
                {formatInr(record.amount)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Order details */}
      <div className="mt-6 rounded-2xl border border-borderLight bg-surfaceWarm p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-textMuted">
              Amount in this order
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-textPrimary">
              {formatInr(record.amount)}
            </p>
            <p className="mt-1 text-xs text-textSecondary">
              One-time planning fee · {tierShortLabel(record.tier)}
              {record.isExisting ? " · Existing pending order reused" : ""}
            </p>
          </div>
          <div className="space-y-1 text-xs text-textSecondary sm:text-right">
            {record.razorpayPaymentId && (
              <p>
                <span className="font-semibold text-textPrimary">Razorpay payment ID:</span>{" "}
                <span className="break-all">{record.razorpayPaymentId}</span>
              </p>
            )}
            {record.verifiedAt && (
              <p>
                <span className="font-semibold text-textPrimary">Verified at:</span>{" "}
                {formatDateTime(record.verifiedAt)}
              </p>
            )}
            {record.isTestMode && (
              <p>Payment gateway test mode was reported by the server.</p>
            )}
            {record.statusMessage && record.status !== "paid" && (
              <p className="max-w-sm">{record.statusMessage}</p>
            )}
          </div>
        </div>
        <p className="mt-3 border-t border-borderLight pt-3 text-[11px] leading-relaxed text-textSecondary">
          This order charges only the one-time Eventalogy planning fee. Package instalments are
          billed separately and are never reduced by this fee. Payment plans are client instalment
          timing only — vendors receive 100% of the accepted quote.
        </p>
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
          The Eventalogy planning fee is a one-time client fee billed separately and is never
          deducted from the vendor&apos;s accepted quote.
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
