"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { listDesigns } from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import type { DesignPlan } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import {
  approveWorkOrderChange,
  createWorkOrderFromPlan,
  formatInr,
  listMyWorkOrders,
  rejectWorkOrderChange,
  respondToWorkOrderQuote,
  type WorkOrder,
  type WorkOrderChange,
  type WorkOrderQuote,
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

function isPending(status: string): boolean {
  return /(pending|sent|requested|open|await|submitted)/.test(status.toLowerCase());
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
  const [paymentModel, setPaymentModel] = useState("50-50");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createNote, setCreateNote] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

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

  const onQuoteAction = (order: WorkOrder, itemId: string, quote: WorkOrderQuote, action: "accept" | "decline") => {
    if (!token) return;
    void act(
      `quote:${order.id}:${quote.id}:${action}`,
      async () => {
        const updated = await respondToWorkOrderQuote(token, order.id, quote.id, action);
        const nextStatus = action === "accept" ? "accepted" : "declined";
        replaceOrder(updated, order.id, (o) => ({
          ...o,
          scopeItems: o.scopeItems.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  quotes: item.quotes.map((q) => (q.id === quote.id ? { ...q, status: nextStatus } : q)),
                }
              : item
          ),
        }));
      },
      `${action === "accept" ? "Accepted" : "Declined"} quote${quote.vendorName ? ` from ${quote.vendorName}` : ""}.`
    );
  };

  const createDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || createBusy) return;
    if (!designId) {
      setCreateError("Pick one of your saved plans first.");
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
      });
      setCreateNote(
        created?.id
          ? "Draft work order created — our team will review and send it to partners."
          : "Draft work order requested — it will appear here once our team prepares it."
      );
      setEventValue("");
      setReloadTick((n) => n + 1);
    } catch (err) {
      setCreateError(errText(err, "Could not create a draft work order from this plan."));
    } finally {
      setCreateBusy(false);
    }
  };

  const pendingChanges = useMemo(
    () => orders.reduce((sum, o) => sum + o.changes.filter((c) => isPending(c.status)).length, 0),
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
                    <option value="100" className="bg-[#15110d]">100% on booking</option>
                    <option value="50-50" className="bg-[#15110d]">50 / 50</option>
                    <option value="30-50-20" className="bg-[#15110d]">30 / 50 / 20</option>
                    <option value="80-20" className="bg-[#15110d]">80 / 20</option>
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

          {loading ? (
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
                const pending = order.changes.filter((c) => isPending(c.status));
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
                                  {item.quotes.length > 0 && (
                                    <div className="mt-2.5 space-y-1.5">
                                      {item.quotes.map((quote) => {
                                        const quotePending = isPending(quote.status);
                                        return (
                                          <div
                                            key={quote.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2c251c] bg-[#15110d] px-3 py-2"
                                          >
                                            <div className="min-w-0">
                                              <p className="text-[11px] font-semibold text-[#e8dcc8]">
                                                {quote.vendorName || "Vendor quote"}
                                                {quote.amount !== undefined && (
                                                  <span className="ml-1.5 font-bold text-[#f2d593]">
                                                    {formatInr(quote.amount)}
                                                  </span>
                                                )}
                                              </p>
                                              <p className="mt-0.5 text-[10px] text-[#8f8069]">
                                                {quote.notes ? `${quote.notes} · ` : ""}
                                                {quote.validUntil ? `valid till ${quote.validUntil} · ` : ""}
                                                <span className="font-semibold text-[#b8aa93]">
                                                  {statusText(quote.status)}
                                                </span>
                                              </p>
                                            </div>
                                            {quotePending ? (
                                              <div className="flex gap-1.5">
                                                <button
                                                  type="button"
                                                  disabled={busyKey !== null}
                                                  onClick={() => onQuoteAction(order, item.id, quote, "accept")}
                                                  className="inline-flex items-center gap-1 rounded-lg border border-[#2b4a36] bg-[#12241a] px-2.5 py-1.5 text-[10px] font-bold text-[#8fe3b3] transition hover:border-[#4a7a5c] disabled:opacity-45"
                                                >
                                                  {busyKey === `quote:${order.id}:${quote.id}:accept` ? (
                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                  ) : (
                                                    <ThumbsUp className="h-3 w-3" />
                                                  )}
                                                  Accept quote
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={busyKey !== null}
                                                  onClick={() => onQuoteAction(order, item.id, quote, "decline")}
                                                  className="inline-flex items-center gap-1 rounded-lg border border-[#5a2f35] bg-[#1d1113] px-2.5 py-1.5 text-[10px] font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                                                >
                                                  {busyKey === `quote:${order.id}:${quote.id}:decline` ? (
                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                  ) : (
                                                    <ThumbsDown className="h-3 w-3" />
                                                  )}
                                                  Decline
                                                </button>
                                              </div>
                                            ) : (
                                              <span
                                                className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(quote.status)}`}
                                              >
                                                {statusText(quote.status)}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Payment schedule */}
                        {order.paymentSchedule.length > 0 && (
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
                                const changePending = isPending(change.status);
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
