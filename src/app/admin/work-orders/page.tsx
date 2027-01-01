"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  ADMIN_WORK_ORDER_STATUSES,
  listAdminWorkOrders,
  normalizeAdminWorkOrder,
  sendAdminWorkOrder,
  type AdminOutboxRecord,
  type AdminWorkOrder,
} from "@/components/admin/adminApi";
import {
  ADMIN_BTN_GHOST,
  ADMIN_BTN_PRIMARY,
  ADMIN_CARD,
  ADMIN_FIELD,
  ADMIN_H2,
  ADMIN_LABEL,
  ADMIN_SUBTITLE,
  EmptyState,
  ErrorBanner,
  InfoField,
  LoadingRow,
  SectionTitle,
  StatusPill,
  adminStr,
  adminText,
  formatDateTime,
  formatInr,
  humanize,
  outboxTone,
} from "@/components/admin/AdminUi";

function recipientLabel(order: AdminWorkOrder): string {
  const raw = order.raw || {};
  const ext =
    raw.externalContact && typeof raw.externalContact === "object"
      ? (raw.externalContact as Record<string, any>)
      : {};
  const name = typeof ext.name === "string" ? ext.name.trim() : "";
  if (name) return name;
  if (order.partnerId) return order.partnerId;
  return "Unassigned";
}

export default function AdminWorkOrdersPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [orders, setOrders] = useState<AdminWorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAdminWorkOrders({
        status: statusFilter === "all" ? undefined : statusFilter,
        type: typeFilter === "all" ? undefined : typeFilter,
      });
      setOrders(list);
      setSelectedId((prev) => {
        if (prev && list.some((order) => order.id === prev)) return prev;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load work orders.");
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, tick]);

  const selectedOrder = orders.find((order) => order.id === selectedId) || null;

  const handleSent = (orderId: string, updated: AdminWorkOrder | null) => {
    if (!updated) {
      setTick((value) => value + 1);
      return;
    }
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const mergedRaw = {
          ...order.raw,
          ...updated.raw,
          workOrderId: order.id,
          changes: order.raw?.changes ?? order.raw?.changeRequests ?? [],
          changeRequests: order.raw?.changeRequests ?? order.raw?.changes ?? [],
        };
        return normalizeAdminWorkOrder(mergedRaw, order.id);
      })
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">Work orders</p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Work orders</h1>
          <p className={ADMIN_SUBTITLE}>
            Admin view of every work order. Review scope, schedule, quote and changes, then send
            draft work orders to partners and check the notification result.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((value) => value + 1)}
          disabled={loading}
          className={ADMIN_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-56">
          <label className={ADMIN_LABEL} htmlFor="wo-status-filter">
            Status
          </label>
          <select
            id="wo-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className={ADMIN_FIELD}
          >
            <option value="all">All statuses</option>
            {ADMIN_WORK_ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {humanize(status)}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-44">
          <label className={ADMIN_LABEL} htmlFor="wo-type-filter">
            Type
          </label>
          <select
            id="wo-type-filter"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className={ADMIN_FIELD}
          >
            <option value="all">All types</option>
            <option value="vendor">Vendor</option>
            <option value="venue">Venue</option>
          </select>
        </div>
        <span className="ml-auto pb-2 text-[11px] text-[#8f8069]">
          {loading ? "Loading…" : `${orders.length} work order${orders.length === 1 ? "" : "s"}`}
        </span>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          <SectionTitle>All work orders</SectionTitle>
          {loading && orders.length === 0 ? (
            <LoadingRow label="Loading work orders…" />
          ) : error ? (
            <div className="mt-3 space-y-3">
              <ErrorBanner message={error} />
              <button
                type="button"
                onClick={() => setTick((value) => value + 1)}
                className={ADMIN_BTN_GHOST}
              >
                Try again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-3">
              <EmptyState>No work orders in this filter.</EmptyState>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {orders.map((order) => {
                const active = order.id === selectedId;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedId(order.id)}
                    className={`w-full rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-[#c9a24f] bg-[#1c160e]"
                        : "border-[#2c251c] bg-[#120f0c] hover:border-[#6b5736]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-sm font-bold text-[#f7f0e2]">
                        {order.title}
                      </p>
                      <StatusPill status={order.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#e4bf72]">
                        {humanize(order.type)}
                      </span>
                      <span className="truncate text-[11px] text-[#a99c88]">
                        {recipientLabel(order)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#7d705e]">
                      <span className="break-all">{order.workOrderId}</span>
                      <span>
                        {formatInr(order.raw?.quotedTotal)} · updated{" "}
                        {formatDateTime(order.raw?.updatedAt || order.raw?.createdAt)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          {!selectedOrder ? (
            <EmptyState>Select a work order to see scope, schedule, quote and changes.</EmptyState>
          ) : (
            <WorkOrderDetail
              key={selectedOrder.id}
              order={selectedOrder}
              onSent={(updated) => handleSent(selectedOrder.id, updated)}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function WorkOrderDetail({
  order,
  onSent,
}: {
  order: AdminWorkOrder;
  onSent: (updated: AdminWorkOrder | null) => void;
}) {
  const raw = order.raw || {};
  const [windowHours, setWindowHours] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    status: string;
    sharePath: string | null;
    expiresAt: string | null;
    outbox: AdminOutboxRecord[];
  } | null>(null);

  const isDraft = order.status === "draft";

  const onSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending || !isDraft) return;
    setSendError(null);
    let hours: number | undefined;
    const rawValue = windowHours.trim();
    if (rawValue) {
      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setSendError("Response window must be a positive number of hours, or leave it blank for the default.");
        return;
      }
      hours = parsed;
    }
    setSending(true);
    try {
      const response = await sendAdminWorkOrder(order.id, hours);
      setResult({
        status: response.workOrder?.status || "sent",
        sharePath: response.share?.path || null,
        expiresAt: response.share?.expiresAt || null,
        outbox: response.outbox,
      });
      onSent(response.workOrder);
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Could not send this work order.");
    } finally {
      setSending(false);
    }
  };

  const scopeItems: Record<string, any>[] = Array.isArray(raw.scopeItems)
    ? raw.scopeItems
    : Array.isArray(raw.scope)
      ? raw.scope
      : Array.isArray(raw.items)
        ? raw.items
        : [];
  const schedule =
    raw.schedule && typeof raw.schedule === "object" && !Array.isArray(raw.schedule)
      ? (raw.schedule as Record<string, any>)
      : null;
  const scheduleEntries = schedule ? Object.entries(schedule) : [];
  const milestones: Record<string, any>[] = Array.isArray(raw.paymentSchedule?.milestones)
    ? raw.paymentSchedule.milestones
    : Array.isArray(raw.paymentSchedule)
      ? raw.paymentSchedule
      : [];
  const changes: Record<string, any>[] = Array.isArray(raw.changes)
    ? raw.changes
    : Array.isArray(raw.changeRequests)
      ? raw.changeRequests
      : [];
  const vendorQuote =
    raw.vendorQuote && typeof raw.vendorQuote === "object" ? (raw.vendorQuote as Record<string, any>) : null;
  const ext =
    raw.externalContact && typeof raw.externalContact === "object"
      ? (raw.externalContact as Record<string, any>)
      : null;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
              {humanize(order.type)} work order
            </p>
            <h2 className="mt-1 break-words font-display text-2xl font-extrabold text-[#fbf5e8]">
              {order.title}
            </h2>
            <p className="mt-1 break-all text-[11px] text-[#8f8069]">
              {order.workOrderId} · version {adminText(raw.version, "1")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#e4bf72]">
              {humanize(order.type)}
            </span>
            <StatusPill status={order.status} />
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <InfoField label="Owner ID">{adminText(order.ownerId)}</InfoField>
          <InfoField label="Partner ID">{adminText(order.partnerId)}</InfoField>
          <InfoField label="Event ID">{adminText(raw.eventId)}</InfoField>
          <InfoField label="Design ID">{adminText(raw.designId)}</InfoField>
          <InfoField label="Response due">{formatDateTime(raw.responseDueAt)}</InfoField>
          <InfoField label="Sent at">{formatDateTime(raw.sentAt)}</InfoField>
          <InfoField label="Created">{formatDateTime(raw.createdAt)}</InfoField>
          <InfoField label="Updated">{formatDateTime(raw.updatedAt)}</InfoField>
        </div>

        {ext && (ext.name || ext.phone || ext.whatsapp || ext.email || ext.city) && (
          <div className="mt-2 rounded-2xl border border-[#2f281f] bg-[#120f0c] p-3">
            <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
              External contact
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <InfoField label="Name">{adminText(ext.name)}</InfoField>
              <InfoField label="Phone">{adminText(ext.phone)}</InfoField>
              <InfoField label="WhatsApp">{adminText(ext.whatsapp)}</InfoField>
              <InfoField label="Email">{adminText(ext.email)}</InfoField>
              <InfoField label="City">{adminText(ext.city)}</InfoField>
            </div>
          </div>
        )}
      </div>

      <section>
        <SectionTitle>Quote</SectionTitle>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          <InfoField label="Subtotal">{formatInr(raw.subtotal)}</InfoField>
          <InfoField label="Taxes">{formatInr(raw.taxes)}</InfoField>
          <InfoField label="Quoted total">{formatInr(raw.quotedTotal)}</InfoField>
          <InfoField label="Accepted total">{formatInr(raw.acceptedQuoteTotal)}</InfoField>
        </div>
        {vendorQuote && Object.keys(vendorQuote).length > 0 && (
          <div className="mt-2 rounded-xl border border-[#2c251c] bg-[#120f0c] p-3 text-[11px] text-[#a99c88]">
            <p className="font-semibold text-[#f1e4cc]">Vendor quote</p>
            <p className="mt-1">
              Total: <span className="font-semibold text-[#f2d593]">{formatInr(vendorQuote.quotedTotal)}</span>
              {vendorQuote.notes ? ` · ${adminText(vendorQuote.notes)}` : ""}
            </p>
            <p className="mt-0.5 text-[10px] text-[#7d705e]">
              Quoted by {adminText(vendorQuote.quotedBy)} · {formatDateTime(vendorQuote.quotedAt)}
            </p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4">
        <SectionTitle>Send work order</SectionTitle>
        {isDraft ? (
          <form onSubmit={onSend} className="mt-3 space-y-3">
            <p className="text-[11px] leading-relaxed text-[#a99c88]">
              Sending changes the status from Draft to Sent, creates a login-gated share link and
              queues WhatsApp / email notifications recorded in the outbox.
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-full sm:w-56">
                <label className={ADMIN_LABEL} htmlFor={`window-${order.id}`}>
                  Response window hours (optional)
                </label>
                <input
                  id={`window-${order.id}`}
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={windowHours}
                  onChange={(event) => setWindowHours(event.target.value)}
                  placeholder="Default (e.g. 36)"
                  disabled={sending}
                  className={ADMIN_FIELD}
                />
              </div>
              <button type="submit" disabled={sending} className={ADMIN_BTN_PRIMARY}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send draft work order
              </button>
            </div>
            {sendError && <ErrorBanner message={sendError} />}
          </form>
        ) : (
          <p className="mt-2 text-[11px] text-[#8f8069]">
            Only draft work orders can be sent from here. Current status:{" "}
            <span className="font-semibold text-[#e6cf9c]">{humanize(order.status)}</span>.
          </p>
        )}

        {result && (
          <div className="mt-4 space-y-2 rounded-xl border border-[#2b4a36] bg-[#102018] p-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#a7e9c3]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {result.status === "sent"
                ? "Work order sent. Status verified: Sent."
                : `Send request completed. Server status: ${humanize(result.status)}.`}
            </p>
            {result.sharePath && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#b8d9c6]">
                <span>Share link created (login-gated).</span>
                <a
                  href={result.sharePath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#e4bf72] hover:text-[#f2d593]"
                >
                  Open share link <ExternalLink className="h-3 w-3" />
                </a>
                {result.expiresAt && (
                  <span className="text-[#8f8069]">Expires {formatDateTime(result.expiresAt)}</span>
                )}
              </div>
            )}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#9c8e79]">
                Outbox result
              </p>
              {result.outbox.length === 0 ? (
                <p className="mt-1 text-[11px] text-[#c9bca2]">
                  No notifications were recorded — the recipient has no phone, WhatsApp or email on
                  file.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {result.outbox.map((record, index) => (
                    <div
                      key={record.outboxId || index}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2c3a30] bg-[#0d1712] px-2.5 py-1.5 text-[11px] text-[#c9dccf]"
                    >
                      <span className="break-all font-semibold">
                        {humanize(record.channel)} → {adminText(record.to)}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <StatusPill status={record.status} tone={outboxTone(record.status)} />
                        {record.reason && (
                          <span className="text-[#e6c27a]">{humanize(record.reason)}</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Scope</SectionTitle>
        {raw.scopeNotes && (
          <p className="mt-2 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2 text-[11px] leading-relaxed text-[#b8aa93]">
            {adminText(raw.scopeNotes)}
          </p>
        )}
        {scopeItems.length === 0 ? (
          <p className="mt-2 text-xs text-[#8f8069]">No scope items listed.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {scopeItems.map((item, index) => {
              const name =
                adminStr(item.itemName) || adminStr(item.name) || `Scope item ${index + 1}`;
              const spec =
                adminStr(item.specification) || adminStr(item.description) || adminStr(item.notes);
              const quantity = item.quantity ?? item.qty;
              const unit = adminStr(item.unit);
              return (
                <div
                  key={adminStr(item.id) || adminStr(item.scopeItemId) || index}
                  className="rounded-xl border border-[#2c251c] bg-[#120f0c] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="break-words text-xs font-bold text-[#f1e4cc]">
                      {name}
                      {quantity !== undefined && quantity !== null && quantity !== "" && (
                        <span className="ml-1.5 font-normal text-[#9c8e79]">
                          {adminStr(quantity)} {unit}
                        </span>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {item.rate !== undefined && Number(item.rate) > 0 && (
                        <span className="font-semibold text-[#f2d593]">
                          Rate {formatInr(item.rate)}
                        </span>
                      )}
                      {item.amount !== undefined && Number(item.amount) > 0 && (
                        <span className="font-semibold text-[#f2d593]">
                          Amount {formatInr(item.amount)}
                        </span>
                      )}
                      {item.rateType && (
                        <span className="rounded-full border border-[#3a3024] px-2 py-0.5 text-[10px] text-[#c9bca6]">
                          {humanize(item.rateType)}
                        </span>
                      )}
                    </div>
                  </div>
                  {spec && <p className="mt-1 break-words text-[11px] text-[#b8aa93]">{spec}</p>}
                  {(item.vendorName || item.status) && (
                    <p className="mt-1 flex flex-wrap gap-x-3 text-[10.5px] text-[#8f8069]">
                      {item.vendorName && <span>Vendor: {adminStr(item.vendorName)}</span>}
                      {item.status && <span>Status: {humanize(item.status)}</span>}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {(scheduleEntries.length > 0 || raw.scheduleNotes) && (
        <section>
          <SectionTitle>Schedule</SectionTitle>
          {raw.scheduleNotes && (
            <p className="mt-2 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2 text-[11px] leading-relaxed text-[#b8aa93]">
              {adminText(raw.scheduleNotes)}
            </p>
          )}
          {scheduleEntries.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {scheduleEntries.map(([key, value]) => (
                <InfoField key={key} label={humanize(key)}>
                  {adminText(value)}
                </InfoField>
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <SectionTitle>Payment schedule</SectionTitle>
        {milestones.length === 0 ? (
          <p className="mt-2 text-xs text-[#8f8069]">No payment milestones listed.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {milestones.map((milestone, index) => (
              <div
                key={adminStr(milestone.key) || index}
                className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#f1e4cc]">
                    {adminText(milestone.label || milestone.key, `Milestone ${index + 1}`)}
                  </p>
                  {milestone.status && <StatusPill status={milestone.status} />}
                </div>
                <p className="mt-1 text-[11px] text-[#a99c88]">
                  {formatInr(milestone.amount)}
                  {milestone.dueDate ? ` · due ${adminText(milestone.dueDate)}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Changes ({changes.length})</SectionTitle>
        {changes.length === 0 ? (
          <p className="mt-2 text-xs text-[#8f8069]">No change requests.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {changes.map((change, index) => {
              const vendorRevision =
                change.vendorRevision && typeof change.vendorRevision === "object"
                  ? (change.vendorRevision as Record<string, any>)
                  : null;
              const description =
                adminStr(change.description) || adminStr(change.title) || `Change ${index + 1}`;
              return (
                <div
                  key={adminStr(change.changeId) || adminStr(change.id) || index}
                  className="rounded-xl border border-[#2c251c] bg-[#120f0c] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="break-words text-xs font-bold text-[#f1e4cc]">{description}</p>
                    <StatusPill status={change.status || "pending"} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#a99c88]">
                    {change.requestedBy && <span>Requested by: {adminText(change.requestedBy)}</span>}
                    {change.delta !== undefined && <span>Delta: {formatInr(change.delta)}</span>}
                    {vendorRevision?.revisedTotal !== undefined && (
                      <span>Revised total: {formatInr(vendorRevision.revisedTotal)}</span>
                    )}
                    {change.createdAt && <span>Created: {formatDateTime(change.createdAt)}</span>}
                  </div>
                  {vendorRevision?.notes && (
                    <p className="mt-1 break-words text-[11px] text-[#b8aa93]">
                      Vendor notes: {adminText(vendorRevision.notes)}
                    </p>
                  )}
                  {change.rejectReason && (
                    <p className="mt-1 break-words text-[11px] text-[#ffb4bc]">
                      Reject reason: {adminText(change.rejectReason)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
