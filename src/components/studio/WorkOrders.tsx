"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileText,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  ThumbsDown,
} from "lucide-react";
import { listDesigns } from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import type { DesignPlan } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import {
  approveWorkOrderChange,
  createWorkOrderFromPlan,
  createWorkOrderPaymentOrder,
  DEFAULT_PAYMENT_MODEL_ID,
  DEFAULT_PAYMENT_PLANS,
  fetchPaymentPlans,
  fetchPlanningFee,
  formatInr,
  getRememberedPlanPartners,
  isPaymentPlanId,
  listMyWorkOrders,
  rejectWorkOrderChange,
  verifyPayment,
  type PaymentPlan,
  type PaymentPlanId,
  type RememberedPartner,
  type WorkOrder,
  type WorkOrderChange,
  type WorkOrderPaymentMilestone,
  type WorkOrderPaymentOrder,
} from "./studioApi";
import { joinStudioPath, useStudioBase } from "./studioPaths";

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";

function errText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (/(approv|accept|confirm|complete|final|paid|active)/.test(s)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (/(reject|declin|cancel|expire)/.test(s)) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (/(pending|review|sent|await|draft|quote)/.test(s)) {
    return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  }
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

function statusText(status: string): string {
  return status.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function awaitingOwnerApproval(status: string): boolean {
  return status.toLowerCase() === "pending_owner";
}

function isPaymentReadyStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "accepted" || s === "change_approved";
}

function scheduleLine(entry: any, index: number): string {
  if (typeof entry === "string") return entry;
  if (!entry || typeof entry !== "object") return `Instalment ${index + 1}`;
  const label = entry.label || entry.name || entry.stage || entry.title || entry.milestone || `Instalment ${index + 1}`;
  const parts: string[] = [String(label)];
  const amount = entry.amount ?? entry.value ?? entry.amountRupees ?? entry.total;
  if (typeof amount === "number") parts.push(formatInr(amount));
  else if (typeof entry.percentage === "number") parts.push(`${entry.percentage}%`);
  else if (typeof entry.percent === "number") parts.push(`${entry.percent}%`);
  if (entry.dueDate) parts.push(`due ${String(entry.dueDate)}`);
  if (entry.status) parts.push(String(entry.status));
  return parts.join(" · ");
}

export default function WorkOrders() {
  const { user } = useStudioSession();
  const base = useStudioBase();
  const [token, setToken] = useState<string | null>(null);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);

  const [myDesigns, setMyDesigns] = useState<DesignPlan[]>([]);
  const [designId, setDesignId] = useState("");
  const [eventValue, setEventValue] = useState("");
  const [paymentModel, setPaymentModel] = useState("30_50_20");
  const [planPartners, setPlanPartners] = useState<RememberedPartner[]>([]);
  const [manualPartnerType, setManualPartnerType] = useState<"vendor" | "venue">("vendor");
  const [manualPartnerName, setManualPartnerName] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createNote, setCreateNote] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [paymentPlans, setPaymentPlans] = useState<PaymentPlan[]>(DEFAULT_PAYMENT_PLANS);

  useEffect(() => {
    if (!user) return;
    getIdTokenSafe(user)
      .then(setToken)
      .catch(() => setToken(null));
  }, [user]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listMyWorkOrders(token, user?.uid);
      setOrders(list);
      setExpanded((prev) => {
        const next = { ...prev };
        for (const order of list) {
          if (next[order.id] === undefined) next[order.id] = list.length <= 2;
        }
        return next;
      });
    } catch (err) {
      setError(errText(err, "Could not load your work orders."));
    } finally {
      setLoading(false);
    }
  }, [token, user?.uid]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, reloadTick]);

  useEffect(() => {
    if (!token) return;
    listDesigns(token)
      .then((list) => {
        setMyDesigns(Array.isArray(list) ? list : []);
        setDesignId((prev) => prev || list?.[0]?.designId || "");
      })
      .catch(() => setMyDesigns([]));
  }, [token]);

  useEffect(() => {
    if (!token) return;
    fetchPaymentPlans(token)
      .then((plans) => {
        if (Array.isArray(plans) && plans.length > 0) setPaymentPlans(plans);
      })
      .catch(() => {
        // Keep the built-in 4 plan definitions when metadata cannot be fetched.
      });
  }, [token]);

  useEffect(() => {
    setPlanPartners(getRememberedPlanPartners(designId));
  }, [designId]);

  const replaceOrder = (updated: WorkOrder | null, fallbackId: string, mutate: (order: WorkOrder) => WorkOrder) => {
    setOrders((prev) => prev.map((order) => (order.id === updated?.id || order.id === fallbackId ? (updated ? { ...order, ...updated } : mutate(order)) : order)));
  };

  const act = async (key: string, fn: () => Promise<void>, successNote: string) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    setActionNote(null);
    try {
      await fn();
      setActionNote(successNote);
    } catch (err) {
      setActionError(errText(err, "That action could not be completed."));
    } finally {
      setBusyKey(null);
    }
  };

  const onApproveChange = (order: WorkOrder, change: WorkOrderChange) => {
    if (!token) return;
    void act(
      `change:${order.id}:${change.id}:approve`,
      async () => {
        const updated = await approveWorkOrderChange(token, order.id, change.id);
        replaceOrder(updated, order.id, (o) => ({
          ...o,
          changes: o.changes.map((c) => (c.id === change.id ? { ...c, status: "approved" } : c)),
        }));
      },
      `Approved change “${change.title}”.`
    );
  };

  const onRejectChange = (order: WorkOrder, change: WorkOrderChange) => {
    if (!token) return;
    void act(
      `change:${order.id}:${change.id}:reject`,
      async () => {
        const updated = await rejectWorkOrderChange(token, order.id, change.id);
        replaceOrder(updated, order.id, (o) => ({
          ...o,
          changes: o.changes.map((c) => (c.id === change.id ? { ...c, status: "rejected" } : c)),
        }));
      },
      `Rejected change “${change.title}”.`
    );
  };

  const createDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || createBusy) return;
    if (!designId) {
      setCreateError("Pick one of your saved plans first.");
      return;
    }
    const candidates: Array<{
      type: "vendor" | "venue";
      entityId?: string;
      name: string;
    }> = planPartners.map((partner) => ({
      type: partner.type,
      entityId: partner.id,
      name: partner.name,
    }));
    const manualName = manualPartnerName.trim();
    if (manualName) {
      candidates.push({ type: manualPartnerType, name: manualName });
    }
    if (candidates.length === 0) {
      setCreateError("Pick verified partners in the planner, or enter a partner name below.");
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    setCreateNote(null);
    try {
      const value = Number(eventValue);
      const created = await createWorkOrderFromPlan(token, {
        designId,
        paymentModel,
        ...(Number.isFinite(value) && value > 0 ? { eventValue: value } : {}),
        candidates,
      });
      setCreateNote(
        created?.id
          ? "Draft work order created — our team will review and send it to partners."
          : "Draft work order requested — it will appear here once our team prepares it."
      );
      setEventValue("");
      setManualPartnerName("");
      setReloadTick((n) => n + 1);
    } catch (err) {
      setCreateError(errText(err, "Could not create a draft work order from this plan."));
    } finally {
      setCreateBusy(false);
    }
  };

  const pendingChanges = useMemo(
    () =>
      orders.reduce(
        (sum, o) => sum + o.changes.filter((c) => awaitingOwnerApproval(c.status)).length,
        0
      ),
    [orders]
  );

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.12), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.08), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <div className="flex items-center gap-3">
            <a
              href={joinStudioPath("/", base)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] transition hover:border-[#c9a24f]"
              title="Studio home"
              aria-label="Back to Studio home"
            >
              <ArrowLeft className="h-4 w-4" />
            </a>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <ClipboardList className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY STUDIO</p>
              <p className="text-sm font-bold text-[#f8f1e4]">Work orders &amp; approvals</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user?.email && (
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
              </span>
            )}
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </header>

        <main className="flex-1 space-y-5 py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                <FileText className="h-3.5 w-3.5" /> Owner work orders
              </p>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8]">
                Your work orders
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#a99c88]">
                Review vendor quotations, approve or reject change requests that affect pricing, and
                track the scope and payment schedule for each production work order.
                {pendingChanges > 0 ? ` ${pendingChanges} change${pendingChanges === 1 ? "" : "s"} need your approval.` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-3.5 py-2 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e]"
            >
              <Plus className="h-3.5 w-3.5" /> Create draft from a plan
            </button>
          </div>

          {showCreate && (
            <form
              onSubmit={createDraft}
              className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4 sm:p-5"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                New draft work order
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#8f8069]">
                Turn one of your saved plans into a draft work order with a payment model. Our admin
                team reviews the scope and sends it to matching verified partners.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className={LABEL}>Saved plan</span>
                  <select
                    value={designId}
                    onChange={(event) => setDesignId(event.target.value)}
                    className={FIELD}
                    disabled={createBusy}
                  >
                    {myDesigns.length === 0 && (
                      <option value="" className="bg-[#15110d]">
                        No saved plans found
                      </option>
                    )}
                    {myDesigns.map((design) => (
                      <option key={design.designId} value={design.designId} className="bg-[#15110d]">
                        {design.eventTitle || "Untitled plan"} · v{design.version} · {design.guestCount} guests
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={LABEL}>Payment model</span>
                  <select
                    value={paymentModel}
                    onChange={(event) => setPaymentModel(event.target.value)}
                    className={FIELD}
                    disabled={createBusy}
                  >
                    <option value="full_100" className="bg-[#15110d]">100% on booking</option>
                    <option value="50_50" className="bg-[#15110d]">50 / 50</option>
                    <option value="30_50_20" className="bg-[#15110d]">30 / 50 / 20</option>
                    <option value="80_20" className="bg-[#15110d]">80 / 20</option>
                  </select>
                </label>
                <label className="block">
                  <span className={LABEL}>Event value (₹, optional)</span>
                  <input
                    type="number"
                    min={1000}
                    step={5000}
                    value={eventValue}
                    onChange={(event) => setEventValue(event.target.value)}
                    placeholder="e.g. 650000"
                    className={FIELD}
                    disabled={createBusy}
                  />
                </label>
              </div>
              <div className="mt-3 rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  Partner for this work order
                </p>
                {planPartners.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {planPartners.map((partner) => (
                      <span
                        key={`${partner.type}:${partner.id}`}
                        className="rounded-full border border-[#2b4a36] bg-[#12241a] px-2.5 py-1 text-[10px] font-semibold text-[#8fe3b3]"
                      >
                        {partner.name} · {partner.type}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-[10.5px] text-[#8f8069]">
                    No verified partners saved with this plan. Add one below or pick partners in
                    the planner first.
                  </p>
                )}
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className={LABEL}>Partner type</span>
                    <select
                      value={manualPartnerType}
                      onChange={(event) =>
                        setManualPartnerType(event.target.value === "venue" ? "venue" : "vendor")
                      }
                      className={FIELD}
                      disabled={createBusy}
                    >
                      <option value="vendor" className="bg-[#15110d]">Vendor</option>
                      <option value="venue" className="bg-[#15110d]">Venue</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className={LABEL}>Add partner name (optional)</span>
                    <input
                      value={manualPartnerName}
                      onChange={(event) => setManualPartnerName(event.target.value)}
                      placeholder="e.g. Royal Catering"
                      className={FIELD}
                      disabled={createBusy}
                    />
                  </label>
                </div>
              </div>
              {createError && (
                <p className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
                  {createError}
                </p>
              )}
              {createNote && (
                <p className="mt-3 rounded-xl border border-[#2b4a36] bg-[#12241a] px-3 py-2 text-[11px] text-[#8fe3b3]">
                  {createNote}
                </p>
              )}
              <div className="mt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={createBusy || !designId}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-50"
                >
                  {createBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Create draft work order
                </button>
              </div>
            </form>
          )}

          {actionError && (
            <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
              {actionError}
            </div>
          )}
          {actionNote && (
            <div className="rounded-xl border border-[#2b4a36] bg-[#12241a] px-3.5 py-2.5 text-xs text-[#8fe3b3]">
              {actionNote}
            </div>
          )}

          {loading && orders.length === 0 ? (
            <div className="flex items-center gap-2 rounded-2xl border border-[#2f281f] bg-[#120f0c] px-4 py-6 text-sm text-[#b8aa93]">
              <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Loading your work orders…
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-[#3a3024] bg-[#120f0c] px-4 py-5 text-sm leading-relaxed text-[#b8aa93]">
              <p className="inline-flex items-center gap-2 font-semibold text-[#f1d189]">
                <AlertTriangle className="h-4 w-4" /> Work orders are not available right now
              </p>
              <p className="mt-1.5 text-xs">{error}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="mt-3 rounded-xl border border-[#3a3024] px-3 py-1.5 text-xs font-semibold text-[#e6c37c] hover:border-[#c9a24f]"
              >
                Try again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#0f0c09] px-5 py-8 text-center">
              <ClipboardList className="mx-auto h-6 w-6 text-[#6b5736]" />
              <p className="mt-2 text-sm font-semibold text-[#d8c9b2]">No work orders yet</p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#8f8069]">
                When our team prepares a work order for your approved plan, it will appear here with
                vendor quotations, scope items and change requests.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const isOpen = expanded[order.id] !== false;
                const pending = order.changes.filter((c) => awaitingOwnerApproval(c.status));
                return (
                  <section
                    key={order.id}
                    className="overflow-hidden rounded-3xl border border-[#3b3123] bg-[#15110d]/95"
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [order.id]: !isOpen }))}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#19140f] sm:px-5"
                      aria-expanded={isOpen}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-bold text-[#f7f0e2]">{order.title}</h2>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(order.status)}`}
                          >
                            {statusText(order.status)}
                          </span>
                          {pending.length > 0 && (
                            <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                              {pending.length} change{pending.length === 1 ? "" : "s"} awaiting approval
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[10.5px] text-[#8f8069]">
                          {order.id}
                          {order.updatedAt ? ` · updated ${new Date(order.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Quoted</p>
                          <p className="text-sm font-extrabold text-[#f2d593]">{formatInr(order.quotedTotal)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Accepted</p>
                          <p className="text-sm font-extrabold text-[#8fe3b3]">
                            {formatInr(order.acceptedQuoteTotal)}
                          </p>
                        </div>
                        <ChevronDown
                          className={`h-4 w-4 text-[#c9a24f] transition-transform ${isOpen ? "rotate-180" : ""}`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="space-y-4 border-t border-[#2a231a] px-4 py-4 sm:px-5">
                        {/* Scope items + quotations */}
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                            Scope &amp; vendor quotations
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2 text-[10.5px] text-[#b8aa93]">
                            <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1">
                              Status: <span className="font-semibold text-[#e8dcc8]">{statusText(order.status)}</span>
                            </span>
                            <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1">
                              Vendor quote: <span className="font-semibold text-[#f2d593]">{formatInr(order.quotedTotal)}</span>
                            </span>
                            <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1">
                              Accepted: <span className="font-semibold text-[#8fe3b3]">{formatInr(order.acceptedQuoteTotal)}</span>
                            </span>
                            {order.raw?.declineReason ? (
                              <span className="rounded-full border border-[#5a2f35] bg-[#1d1113] px-2.5 py-1 text-[#ffb9c0]">
                                Declined: {String(order.raw.declineReason)}
                              </span>
                            ) : null}
                          </div>
                          {order.scopeItems.length === 0 ? (
                            <p className="mt-2 text-[11px] text-[#8f8069]">
                              No scope items listed yet. Our team adds scope and vendor quotations before sending.
                            </p>
                          ) : (
                            <div className="mt-2 space-y-2">
                              {order.scopeItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-bold text-[#f1e4cc]">
                                        {item.name}
                                        {item.quantity !== undefined && (
                                          <span className="ml-1.5 text-[10.5px] font-normal text-[#9c8e79]">
                                            {item.quantity}
                                            {item.unit ? ` ${item.unit}` : ""}
                                          </span>
                                        )}
                                      </p>
                                      {item.description && (
                                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#9c8e79]">
                                          {item.description}
                                        </p>
                                      )}
                                      {item.vendorName && (
                                        <p className="mt-0.5 text-[10.5px] text-[#b8aa93]">
                                          Vendor: {item.vendorName}
                                        </p>
                                      )}
                                    </div>
                                    {item.status && (
                                      <span
                                        className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(item.status)}`}
                                      >
                                        {statusText(item.status)}
                                      </span>
                                    )}
                                  </div>
                                  {item.rate !== undefined && (
                                    <p className="mt-1 text-[10.5px] text-[#b8aa93]">
                                      Rate: {formatInr(item.rate)}
                                      {item.rateType ? ` ? ${item.rateType.replace(/_/g, " ")}` : ""}
                                      {item.amount !== undefined && item.amount > 0
                                        ? ` ? line total ${formatInr(item.amount)}`
                                        : ""}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Payment schedule (pre-acceptance preview only; accepted orders use the payment panel below) */}
                        {!isPaymentReadyStatus(order.status) && order.paymentSchedule.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                              Payment schedule (client instalments)
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {order.paymentSchedule.map((entry, index) => (
                                <span
                                  key={index}
                                  className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-1.5 text-[10.5px] text-[#d0c2aa]"
                                >
                                  {scheduleLine(entry, index)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Pay now / Client instalments */}
                        <WorkOrderPaymentPanel
                          order={order}
                          token={token}
                          userEmail={user?.email}
                          userDisplayName={user?.displayName}
                          plans={paymentPlans}
                          onRefresh={() => setReloadTick((n) => n + 1)}
                        />

                        {/* Changes */}
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                            Change requests awaiting your pricing approval
                          </p>
                          {order.changes.length === 0 ? (
                            <p className="mt-2 text-[11px] text-[#8f8069]">No change requests on this work order.</p>
                          ) : (
                            <div className="mt-2 space-y-2">
                              {order.changes.map((change) => {
                                const changePending = awaitingOwnerApproval(change.status);
                                return (
                                  <div
                                    key={change.id}
                                    className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-[#f1e4cc]">{change.title}</p>
                                        {change.description && change.description !== change.title && (
                                          <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#9c8e79]">
                                            {change.description}
                                          </p>
                                        )}
                                        <p className="mt-1 text-[10px] text-[#8f8069]">
                                          {change.requestedBy ? `Requested by ${change.requestedBy} · ` : ""}
                                          {change.priceDelta !== undefined
                                            ? `Price impact ${change.priceDelta >= 0 ? "+" : "−"}${formatInr(Math.abs(change.priceDelta))}`
                                            : "Price impact not stated"}
                                        </p>
                                      </div>
                                      {changePending ? (
                                        <div className="flex flex-wrap gap-1.5">
                                          <button
                                            type="button"
                                            disabled={busyKey !== null}
                                            onClick={() => onApproveChange(order, change)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[#2b4a36] bg-[#12241a] px-2.5 py-1.5 text-[10px] font-bold text-[#8fe3b3] transition hover:border-[#4a7a5c] disabled:opacity-45"
                                          >
                                            {busyKey === `change:${order.id}:${change.id}:approve` ? (
                                              <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                              <Check className="h-3 w-3" />
                                            )}
                                            Approve pricing
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busyKey !== null}
                                            onClick={() => onRejectChange(order, change)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[#5a2f35] bg-[#1d1113] px-2.5 py-1.5 text-[10px] font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                                          >
                                            {busyKey === `change:${order.id}:${change.id}:reject` ? (
                                              <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                              <ThumbsDown className="h-3 w-3" />
                                            )}
                                            Reject
                                          </button>
                                        </div>
                                      ) : (
                                        <span
                                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(change.status)}`}
                                        >
                                          {statusText(change.status)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pay now / Client instalments panel                                  */
/* ------------------------------------------------------------------ */

interface PlanMilestoneRow {
  key: string;
  label: string;
  percent?: number;
  ratio?: number;
  amount: number;
  paid: boolean;
  next: boolean;
}

function formatTranchePercent(percent?: number, ratio?: number): string | null {
  if (typeof percent === "number" && Number.isFinite(percent)) return `${percent}%`;
  if (typeof ratio === "number" && Number.isFinite(ratio)) return `${Math.round(ratio * 100)}%`;
  return null;
}

function buildPlanRows(
  plan: PaymentPlan,
  total: number,
  storedModel: string,
  storedMilestones: WorkOrderPaymentMilestone[],
  paidKeys: Set<string>,
  nextUnpaidKey: string | null
): PlanMilestoneRow[] {
  const sameModel = storedModel === plan.id;
  let allocated = 0;
  return plan.tranches.map((tranche, index) => {
    const isLast = index === plan.tranches.length - 1;
    const computed = isLast
      ? Math.round(Math.max(0, total - allocated) * 100) / 100
      : Math.round(total * tranche.ratio * 100) / 100;
    allocated = Math.round((allocated + computed) * 100) / 100;
    const stored = sameModel ? storedMilestones.find((m) => m.key === tranche.key) : undefined;
    const storedAmount = stored?.amount;
    const amount =
      typeof storedAmount === "number" && Number.isFinite(storedAmount) && storedAmount > 0
        ? storedAmount
        : computed;
    const paid = paidKeys.has(tranche.key);
    return {
      key: tranche.key,
      label: stored?.label || tranche.label || tranche.key,
      percent: tranche.percent ?? Math.round(tranche.ratio * 100),
      ratio: tranche.ratio,
      amount,
      paid,
      next: !paid && nextUnpaidKey === tranche.key,
    };
  });
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const w = window as any;
  if (typeof w.Razorpay === "function") return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(typeof w.Razorpay === "function"), 12000);
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-eventalogy-razorpay="1"]'
    );
    if (existing) {
      existing.addEventListener(
        "load",
        () => {
          window.clearTimeout(timer);
          finish(typeof w.Razorpay === "function");
        },
        { once: true }
      );
      existing.addEventListener(
        "error",
        () => {
          window.clearTimeout(timer);
          finish(false);
        },
        { once: true }
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.eventalogyRazorpay = "1";
    script.onload = () => {
      window.clearTimeout(timer);
      finish(typeof w.Razorpay === "function");
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      finish(false);
    };
    document.body.appendChild(script);
  });
}

function WorkOrderPaymentPanel({
  order,
  token,
  userEmail,
  userDisplayName,
  plans,
  onRefresh,
}: {
  order: WorkOrder;
  token: string | null;
  userEmail?: string | null;
  userDisplayName?: string | null;
  plans: PaymentPlan[];
  onRefresh: () => void;
}) {
  const ready = isPaymentReadyStatus(order.status);
  const acceptedTotal = Number(order.acceptedQuoteTotal) || Number(order.quotedTotal) || 0;
  const storedMilestones = order.paymentMilestones;
  const safePlans = plans.length > 0 ? plans : DEFAULT_PAYMENT_PLANS;
  const storedModelRaw = (order.paymentModel || "").toLowerCase();
  const storedModel = isPaymentPlanId(storedModelRaw) ? storedModelRaw : "";
  const paidKeys = useMemo(
    () => new Set(storedMilestones.filter((m) => m.status === "paid").map((m) => m.key)),
    [storedMilestones]
  );
  const nextUnpaid = storedMilestones.find((m) => m.status !== "paid") || null;
  const initialPlanId: PaymentPlanId = storedModel || DEFAULT_PAYMENT_MODEL_ID;

  const [selectedPlanId, setSelectedPlanId] = useState<PaymentPlanId>(initialPlanId);
  const [selectedTrancheKey, setSelectedTrancheKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [result, setResult] = useState<WorkOrderPaymentOrder | null>(null);
  const [verified, setVerified] = useState(false);
  const [checkoutState, setCheckoutState] = useState<
    "none" | "opened" | "unavailable" | "script_failed"
  >("none");
  const [feeInfo, setFeeInfo] = useState<{
    planningFee: number;
    tierLabel: string;
    threeDMode: string;
  } | null>(null);

  useEffect(() => {
    if (!token || !ready || !(acceptedTotal > 0)) return;
    let cancelled = false;
    fetchPlanningFee(token, acceptedTotal)
      .then((fee) => {
        if (!cancelled) {
          setFeeInfo({
            planningFee: fee.planningFee,
            tierLabel: fee.tierLabel,
            threeDMode: fee.threeDMode,
          });
        }
      })
      .catch(() => {
        // The fee note still renders with a generic server-resolved message.
      });
    return () => {
      cancelled = true;
    };
  }, [token, ready, acceptedTotal]);

  const selectedPlan =
    safePlans.find((p) => p.id === selectedPlanId) ||
    safePlans.find((p) => p.id === DEFAULT_PAYMENT_MODEL_ID) ||
    safePlans[0];

  const planRows = useMemo(
    () =>
      buildPlanRows(
        selectedPlan,
        acceptedTotal,
        storedModel,
        storedMilestones,
        paidKeys,
        nextUnpaid?.key ?? null
      ),
    [selectedPlan, acceptedTotal, storedModel, storedMilestones, paidKeys, nextUnpaid?.key]
  );
  const nextPlanRow = planRows.find((row) => !row.paid) || null;
  const chosenRow = selectedTrancheKey
    ? planRows.find((row) => row.key === selectedTrancheKey && !row.paid) || null
    : null;
  const selectedRow = chosenRow || nextPlanRow;

  const labelForTranche = (key?: string | null): string => {
    if (!key) return "Instalment";
    const fromPlan = planRows.find((row) => row.key === key)?.label;
    if (fromPlan) return fromPlan;
    const fromStored = storedMilestones.find((m) => m.key === key)?.label;
    if (fromStored) return fromStored;
    const fromAnyPlan = safePlans
      .flatMap((p) => p.tranches)
      .find((t) => t.key === key)?.label;
    return fromAnyPlan || key;
  };

  const verifyCheckoutPayment = async (payload: any) => {
    const razorpay_order_id =
      typeof payload?.razorpay_order_id === "string" ? payload.razorpay_order_id : "";
    const razorpay_payment_id =
      typeof payload?.razorpay_payment_id === "string" ? payload.razorpay_payment_id : "";
    const razorpay_signature =
      typeof payload?.razorpay_signature === "string" ? payload.razorpay_signature : "";
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      setCheckoutState("none");
      setError(
        "Checkout finished without verification details, so the payment was not verified. If money was deducted, contact support with your order ID."
      );
      onRefresh();
      return;
    }
    if (!token) {
      setError(
        "Your session expired before the payment could be verified. Sign in again, then contact support with your payment ID."
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const verification = await verifyPayment(token, {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      });
      setVerified(true);
      setCheckoutState("none");
      setInfo(verification.message || "Payment verified successfully.");
      onRefresh();
    } catch (err) {
      setCheckoutState("none");
      setError(
        `Payment could not be verified on the server: ${errText(
          err,
          "verification failed"
        )}. If money was deducted, contact support with payment ID ${razorpay_payment_id}.`
      );
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const launchCheckout = (created: WorkOrderPaymentOrder, keyId: string) => {
    const RazorpayCtor = (window as any).Razorpay;
    if (typeof RazorpayCtor !== "function") {
      setCheckoutState("script_failed");
      setError(
        "Razorpay checkout is not available in this browser. The order was created; no payment was taken."
      );
      return;
    }
    const options = {
      key: keyId,
      amount: created.amount,
      currency: created.currency || "INR",
      name: "Eventalogy",
      description: `Work order payment · ${labelForTranche(created.milestoneTranche)}`,
      order_id: created.orderId,
      prefill: {
        ...(userDisplayName ? { name: userDisplayName } : {}),
        ...(userEmail ? { email: userEmail } : {}),
      },
      notes: {
        workOrderId: order.id,
        paymentId: created.paymentId,
        ...(created.milestoneTranche ? { milestoneTranche: created.milestoneTranche } : {}),
      },
      theme: { color: "#c9a24f" },
      handler: (response: any) => {
        void verifyCheckoutPayment(response);
      },
      modal: {
        ondismiss: () => {
          setCheckoutState("none");
          setInfo((prev) =>
            prev ||
            "Checkout closed before payment. The payment order is saved and can be retried — no payment was taken yet."
          );
          onRefresh();
        },
      },
    };
    try {
      const checkout = new RazorpayCtor(options);
      if (checkout && typeof checkout.on === "function") {
        checkout.on("payment.failed", (failure: any) => {
          const description =
            failure?.error?.description ||
            failure?.error?.reason ||
            "Payment failed inside Razorpay checkout.";
          setError(`Razorpay checkout reported: ${description}`);
        });
      }
      setCheckoutState("opened");
      setInfo("Razorpay checkout opened. Complete the payment in the Razorpay window.");
      checkout.open();
    } catch {
      setCheckoutState("none");
      setError(
        "Could not open Razorpay checkout. The order was created; no payment was taken."
      );
    }
  };

  const startPayment = async (body: { paymentModel?: string; milestoneTranche?: string }) => {
    if (!token || busy) return;
    if (!(acceptedTotal > 0)) {
      setError("This work order has no accepted total yet, so an online payment cannot be started.");
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    setVerified(false);
    setCheckoutState("none");
    try {
      const created = await createWorkOrderPaymentOrder(token, order.id, body);
      setResult(created);
      if (!created.keyId) {
        setCheckoutState("unavailable");
        setInfo(
          created.isTestMode
            ? "Payment order created in Razorpay test mode, but no public key is configured on the server, so the hosted checkout cannot open. No payment was taken."
            : "Payment order created on the server, but no Razorpay public key was returned, so the hosted checkout cannot open. No payment was taken."
        );
        onRefresh();
        return;
      }
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded) {
        setCheckoutState("script_failed");
        setError(
          "The Razorpay checkout script could not be loaded (check your connection or content blocker). The order was created; no payment was taken."
        );
        onRefresh();
        return;
      }
      launchCheckout(created, created.keyId);
    } catch (err) {
      setError(errText(err, "Could not create the payment order."));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
          Pay now / Client instalments
        </p>
        <div className="mt-2 flex items-start gap-2 rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3 text-[11px] leading-relaxed text-[#9c8e79]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8f8069]" />
          <div>
            <p className="font-semibold text-[#d8c9b2]">
              Payments open after vendor accepts this work order.
            </p>
            <p className="mt-0.5">
              Current status: {statusText(order.status)}. Online payment unlocks once the vendor
              accepts the quote (or an approved change updates it). The planning fee is billed
              separately.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
        Pay now / Client instalments
      </p>
      <div className="mt-2 rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
        {/* Current stored schedule */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#f1e4cc]">
            Current payment schedule
            {storedModel ? ` · ${storedModel.replace(/_/g, "-")}` : ""}
          </p>
          <span className="text-[10.5px] text-[#9c8e79]">
            Accepted total:{" "}
            <span className="font-semibold text-[#8fe3b3]">{formatInr(acceptedTotal)}</span>
          </span>
        </div>
        {storedMilestones.length === 0 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-[#9c8e79]">
            No instalment schedule is stored on this work order — the full accepted total is payable
            in one payment.
          </p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {storedMilestones.map((milestone) => {
              const milestonePaid = milestone.status === "paid";
              const isNext = !milestonePaid && nextUnpaid?.key === milestone.key;
              const percentLabel = formatTranchePercent(milestone.percent, milestone.ratio);
              return (
                <div
                  key={milestone.key}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                    isNext
                      ? "border-[#c9a24f]/60 bg-[#1a150e]"
                      : "border-[#2c251c] bg-[#0f0c09]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#e8dcc8]">
                      {milestone.label}
                      {isNext && (
                        <span className="ml-2 rounded-full border border-[#5d4a27] bg-[#221a10] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#e6c27a]">
                          Next due
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#8f8069]">
                      {[percentLabel, formatInr(milestone.amount)].filter(Boolean).join(" · ")}
                      {milestone.paidAt
                        ? ` · paid ${new Date(milestone.paidAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(milestone.status)}`}
                  >
                    {statusText(milestone.status)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {nextUnpaid ? (
          <button
            type="button"
            onClick={() => void startPayment({})}
            disabled={busy || !token}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Pay next instalment · {nextUnpaid.label} · {formatInr(nextUnpaid.amount)}
          </button>
        ) : storedMilestones.length > 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#2b4a36] bg-[#12241a] px-3 py-2 text-[11px] font-semibold text-[#8fe3b3]">
            <CheckCircle2 className="h-3.5 w-3.5" /> All instalments on this work order are marked
            paid.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => void startPayment({})}
            disabled={busy || !token || !(acceptedTotal > 0)}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Pay full accepted total · {formatInr(acceptedTotal)}
          </button>
        )}

        {/* Planning fee note */}
        <div className="mt-2 rounded-xl border border-[#2c3530] bg-[#101a15] px-3 py-2 text-[10.5px] leading-relaxed text-[#9cc4ae]">
          <span className="font-semibold text-[#a7e9c3]">Planning fee (billed separately):</span>{" "}
          {feeInfo
            ? `${formatInr(feeInfo.planningFee)} (${feeInfo.tierLabel}${
                feeInfo.threeDMode && feeInfo.threeDMode !== "none"
                  ? ` · 3D ${feeInfo.threeDMode}`
                  : ""
              })`
            : "resolved by the server from the accepted quote"}{" "}
          — billed to the client separately and never deducted from the vendor&apos;s accepted
          quote. Instalments apply to the accepted quote only.
        </div>

        {/* Plan selector */}
        <div className="mt-3">
          <p className="text-[11px] font-bold text-[#f1e4cc]">
            Choose a payment plan (client instalment timing)
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-[#8f8069]">
            Plans only split when the client pays; the vendor still receives 100% of the accepted
            quote. Default is 30-50-20.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {safePlans.map((plan) => {
              const active = plan.id === selectedPlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(plan.id);
                    setSelectedTrancheKey(null);
                  }}
                  disabled={busy}
                  aria-pressed={active}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? "border-[#c9a24f] bg-[#1c160e]"
                      : "border-[#2c251c] bg-[#0f0c09] hover:border-[#6b5736]"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f1e4cc]">{plan.label}</span>
                    {plan.id === DEFAULT_PAYMENT_MODEL_ID && (
                      <span className="rounded-full border border-[#4b3c23] px-1.5 py-0.5 text-[9px] font-semibold text-[#e4bf72]">
                        Default
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-[#9c8e79]">
                    {plan.description || plan.tranches.map((t) => `${t.percent}%`).join(" / ")}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 space-y-1.5">
            {planRows.map((row) => {
              const active = selectedRow?.key === row.key;
              return (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => setSelectedTrancheKey(row.key)}
                  disabled={busy || row.paid}
                  aria-pressed={active}
                  className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] transition ${
                    active
                      ? "border-[#c9a24f] bg-[#1a150e]"
                      : "border-[#2c251c] bg-[#0f0c09] hover:border-[#6b5736]"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-[#e8dcc8]">{row.label}</span>
                    <span className="mt-0.5 block text-[10px] text-[#8f8069]">
                      {[formatTranchePercent(row.percent, row.ratio), formatInr(row.amount)]
                        .filter(Boolean)
                        .join(" · ")}
                      {row.next ? " · next unpaid" : ""}
                    </span>
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${
                      row.paid
                        ? statusTone("paid")
                        : active
                          ? "border-[#c9a24f] bg-[#221a10] text-[#f1d189]"
                          : "border-[#3a3024] bg-[#17120e] text-[#c9bca6]"
                    }`}
                  >
                    {row.paid ? "Paid" : active ? "Selected" : "Choose"}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedRow ? (
            <button
              type="button"
              onClick={() =>
                void startPayment({
                  paymentModel: selectedPlan.id,
                  milestoneTranche: selectedRow.key,
                })
              }
              disabled={busy || !token}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CreditCard className="h-3.5 w-3.5" />
              )}
              Pay {selectedPlan.label} · {selectedRow.label} · {formatInr(selectedRow.amount)}
            </button>
          ) : (
            <p className="mt-2 rounded-xl border border-[#2b4a36] bg-[#12241a] px-3 py-2 text-[11px] text-[#8fe3b3]">
              Every instalment in the {selectedPlan.label} plan is already marked paid.
            </p>
          )}
        </div>

        {error && (
          <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] leading-relaxed text-[#ffb4bc]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
        {info && (
          <p
            className={`mt-2 flex items-start gap-1.5 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
              verified
                ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                : "border-[#4b3c23] bg-[#1c160e] text-[#e6cf9c]"
            }`}
          >
            {verified ? (
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{info}</span>
          </p>
        )}

        {result && (
          <div className="mt-2 rounded-xl border border-[#2c251c] bg-[#0f0c09] p-3 text-[10.5px] text-[#b8aa93]">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Payment order details · {verified ? "verified" : "not paid yet"}
            </p>
            <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
              <p>
                Order ID:{" "}
                <span className="break-all font-mono text-[#e8dcc8]">{result.orderId}</span>
              </p>
              <p>
                Payment record:{" "}
                <span className="break-all font-mono text-[#e8dcc8]">
                  {result.paymentId || "—"}
                </span>
              </p>
              <p>
                Amount:{" "}
                <span className="font-semibold text-[#f2d593]">
                  {formatInr(result.amount / 100)}
                </span>{" "}
                ({result.currency})
              </p>
              <p>
                Instalment:{" "}
                <span className="font-semibold text-[#e8dcc8]">
                  {labelForTranche(result.milestoneTranche)}
                  {result.paymentModel ? ` · ${result.paymentModel.replace(/_/g, "-")}` : ""}
                </span>
              </p>
              <p>
                Accepted total:{" "}
                <span className="font-semibold text-[#8fe3b3]">
                  {formatInr(result.acceptedQuoteTotal ?? acceptedTotal)}
                </span>
              </p>
              <p>
                Planning fee (billed separately):{" "}
                <span className="font-semibold text-[#a7e9c3]">
                  {formatInr(result.planningFee)}
                  {result.planningTier ? ` · ${result.planningTier.replace(/_/g, " ")}` : ""}
                </span>
              </p>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {result.isExisting && (
                <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                  Existing pending order reused
                </span>
              )}
              {result.isTestMode && (
                <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                  Server test mode
                </span>
              )}
              {!result.keyId && (
                <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2 py-0.5 text-[9.5px] font-semibold text-[#c9bca6]">
                  Checkout key not configured
                </span>
              )}
              {verified && (
                <span className="rounded-full border border-[#2b4a36] bg-[#12241a] px-2 py-0.5 text-[9.5px] font-semibold text-[#8fe3b3]">
                  Payment verified
                </span>
              )}
            </div>
            {checkoutState === "unavailable" && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-[#8f8069]">
                The server created this order but did not return a Razorpay key, so the Razorpay
                checkout window cannot open. Do not treat this as a completed payment.
              </p>
            )}
            {checkoutState === "script_failed" && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-[#8f8069]">
                The Razorpay checkout script did not load, so the payment window did not open. No
                payment was taken.
              </p>
            )}
            {(checkoutState === "opened" || verified) && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-[#8f8069]">
                {verified
                  ? "Server signature verification passed. Refreshing your work orders."
                  : "Finish the payment in the Razorpay window. This panel only shows verified status after the server checks the signature."}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
