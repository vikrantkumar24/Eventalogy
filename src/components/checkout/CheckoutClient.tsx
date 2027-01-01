"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  friendlyAuthError,
  getStudioAuth,
  signInWithEmail,
  signInWithGoogle,
  signOutFromStudio,
  subscribeStudioAuth,
} from "@/components/wedding3d/firebaseAuth";
import InvoiceCard from "@/components/checkout/InvoiceCard";
import {
  buildInvoiceNumber,
  DEFAULT_PAYMENT_MODELS,
  DEFAULT_PAYMENT_MODEL,
  fetchCatalogPackagesFallback,
  fetchCheckoutPackages,
  fetchCheckoutQuote,
  fetchPaymentModels,
  formatInr,
  getRazorpayConstructor,
  isPaymentModelKey,
  loadCheckoutInvoice,
  loadRazorpayScript,
  parseEventValueInput,
  saveCheckoutInvoice,
  threeDModeLabel,
  tierBandLabel,
  tierShortLabel,
  type CheckoutInvoice,
  type CheckoutPackage,
  type CheckoutQuote,
  type PaymentModelOption,
  type RazorpaySuccessResponse,
} from "@/lib/checkout";

const FIELD =
  "w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-sm text-textPrimary outline-none placeholder:text-textMuted focus:border-accent disabled:opacity-60";
const LABEL = "block text-[11px] font-bold uppercase tracking-[0.12em] text-textSecondary";
const CARD = "rounded-3xl border border-ink/10 bg-white p-5 shadow-soft sm:p-6";

function smallButtonClass(active = false): string {
  return active
    ? "rounded-full bg-ink px-3.5 py-1.5 text-xs font-bold text-white transition"
    : "rounded-full border border-ink/15 bg-white px-3.5 py-1.5 text-xs font-bold text-textPrimary transition hover:border-accent";
}

export default function CheckoutClient() {
  const searchParams = useSearchParams();
  const initialPackageId = (searchParams.get("packageId") || searchParams.get("pkg") || "").trim();
  const initialEventValueRaw = (searchParams.get("eventValue") || "").trim();
  const initialModelRaw = (searchParams.get("paymentModel") || "").trim().toLowerCase();
  const initialBookingId = (searchParams.get("bookingId") || "").trim();
  const initialEventId = (searchParams.get("eventId") || "").trim();
  const initialMilestoneKey = (searchParams.get("milestoneTranche") || "").trim();

  const [packages, setPackages] = useState<CheckoutPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState(initialPackageId);

  const [useCustomEventValue, setUseCustomEventValue] = useState(Boolean(initialEventValueRaw));
  const [eventValueInput, setEventValueInput] = useState(initialEventValueRaw);
  const [debouncedEventValue, setDebouncedEventValue] = useState<number | undefined>(() =>
    initialEventValueRaw ? parseEventValueInput(initialEventValueRaw) ?? undefined : undefined
  );

  const [paymentModel, setPaymentModel] = useState<string>(() =>
    isPaymentModelKey(initialModelRaw) ? initialModelRaw : DEFAULT_PAYMENT_MODEL
  );
  const [models, setModels] = useState<PaymentModelOption[]>(DEFAULT_PAYMENT_MODELS);
  const [gatewayTestMode, setGatewayTestMode] = useState(false);

  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [selectedMilestoneKey, setSelectedMilestoneKey] = useState(initialMilestoneKey);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [bookingId, setBookingId] = useState(initialBookingId);
  const [eventId, setEventId] = useState(initialEventId);
  const [showRefFields, setShowRefFields] = useState(Boolean(initialBookingId || initialEventId));

  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<CheckoutInvoice | null>(null);
  const invoiceRef = useRef<CheckoutInvoice | null>(null);

  const updateInvoiceState = useCallback((next: CheckoutInvoice) => {
    invoiceRef.current = next;
    setInvoice(next);
    saveCheckoutInvoice(next);
  }, []);

  /* ---------------------------- data loading ---------------------------- */

  const loadPackages = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError(null);
    try {
      const list = await fetchCheckoutPackages();
      setPackages(list);
      if (list.length > 0) {
        setSelectedPackageId((prev) => {
          if (prev && list.some((pkg) => pkg.id === prev)) return prev;
          return prev || list[0].id;
        });
      }
    } catch (primaryError) {
      try {
        const fallback = await fetchCatalogPackagesFallback();
        setPackages(fallback);
        if (fallback.length > 0) {
          setSelectedPackageId((prev) => {
            if (prev && fallback.some((pkg) => pkg.id === prev)) return prev;
            return prev || fallback[0].id;
          });
        } else {
          setPackagesError(
            primaryError instanceof Error && primaryError.message
              ? primaryError.message
              : "No packages are available for checkout right now."
          );
        }
      } catch {
        setPackagesError(
          primaryError instanceof Error && primaryError.message
            ? primaryError.message
            : "Could not load packages for checkout."
        );
      }
    } finally {
      setPackagesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  useEffect(() => {
    let cancelled = false;
    fetchPaymentModels()
      .then((info) => {
        if (cancelled) return;
        if (info.models.length > 0) setModels(info.models);
        setGatewayTestMode(info.isTestMode);
        if (!searchParams.get("paymentModel")) {
          if (isPaymentModelKey(info.defaultPaymentModel)) {
            setPaymentModel(info.defaultPaymentModel);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setModels(DEFAULT_PAYMENT_MODELS);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeStudioAuth((nextUser) => {
      setUser(nextUser || null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    setClientEmail((prev) => (prev.trim() ? prev : user.email || ""));
    setClientName((prev) => (prev.trim() ? prev : user.displayName || ""));
  }, [user]);

  /* ------------------------- event value + quote ------------------------- */

  const parsedCustomEventValue = useMemo(() => {
    if (!useCustomEventValue) {
      return { value: undefined as number | undefined, error: null as string | null };
    }
    const raw = eventValueInput.trim();
    if (!raw) return { value: undefined, error: null };
    const parsed = parseEventValueInput(raw);
    if (!parsed) {
      return {
        value: undefined,
        error: "Enter a positive event value in rupees (for example 250000 or ₹2,50,000).",
      };
    }
    return { value: parsed, error: null };
  }, [useCustomEventValue, eventValueInput]);

  const eventValueInputError = parsedCustomEventValue.error;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedEventValue(parsedCustomEventValue.value);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [parsedCustomEventValue.value]);

  useEffect(() => {
    if (!selectedPackageId) {
      setQuote(null);
      setQuoteError(null);
      setQuoteLoading(false);
      return;
    }
    if (eventValueInputError) {
      setQuote(null);
      setQuoteLoading(false);
      setQuoteError(eventValueInputError);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError(null);
    fetchCheckoutQuote({
      packageId: selectedPackageId,
      eventValue: debouncedEventValue,
      paymentModel,
    })
      .then((nextQuote) => {
        if (cancelled) return;
        setQuote(nextQuote);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setQuote(null);
        setQuoteError(
          error instanceof Error && error.message
            ? error.message
            : "Could not load the checkout quote."
        );
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPackageId, debouncedEventValue, paymentModel, eventValueInputError]);

  useEffect(() => {
    if (!quote) return;
    const milestones = quote.paymentSchedule.milestones;
    if (milestones.length === 0) {
      setSelectedMilestoneKey("");
      return;
    }
    setSelectedMilestoneKey((prev) =>
      prev && milestones.some((milestone) => milestone.key === prev) ? prev : milestones[0].key
    );
  }, [quote]);

  const selectedPackage =
    packages.find((pkg) => pkg.id === selectedPackageId) || null;
  const selectedMilestone =
    quote?.paymentSchedule.milestones.find((milestone) => milestone.key === selectedMilestoneKey) ||
    quote?.paymentSchedule.milestones[0] ||
    null;
  const selectedModelLabel =
    models.find((model) => model.id === paymentModel)?.label || paymentModel;

  /* ------------------------------- auth --------------------------------- */

  const onEmailSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    setAuthBusy("email");
    try {
      await signInWithEmail(email, password);
      setPassword("");
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setAuthBusy(null);
    }
  };

  const onGoogleSignIn = async () => {
    if (authBusy) return;
    setAuthError(null);
    setAuthBusy("google");
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setAuthBusy(null);
    }
  };

  const signOut = async () => {
    await signOutFromStudio();
    setAuthError(null);
  };

  /* ----------------------- payment verification ------------------------- */

  const verifyPayment = useCallback(
    async (response: RazorpaySuccessResponse, fallbackInvoice: CheckoutInvoice) => {
      const currentUser = getStudioAuth().currentUser;
      const orderId = String(response?.razorpay_order_id || fallbackInvoice.orderId || "");
      const paymentId = String(response?.razorpay_payment_id || "");
      const signature = String(response?.razorpay_signature || "");
      const base =
        invoiceRef.current && invoiceRef.current.orderId === orderId
          ? invoiceRef.current
          : fallbackInvoice;

      const markFailed = (message: string) => {
        updateInvoiceState({
          ...base,
          status: "verify_failed",
          razorpayPaymentId: paymentId || base.razorpayPaymentId,
          statusMessage: message,
        });
        setOrderError(message);
      };

      if (!orderId || !paymentId || !signature) {
        markFailed(
          "Razorpay returned an incomplete payment response, so the payment could not be verified. No paid status is shown."
        );
        return;
      }
      if (!currentUser) {
        markFailed(
          "You were signed out before the payment could be verified. Sign in again and contact support with your order reference."
        );
        return;
      }

      updateInvoiceState({
        ...base,
        status: "pending",
        razorpayPaymentId: paymentId,
        statusMessage: "Payment completed in Razorpay — waiting for server verification…",
      });

      try {
        const token = await currentUser.getIdToken();
        const res = await fetch("/api/studio/payments/verify", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
          }),
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          markFailed(
            typeof data?.error === "string" && data.error
              ? `${data.error} Do not pay again — contact support with order ${orderId}.`
              : `Eventalogy could not verify this payment. Do not pay again — contact support with order ${orderId}.`
          );
          return;
        }
        const latest =
          invoiceRef.current && invoiceRef.current.orderId === orderId
            ? invoiceRef.current
            : base;
        updateInvoiceState({
          ...latest,
          status: "paid",
          razorpayPaymentId: paymentId,
          verifiedAt: new Date().toISOString(),
          statusMessage: "Payment verified by Eventalogy on the server.",
        });
        setOrderError(null);
        setOrderNotice(
          "Payment verified. Your receipt has been updated to “Payment verified”."
        );
      } catch {
        markFailed(
          `Could not reach Eventalogy to verify this payment. Do not pay again — contact support with order ${orderId}.`
        );
      }
    },
    [updateInvoiceState]
  );

  /* ----------------------------- create order --------------------------- */

  const onCreateOrder = async () => {
    if (orderBusy) return;
    setOrderError(null);
    setOrderNotice(null);

    if (!quote || quoteLoading) {
      setOrderError("Wait for the latest quote to finish loading before creating an order.");
      return;
    }
    if (!selectedMilestone) {
      setOrderError("Choose an instalment to pay before creating an order.");
      return;
    }
    const currentUser = getStudioAuth().currentUser;
    if (!currentUser) {
      setOrderError("Sign in to create your order.");
      return;
    }
    const trimmedName = clientName.trim();
    const trimmedEmail = clientEmail.trim();
    if (trimmedName.length < 2) {
      setOrderError("Enter the client name for the invoice.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setOrderError("Enter a valid email address for the invoice.");
      return;
    }

    setOrderBusy(true);
    try {
      const token = await currentUser.getIdToken();
      // Server derives all amounts from trusted booking/package documents.
      const payload: Record<string, unknown> = {
        packageId: quote.package.id,
        paymentModel: quote.paymentModel || paymentModel,
        milestoneTranche: selectedMilestone.key,
      };
      if (bookingId.trim()) payload.bookingId = bookingId.trim();
      if (eventId.trim()) payload.eventId = eventId.trim();

      const res = await fetch("/api/studio/payments/create-order", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const apiError =
          typeof data?.error === "string" && data.error
            ? data.error
            : typeof data?.message === "string" && data.message
              ? data.message
              : "Could not create the payment order.";
        const needsReference =
          !bookingId.trim() &&
          !eventId.trim() &&
          res.status === 400 &&
          /bookingId|eventId|booking or event/i.test(apiError);
        setOrderError(
          needsReference
            ? `${apiError} Order creation needs a confirmed booking or event reference — open “Link a booking or event” above and paste the booking or event ID from your confirmation, or open checkout from your booking link.`
            : apiError
        );
        return;
      }

      const orderId = String(data?.orderId || data?.razorpayOrderId || "");
      const paymentId = String(data?.paymentId || "");
      if (!orderId && !paymentId) {
        setOrderError(
          "The server did not return an order reference, so no payment was started. Try again or contact support."
        );
        return;
      }

      const rawAmount = Number(data?.amount);
      const payableNow =
        Number.isFinite(rawAmount) && rawAmount > 0
          ? rawAmount / 100
          : selectedMilestone.amount;
      const responsePlanningFee = Number(data?.planningFee);
      const planningFee = Number.isFinite(responsePlanningFee) && responsePlanningFee >= 0
        ? responsePlanningFee
        : quote.planningFee;
      const planningTier =
        typeof data?.planningTier === "string" && data.planningTier
          ? data.planningTier
          : quote.planningTier;
      const threeDMode =
        data?.threeDMode === "none" ||
        data?.threeDMode === "optional" ||
        data?.threeDMode === "included"
          ? data.threeDMode
          : quote.threeDMode;
      const packagePrice = quote.packagePrice;
      const totalPayable = packagePrice + planningFee;

      const previousInvoice = loadCheckoutInvoice();
      const sameOrder =
        Boolean(previousInvoice) &&
        (previousInvoice?.orderId === orderId ||
          (Boolean(paymentId) && previousInvoice?.paymentId === paymentId));
      const createdDate =
        sameOrder && previousInvoice?.createdAt ? new Date(previousInvoice.createdAt) : new Date();
      const invoiceNumber =
        sameOrder && previousInvoice?.invoiceNumber
          ? previousInvoice.invoiceNumber
          : buildInvoiceNumber(orderId, paymentId, createdDate);

      const newInvoice: CheckoutInvoice = {
        invoiceNumber,
        orderId,
        paymentId,
        createdAt: createdDate.toISOString(),
        client: {
          name: trimmedName,
          email: trimmedEmail,
          phone: clientPhone.trim() || undefined,
          address: clientAddress.trim() || undefined,
        },
        packageId: quote.package.id,
        packageName: quote.package.name,
        packageDescription: quote.package.description || undefined,
        packagePrice,
        eventValue: quote.eventValue,
        planningFee,
        planningTier,
        planningTierLabel: quote.planningTierLabel,
        threeDMode,
        paymentModel: quote.paymentModel || paymentModel,
        milestones: quote.paymentSchedule.milestones.map((milestone) => ({
          key: milestone.key,
          label: milestone.label,
          percent: milestone.percent,
          amount: milestone.amount,
          status: milestone.status,
          paidNow: milestone.key === selectedMilestone.key,
        })),
        payableNow,
        payableNowMilestoneKey: selectedMilestone.key,
        payableNowMilestoneLabel: selectedMilestone.label,
        totalPayable,
        currency: typeof data?.currency === "string" && data.currency ? data.currency : quote.currency,
        status: "pending",
        statusMessage: data?.isExisting
          ? "Existing pending order reused — payment is still pending."
          : "Order created — payment is still pending.",
        isExisting: data?.isExisting === true,
        isTestMode: data?.isTestMode === true,
      };
      updateInvoiceState(newInvoice);

      window.setTimeout(() => {
        document.getElementById("checkout-invoice")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 180);

      const keyId = typeof data?.keyId === "string" ? data.keyId : "";
      const isTestMode = data?.isTestMode === true;
      const amountPaise =
        Number.isFinite(rawAmount) && rawAmount > 0
          ? Math.round(rawAmount)
          : Math.round(payableNow * 100);

      let canOpenCheckout = false;
      if (orderId && keyId) {
        const loaded = await loadRazorpayScript();
        canOpenCheckout = loaded && Boolean(getRazorpayConstructor());
      }
      const RazorpayCtor = canOpenCheckout ? getRazorpayConstructor() : null;

      if (orderId && keyId && RazorpayCtor) {
        try {
          const checkout = new RazorpayCtor({
            key: keyId,
            amount: amountPaise,
            currency: newInvoice.currency,
            name: "Eventalogy",
            description: `${quote.package.name} — ${selectedMilestone.label}`.slice(0, 120),
            order_id: orderId,
            prefill: {
              name: trimmedName,
              email: trimmedEmail,
              contact: clientPhone.trim() || undefined,
            },
            notes: {
              packageId: quote.package.id,
              paymentModel: newInvoice.paymentModel,
              milestoneTranche: selectedMilestone.key,
              planningTier,
            },
            theme: { color: "#996515" },
            handler: (response: RazorpaySuccessResponse) => {
              void verifyPayment(response, newInvoice);
            },
            modal: {
              ondismiss: () => {
                const current = invoiceRef.current;
                if (current && current.orderId === orderId && current.status === "pending") {
                  updateInvoiceState({
                    ...current,
                    statusMessage:
                      "Checkout window was closed before payment finished. The order is still pending.",
                  });
                }
                setOrderNotice(
                  `Order ${orderId} is saved as pending. You can reopen payment from this page or your Eventalogy workspace. Do not pay again if you already completed a payment.`
                );
              },
            },
          });
          checkout.on?.("payment.failed", (payload: any) => {
            const description =
              payload?.error?.description ||
              payload?.error?.reason ||
              "The payment attempt did not succeed.";
            setOrderError(
              `Payment failed in Razorpay: ${description} Your order ${orderId} is still pending.`
            );
            const current = invoiceRef.current;
            if (current && current.orderId === orderId && current.status === "pending") {
              updateInvoiceState({
                ...current,
                statusMessage: `Payment failed in Razorpay: ${description} You can try again; the order is still pending.`,
              });
            }
          });
          checkout.open();
          setOrderNotice(
            `Order created (${orderId}). Complete the payment securely in the Razorpay window. This receipt stays “Pending payment” until Eventalogy verifies the payment on the server.`
          );
        } catch {
          setOrderNotice(
            `Order created — reference ${orderId}. The Razorpay checkout window could not open in this browser. Keep this reference and continue from your Eventalogy workspace or contact support; do not pay again.`
          );
        }
      } else {
        const reason = isTestMode
          ? "The payment gateway is running in test mode or did not return a public Razorpay key, so the payment window was not opened."
          : !keyId
            ? "The server did not return a Razorpay key, so the payment window was not opened."
            : "The Razorpay checkout script could not be loaded in this browser.";
        setOrderNotice(
          `Order created — reference ${orderId || paymentId}. ${reason} Keep this reference and continue from your Eventalogy workspace or contact support; do not pay again.`
        );
      }
    } catch (error) {
      setOrderError(
        error instanceof Error && error.message
          ? error.message
          : "Could not create the payment order. Check your connection and try again."
      );
    } finally {
      setOrderBusy(false);
    }
  };

  /* --------------------------------- UI --------------------------------- */

  const selectedRefs = [
    bookingId.trim() ? `Booking ${bookingId.trim()}` : "",
    eventId.trim() ? `Event ${eventId.trim()}` : "",
  ].filter(Boolean);

  return (
    <div className="bg-background text-textPrimary">
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {/* Header */}
        <div className="flex flex-col gap-5 border-b border-ink/10 pb-7">
          <Link
            href="/pricing"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-textSecondary hover:text-textPrimary"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to packages</span>
          </Link>
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                <Sparkles className="h-3.5 w-3.5" />
                Checkout &amp; planning fee
              </p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
                Review your package, planning fee &amp; payment plan
              </h1>
              <p className="text-sm leading-relaxed text-textSecondary">
                The Eventalogy one-time planning fee is shown as a separate line from the package
                estimate. Pick a client payment plan, sign in and create your secure payment order.
                Your receipt is ready to print or save as PDF.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-textSecondary">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-white px-3 py-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Server-verified payments
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-white px-3 py-1.5">
                <ReceiptText className="h-3.5 w-3.5 text-accent-dark" /> Printable invoice
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:gap-8">
          {/* LEFT: configuration */}
          <div className="space-y-6">
            {/* 1. Package */}
            <section className={CARD}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                    Step 1
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-textPrimary">
                    Choose a package
                  </h2>
                </div>
                {selectedPackage && (
                  <Link
                    href={`/packages/${encodeURIComponent(selectedPackage.id)}`}
                    className="text-xs font-semibold text-accent-dark underline-offset-2 hover:underline"
                  >
                    View package
                  </Link>
                )}
              </div>

              {packagesLoading ? (
                <div className="mt-4 flex items-center gap-2 text-sm text-textSecondary">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-dark" />
                  Loading packages…
                </div>
              ) : packagesError ? (
                <div className="mt-4 rounded-2xl border border-dashed border-borderLight bg-background p-4">
                  <p className="text-sm font-semibold text-textPrimary">{packagesError}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void loadPackages()}
                      className="rounded-full bg-ink px-4 py-2 text-xs font-bold text-white"
                    >
                      Try again
                    </button>
                    <Link
                      href="/pricing"
                      className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold text-textPrimary"
                    >
                      Browse packages
                    </Link>
                  </div>
                </div>
              ) : packages.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-borderLight bg-background p-4">
                  <p className="text-sm font-semibold text-textPrimary">
                    No packages are available for checkout right now.
                  </p>
                  <p className="mt-1 text-xs text-textSecondary">
                    Package checkouts open once a partner package is live. Browse the catalog or
                    start with a custom brief.
                  </p>
                  <Link
                    href="/pricing"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-bold text-white"
                  >
                    <span>Browse packages</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <>
                  <label htmlFor="checkout-package" className={`${LABEL} mt-4`}>
                    Package
                  </label>
                  <select
                    id="checkout-package"
                    value={selectedPackageId}
                    onChange={(event) => setSelectedPackageId(event.target.value)}
                    className={`${FIELD} mt-1.5`}
                  >
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name}
                        {pkg.effectivePrice > 0
                          ? ` — ${formatInr(pkg.effectivePrice)}`
                          : ""}
                      </option>
                    ))}
                  </select>
                  {(quote?.package || selectedPackage) && (
                    <div className="mt-3 rounded-2xl border border-borderLight bg-background/60 p-4">
                      <p className="text-sm font-bold text-textPrimary">
                        {(quote?.package || selectedPackage)?.name}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-textSecondary">
                        {(quote?.package || selectedPackage)?.description ||
                          "Package details are confirmed in your written quote."}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-textSecondary">
                        <span className="rounded-full bg-white px-2.5 py-1">
                          Package price{" "}
                          {formatInr(
                            quote?.packagePrice ?? (quote?.package || selectedPackage)?.effectivePrice
                          )}
                        </span>
                        {(quote?.package || selectedPackage)?.servicesCount ? (
                          <span className="rounded-full bg-white px-2.5 py-1">
                            {(quote?.package || selectedPackage)?.servicesCount} services included
                          </span>
                        ) : null}
                        {(quote?.package || selectedPackage)?.official ? (
                          <span className="rounded-full bg-brand-goldLight px-2.5 py-1 text-accent-dark">
                            Official Eventalogy plan
                          </span>
                        ) : null}
                        {(quote?.package || selectedPackage)?.discount ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                            {formatInr((quote?.package || selectedPackage)?.discount)} discount listed
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* 2. Event value */}
            <section className={CARD}>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Step 2
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-textPrimary">
                Planning value (event value)
              </h2>
              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-borderLight bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-textPrimary">
                      {useCustomEventValue
                        ? "Using your entered event value"
                        : "Using the selected package price"}
                    </p>
                    <p className="mt-0.5 text-xs text-textSecondary">
                      The event value sets the planning-fee tier and 3D mode. It does not change the
                      package price or instalment amounts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !useCustomEventValue;
                      setUseCustomEventValue(next);
                      if (!next) setDebouncedEventValue(undefined);
                    }}
                    className={smallButtonClass(false)}
                  >
                    {useCustomEventValue
                      ? "Use package price instead"
                      : "Enter a different event value"}
                  </button>
                </div>
                {useCustomEventValue ? (
                  <div>
                    <label htmlFor="event-value-input" className={LABEL}>
                      Event value in rupees
                    </label>
                    <input
                      id="event-value-input"
                      type="text"
                      inputMode="numeric"
                      value={eventValueInput}
                      onChange={(event) => setEventValueInput(event.target.value)}
                      placeholder="e.g. 250000"
                      className={`${FIELD} mt-1.5`}
                      disabled={orderBusy}
                    />
                    <p className="mt-1.5 text-[11px] text-textMuted">
                      Type a number like 250000 or ₹2,50,000. Leave blank to use the package price.
                    </p>
                    {eventValueInputError && (
                      <p className="mt-1.5 text-xs font-semibold text-red-700">
                        {eventValueInputError}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-textPrimary">
                    Package price basis:{" "}
                    {quote
                      ? formatInr(quote.packagePrice)
                      : selectedPackage
                        ? formatInr(selectedPackage.effectivePrice)
                        : "—"}
                  </p>
                )}
              </div>
            </section>

            {/* 3. Payment plan */}
            <section className={CARD}>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Step 3
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-textPrimary">
                Choose your client payment plan
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {models.map((model) => {
                  const active = paymentModel === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => setPaymentModel(model.id)}
                      aria-pressed={active}
                      className={`rounded-2xl border p-4 text-left transition ${
                        active
                          ? "border-accent bg-brand-goldCream shadow-soft"
                          : "border-ink/10 bg-white hover:border-accent/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-bold text-textPrimary">
                          {model.label}
                        </span>
                        {active && (
                          <span className="rounded-full bg-ink px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-textSecondary">
                        {model.description}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {model.tranches.map((tranche) => (
                          <span
                            key={tranche.key}
                            className="rounded-lg bg-background px-2 py-1 text-[10px] font-bold text-textPrimary"
                          >
                            {tranche.percent}%{" "}
                            <span className="font-medium text-textMuted">
                              {tranche.stage || tranche.label}
                            </span>
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 rounded-xl border border-borderLight bg-background/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-textSecondary">
                <strong className="font-semibold text-textPrimary">Client payment plan</strong> —
                vendor receives 100% of the accepted quote; planning fee billed separately. These
                plans only change when the client pays instalments; they never reduce the
                vendor&apos;s payout.
              </p>
            </section>

            {/* 4. Billing details */}
            <section className={CARD}>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Step 4
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-textPrimary">
                Billing details for your invoice
              </h2>
              <p className="mt-1 text-xs text-textSecondary">
                These details appear on your printable receipt. They are not used to calculate the
                price.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="client-name" className={LABEL}>
                    Full name *
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className={`${FIELD} mt-1.5`}
                    disabled={orderBusy}
                  />
                </div>
                <div>
                  <label htmlFor="client-email" className={LABEL}>
                    Email *
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    value={clientEmail}
                    onChange={(event) => setClientEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={`${FIELD} mt-1.5`}
                    disabled={orderBusy}
                  />
                </div>
                <div>
                  <label htmlFor="client-phone" className={LABEL}>
                    Phone (optional)
                  </label>
                  <input
                    id="client-phone"
                    type="tel"
                    value={clientPhone}
                    onChange={(event) => setClientPhone(event.target.value)}
                    placeholder="+91 98765 43210"
                    autoComplete="tel"
                    className={`${FIELD} mt-1.5`}
                    disabled={orderBusy}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="client-address" className={LABEL}>
                    Billing address / notes (optional)
                  </label>
                  <textarea
                    id="client-address"
                    value={clientAddress}
                    onChange={(event) => setClientAddress(event.target.value)}
                    rows={2}
                    placeholder="Address or billing note for the invoice"
                    className={`${FIELD} mt-1.5 resize-y`}
                    disabled={orderBusy}
                  />
                </div>
              </div>
            </section>

            {/* 5. Sign in */}
            <section id="checkout-signin" className={`${CARD} scroll-mt-24`}>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Step 5
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-textPrimary">
                Sign in to place your order
              </h2>
              <p className="mt-1 text-xs text-textSecondary">
                You can review the quote as a guest. Signing in links the payment order and invoice
                to your Eventalogy client account.
              </p>

              {!authReady ? (
                <div className="mt-4 flex items-center gap-2 text-sm text-textSecondary">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-dark" />
                  Checking sign-in…
                </div>
              ) : user ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    <div>
                      <p className="text-xs font-bold text-emerald-900">Signed in</p>
                      <p className="break-all text-xs text-emerald-800">
                        {user.email || user.displayName || user.uid}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-bold text-emerald-900 hover:border-emerald-500"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              ) : (
                <div className="mt-4 max-w-md space-y-3">
                  <form onSubmit={onEmailSignIn} className="space-y-3">
                    <div>
                      <label htmlFor="checkout-email" className={LABEL}>
                        Email address
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                        className={`${FIELD} mt-1.5`}
                        disabled={authBusy !== null}
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-password" className={LABEL}>
                        Password
                      </label>
                      <input
                        id="checkout-password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Your password"
                        autoComplete="current-password"
                        required
                        className={`${FIELD} mt-1.5`}
                        disabled={authBusy !== null}
                      />
                    </div>
                    {authError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                      >
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={authBusy !== null}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white transition hover:bg-ink-soft disabled:opacity-60"
                    >
                      {authBusy === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Sign in with email
                    </button>
                  </form>
                  <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-textMuted">
                    <span className="h-px flex-1 bg-borderLight" />
                    or
                    <span className="h-px flex-1 bg-borderLight" />
                  </div>
                  <button
                    type="button"
                    onClick={() => void onGoogleSignIn()}
                    disabled={authBusy !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm font-semibold text-textPrimary transition hover:border-accent disabled:opacity-60"
                  >
                    {authBusy === "google" ? (
                      <Loader2 className="h-4 w-4 animate-spin text-accent-dark" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-accent-dark" />
                    )}
                    Continue with Google
                  </button>
                  <p className="text-[11px] text-textMuted">
                    By continuing you agree to Eventalogy&apos;s{" "}
                    <Link href="/terms" className="font-semibold text-accent-dark underline">
                      terms
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" className="font-semibold text-accent-dark underline">
                      privacy policy
                    </Link>
                    .
                  </p>
                </div>
              )}
            </section>

            {/* Booking/event link */}
            <section className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-textPrimary">
                    Link a booking or event{" "}
                    <span className="text-xs font-medium text-textMuted">(optional)</span>
                  </h2>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-textSecondary">
                    Eventalogy orders attach to a confirmed booking or event record. If you have a
                    booking confirmation, paste its booking or event ID here so the order links to
                    it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRefFields((prev) => !prev)}
                  className={smallButtonClass(showRefFields)}
                >
                  {showRefFields ? "Hide reference fields" : "Add booking / event reference"}
                </button>
              </div>
              {showRefFields && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="booking-id" className={LABEL}>
                      Booking ID
                    </label>
                    <input
                      id="booking-id"
                      type="text"
                      value={bookingId}
                      onChange={(event) => setBookingId(event.target.value)}
                      placeholder="From your booking confirmation"
                      className={`${FIELD} mt-1.5`}
                      disabled={orderBusy}
                    />
                  </div>
                  <div>
                    <label htmlFor="event-id" className={LABEL}>
                      Event ID
                    </label>
                    <input
                      id="event-id"
                      type="text"
                      value={eventId}
                      onChange={(event) => setEventId(event.target.value)}
                      placeholder="From your event workspace"
                      className={`${FIELD} mt-1.5`}
                      disabled={orderBusy}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-textMuted sm:col-span-2">
                    If both are blank, checkout sends a package-only order request. If the server
                    needs a confirmed booking or event, it will tell you in the order panel and you
                    can add the reference here without losing your quote.
                  </p>
                </div>
              )}
              {selectedRefs.length > 0 && (
                <p className="mt-3 text-[11px] font-semibold text-accent-dark">
                  Linked reference: {selectedRefs.join(" · ")}
                </p>
              )}
            </section>
          </div>

          {/* RIGHT: summary */}
          <aside className="space-y-4 lg:self-start">
            <section className="rounded-3xl border border-ink/10 bg-white p-5 shadow-card sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-textPrimary">
                  Order summary
                </h2>
                {quoteLoading && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-textMuted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-dark" />
                    Updating
                  </span>
                )}
              </div>

              {quoteError ? (
                <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-700">
                  <p className="font-bold">Could not build the quote</p>
                  <p className="mt-1">{quoteError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedPackageId) return;
                      setQuoteError(null);
                      setQuoteLoading(true);
                      fetchCheckoutQuote({
                        packageId: selectedPackageId,
                        eventValue: debouncedEventValue,
                        paymentModel,
                      })
                        .then((nextQuote) => setQuote(nextQuote))
                        .catch((error: unknown) =>
                          setQuoteError(
                            error instanceof Error && error.message
                              ? error.message
                              : "Could not load the checkout quote."
                          )
                        )
                        .finally(() => setQuoteLoading(false));
                    }}
                    className="mt-2 rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-bold text-white"
                  >
                    Try again
                  </button>
                </div>
              ) : !quote ? (
                <div className="mt-4 space-y-3">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-surfaceElevated" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-surfaceElevated" />
                  <div className="h-8 w-full animate-pulse rounded-xl bg-surfaceElevated" />
                  <p className="text-xs text-textSecondary">
                    {packagesLoading
                      ? "Loading packages…"
                      : selectedPackageId
                        ? "Loading your quote…"
                        : "Choose a package to see your quote."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-textPrimary">Package estimate</p>
                        <p className="mt-0.5 text-[11px] text-textMuted">{quote.package.name}</p>
                      </div>
                      <p className="whitespace-nowrap text-sm font-bold text-textPrimary">
                        {formatInr(quote.packagePrice)}
                      </p>
                    </div>
                    <div className="flex items-start justify-between gap-3 border-t border-borderLight pt-3">
                      <div>
                        <p className="text-xs font-semibold text-textPrimary">
                          Eventalogy one-time planning fee
                        </p>
                        <p className="mt-0.5 text-[11px] text-textMuted">
                          {tierShortLabel(quote.planningTier)}
                          {tierBandLabel(quote.planningTier)
                            ? ` · ${tierBandLabel(quote.planningTier)}`
                            : ""}
                        </p>
                        <p className="text-[11px] text-textMuted">
                          {threeDModeLabel(quote.threeDMode)}
                        </p>
                        {typeof quote.eventValue === "number" && quote.eventValue > 0 && (
                          <p className="text-[11px] text-textMuted">
                            Planning value: {formatInr(quote.eventValue)}
                          </p>
                        )}
                        <span className="mt-1 inline-block rounded-full bg-brand-goldLight px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-accent-dark">
                          Billed separately
                        </span>
                      </div>
                      <p className="whitespace-nowrap text-sm font-bold text-textPrimary">
                        {formatInr(quote.planningFee)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-ink/15 pt-3">
                      <p className="font-display text-sm font-extrabold text-textPrimary">
                        Total payable
                      </p>
                      <p className="font-display text-xl font-extrabold text-textPrimary">
                        {formatInr(quote.totalPayable)}
                      </p>
                    </div>
                    <p className="text-[10px] leading-relaxed text-textMuted">
                      Planning fee is billed separately from vendor payments. GST/tax is not
                      configured on Eventalogy orders yet, so no tax is added.
                    </p>
                  </div>

                  {/* Payment schedule */}
                  <div className="mt-5 border-t border-borderLight pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-textSecondary">
                        Client payment plan
                      </p>
                      <span className="rounded-full bg-background px-2.5 py-0.5 text-[10px] font-bold text-textPrimary">
                        {selectedModelLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-textMuted">
                      Vendor receives 100% of the accepted quote; planning fee billed separately.
                      Instalments below cover the package price only.
                    </p>
                    <div className="mt-3 space-y-2">
                      {quote.paymentSchedule.milestones.map((milestone) => {
                        const active = selectedMilestone?.key === milestone.key;
                        return (
                          <label
                            key={milestone.key}
                            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs transition ${
                              active
                                ? "border-accent bg-brand-goldCream"
                                : "border-ink/10 bg-white hover:border-accent/60"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="checkout-milestone"
                                checked={active}
                                onChange={() => setSelectedMilestoneKey(milestone.key)}
                                className="accent-[#996515]"
                                disabled={orderBusy}
                              />
                              <span>
                                <span className="block font-semibold text-textPrimary">
                                  {milestone.label}
                                </span>
                                <span className="text-[10px] text-textMuted">
                                  {milestone.percent}% · {milestone.status}
                                </span>
                              </span>
                            </span>
                            <span className="whitespace-nowrap font-bold text-textPrimary">
                              {formatInr(milestone.amount)}
                            </span>
                          </label>
                        );
                      })}
                      {quote.paymentSchedule.milestones.length === 0 && (
                        <p className="rounded-xl border border-borderLight bg-background px-3 py-2 text-xs text-textSecondary">
                          No instalment schedule was returned for this payment plan.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Pay now */}
                  <div className="mt-4 rounded-2xl border border-ink/10 bg-background/70 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-textMuted">
                          Pay now (this order)
                        </p>
                        <p className="mt-1 font-display text-2xl font-extrabold text-textPrimary">
                          {selectedMilestone ? formatInr(selectedMilestone.amount) : "—"}
                        </p>
                        <p className="mt-1 text-[11px] text-textSecondary">
                          {selectedMilestone
                            ? `${selectedMilestone.label} · ${quote.paymentModel}`
                            : "Choose an instalment"}
                        </p>
                      </div>
                      <CreditCard className="h-5 w-5 text-accent-dark" />
                    </div>
                    <p className="mt-2 text-[10px] leading-relaxed text-textMuted">
                      The final order amount is confirmed by Eventalogy when the order is created.
                    </p>
                    {gatewayTestMode && (
                      <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-800">
                        Payment gateway reports test mode on the server.
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Auth hint + create button */}
              <div className="mt-5 space-y-3 border-t border-borderLight pt-4">
                {user ? (
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Signed in as {user.email || user.displayName || "your account"}
                  </p>
                ) : (
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-textSecondary">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-dark" />
                    <span>
                      Sign in above in{" "}
                      <a href="#checkout-signin" className="font-bold text-accent-dark underline">
                        Step 5
                      </a>{" "}
                      to create your order.
                    </span>
                  </p>
                )}

                {orderError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-700"
                  >
                    <p className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{orderError}</span>
                    </p>
                  </div>
                )}
                {orderNotice && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                    {orderNotice}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void onCreateOrder()}
                  disabled={orderBusy || quoteLoading || !quote || !selectedMilestone || !user}
                  className="gradient-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-bold text-white shadow-glow transition disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {orderBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating secure order…
                    </>
                  ) : !user ? (
                    <>
                      <Lock className="h-4 w-4" />
                      Sign in to create your order
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4" />
                      Create order &amp; pay securely
                    </>
                  )}
                </button>
                <p className="text-[10px] leading-relaxed text-textMuted">
                  Razorpay checkout opens when the server returns an order and public key. Payment
                  is marked verified only after Eventalogy confirms it on the server — otherwise
                  your order stays pending with its reference.
                </p>
              </div>
            </section>

            <div className="rounded-2xl border border-borderLight bg-white/70 p-4 text-[11px] leading-relaxed text-textSecondary">
              <p className="font-semibold text-textPrimary">Need help before paying?</p>
              <p className="mt-1">
                Message us on{" "}
                <a
                  href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20have%20a%20question%20about%20package%20checkout."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-accent-dark underline"
                >
                  WhatsApp
                </a>{" "}
                or read how{" "}
                <Link href="/pricing#payments" className="font-semibold text-accent-dark underline">
                  payments work
                </Link>
                .
              </p>
            </div>
          </aside>
        </div>

        {/* Invoice panel */}
        {invoice && (
          <section id="checkout-invoice" className="scroll-mt-24 space-y-4">
            <div className="no-print flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent-dark">
                  Invoice &amp; receipt
                </p>
                <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
                  Your order receipt
                </h2>
                <p className="mt-1 text-xs text-textSecondary">
                  Printable receipt for this order. It updates to “Payment verified” only after
                  server verification.
                </p>
              </div>
              <Link
                href="/checkout/invoice"
                className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent"
              >
                <ReceiptText className="h-4 w-4 text-accent-dark" />
                <span>Open printable invoice page</span>
              </Link>
            </div>
            <InvoiceCard invoice={invoice} showPrintButton />
          </section>
        )}
      </div>
    </div>
  );
}
