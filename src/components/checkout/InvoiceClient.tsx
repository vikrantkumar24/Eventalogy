"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, ReceiptText } from "lucide-react";
import InvoiceCard from "@/components/checkout/InvoiceCard";
import PlanningFeeReceiptCard from "@/components/checkout/PlanningFeeReceiptCard";
import {
  emptyCheckoutReceipts,
  loadCheckoutReceipts,
  type CheckoutReceipts,
} from "@/lib/checkout";

export default function InvoiceClient() {
  const [receipts, setReceipts] = useState<CheckoutReceipts>(() => emptyCheckoutReceipts());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReceipts(loadCheckoutReceipts());
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-16 text-sm text-textSecondary">
        <Loader2 className="h-4 w-4 animate-spin text-accent-dark" />
        Loading invoice…
      </div>
    );
  }

  const { packageOrder, planningFeeOrder } = receipts;
  const hasBoth = Boolean(packageOrder && planningFeeOrder);

  if (!packageOrder && !planningFeeOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="rounded-3xl border border-dashed border-borderLight bg-white p-8 text-center shadow-soft">
          <ReceiptText className="mx-auto h-8 w-8 text-accent-dark" />
          <h1 className="mt-3 font-display text-2xl font-extrabold text-textPrimary">
            No invoice to show yet
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-textSecondary">
            Create a package order or a separate planning-fee order from checkout and your
            printable invoice will appear here. Receipts are kept in this browser tab for this
            session, so open this page from checkout after creating an order.
          </p>
          <Link
            href="/checkout"
            className="gradient-cta mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-glow"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Go to checkout</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent-dark">
            Invoice &amp; receipt
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-textPrimary">
            {hasBoth ? "Your Eventalogy receipts" : "Your Eventalogy receipt"}
          </h1>
          <p className="mt-1 text-xs text-textSecondary">
            {hasBoth
              ? "Your package order and separate planning-fee order are shown together on one printable invoice."
              : "Use “Print / Save PDF” to print this receipt or save it as a PDF from your browser’s print dialog."}
          </p>
        </div>
        <Link
          href="/checkout"
          className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to checkout</span>
        </Link>
      </div>
      {packageOrder ? (
        <InvoiceCard
          invoice={packageOrder}
          planningFeeOrder={planningFeeOrder}
          backHref="/checkout"
          showPrintButton
        />
      ) : planningFeeOrder ? (
        <PlanningFeeReceiptCard record={planningFeeOrder} backHref="/checkout" showPrintButton />
      ) : null}
    </div>
  );
}
