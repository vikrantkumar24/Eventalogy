"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, RefreshCw } from "lucide-react";
import {
  downloadAdminInvoicePdf,
  downloadAdminPurchaseOrderPdf,
  listAdminInvoices,
  listAdminPurchaseOrders,
  updateAdminInvoiceStatus,
  updateAdminPurchaseOrderStatus,
  type AdminInvoice,
  type AdminPurchaseOrder,
} from "@/components/admin/adminApi";
import {
  ADMIN_BTN_GHOST,
  ADMIN_CARD,
  ADMIN_FIELD,
  ADMIN_H2,
  ADMIN_LABEL,
  ADMIN_SUBTITLE,
  EmptyState,
  ErrorBanner,
  InfoField,
  LoadingRow,
  NoticeBanner,
  SectionTitle,
  StatusPill,
  adminText,
  formatDateTime,
  formatInr,
  humanize,
} from "@/components/admin/AdminUi";

const INVOICE_TRANSITIONS: Record<string, string[]> = {
  draft: ["issued", "cancelled"],
  issued: ["paid", "cancelled"],
  paid: [],
  cancelled: [],
};

const PO_TRANSITIONS: Record<string, string[]> = {
  draft: ["issued", "cancelled"],
  issued: ["fulfilled", "cancelled"],
  fulfilled: [],
  cancelled: [],
};

const INVOICE_FILTERS = ["all", "draft", "issued", "paid", "cancelled"];
const PO_FILTERS = ["all", "draft", "issued", "fulfilled", "cancelled"];

const BTN_SMALL =
  "inline-flex items-center justify-center gap-1 rounded-lg border border-[#3a3024] bg-[#17120e] px-2.5 py-1.5 text-[10px] font-bold text-[#e6c37c] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-45";

function nextActionLabel(status: string): string {
  if (status === "issued") return "Issue";
  if (status === "paid") return "Mark paid";
  if (status === "fulfilled") return "Mark fulfilled";
  if (status === "cancelled") return "Cancel";
  return humanize(status);
}

export default function AdminInvoicesPage() {
  const [tab, setTab] = useState<"invoices" | "pos">("invoices");
  const [invoiceFilter, setInvoiceFilter] = useState("all");
  const [poFilter, setPoFilter] = useState("all");
  const [workOrderInput, setWorkOrderInput] = useState("");
  const [appliedWorkOrderId, setAppliedWorkOrderId] = useState("");

  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<AdminPurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const errors: string[] = [];
    try {
      const list = await listAdminInvoices({
        status: invoiceFilter === "all" ? undefined : invoiceFilter,
        workOrderId: appliedWorkOrderId || undefined,
      });
      setInvoices(list);
    } catch (err) {
      errors.push(
        `Invoices: ${err instanceof Error && err.message ? err.message : "could not load"}`
      );
      setInvoices([]);
    }
    try {
      const list = await listAdminPurchaseOrders({
        status: poFilter === "all" ? undefined : poFilter,
        workOrderId: appliedWorkOrderId || undefined,
      });
      setPurchaseOrders(list);
    } catch (err) {
      errors.push(
        `Purchase orders: ${err instanceof Error && err.message ? err.message : "could not load"}`
      );
      setPurchaseOrders([]);
    }
    if (errors.length > 0) setError(errors.join(" · "));
    setLoading(false);
  }, [invoiceFilter, poFilter, appliedWorkOrderId]);

  useEffect(() => {
    void load();
  }, [load, tick]);

  const act = async (key: string, fn: () => Promise<void>, successNote: string) => {
    if (busy) return;
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(successNote);
    } catch (err) {
      setActionError(err instanceof Error && err.message ? err.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  };

  const changeInvoiceStatus = (invoice: AdminInvoice, status: string) => {
    void act(
      `invoice:${invoice.invoiceId}:${status}`,
      async () => {
        const result = await updateAdminInvoiceStatus(invoice.invoiceId, status);
        setInvoices((prev) =>
          prev.map((item) =>
            item.invoiceId === result.invoice.invoiceId ? result.invoice : item
          )
        );
      },
      `Invoice ${invoice.invoiceNumber} marked ${humanize(status)}.`
    );
  };

  const changePoStatus = (po: AdminPurchaseOrder, status: string) => {
    void act(
      `po:${po.purchaseOrderId}:${status}`,
      async () => {
        const result = await updateAdminPurchaseOrderStatus(po.purchaseOrderId, status);
        setPurchaseOrders((prev) =>
          prev.map((item) =>
            item.purchaseOrderId === result.purchaseOrder.purchaseOrderId
              ? result.purchaseOrder
              : item
          )
        );
      },
      `Purchase order ${po.poNumber} marked ${humanize(status)}.`
    );
  };

  const downloadInvoice = (invoice: AdminInvoice) => {
    void act(
      `invoice-pdf:${invoice.invoiceId}`,
      async () => {
        await downloadAdminInvoicePdf(invoice);
      },
      `Downloaded ${invoice.invoiceNumber}.pdf.`
    );
  };

  const downloadPo = (po: AdminPurchaseOrder) => {
    void act(
      `po-pdf:${po.purchaseOrderId}`,
      async () => {
        await downloadAdminPurchaseOrderPdf(po);
      },
      `Downloaded ${po.poNumber}.pdf.`
    );
  };

  const invoiceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const invoice of invoices) {
      counts[invoice.status] = (counts[invoice.status] || 0) + 1;
    }
    return counts;
  }, [invoices]);

  const poCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const po of purchaseOrders) {
      counts[po.status] = (counts[po.status] || 0) + 1;
    }
    return counts;
  }, [purchaseOrders]);

  const applyWorkOrderFilter = (event: React.FormEvent) => {
    event.preventDefault();
    setAppliedWorkOrderId(workOrderInput.trim());
  };

  const activeCounts = tab === "invoices" ? invoiceCounts : poCounts;
  const activeTotal = tab === "invoices" ? invoices.length : purchaseOrders.length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            Invoices &amp; purchase orders
          </p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Invoices &amp; POs</h1>
          <p className={ADMIN_SUBTITLE}>
            All client invoices and vendor purchase orders created from accepted work orders. GST/tax
            is not configured (0); the planning fee is shown as a separate note and never added to
            these totals. PDFs are generated by the backend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((n) => n + 1)}
          disabled={loading}
          className={ADMIN_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("invoices")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
            tab === "invoices"
              ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
              : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
          }`}
        >
          <FileText className="h-3.5 w-3.5" /> Invoices ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("pos")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
            tab === "pos"
              ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
              : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Purchase orders ({purchaseOrders.length})
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(tab === "invoices" ? INVOICE_FILTERS : PO_FILTERS).map((filter) => {
            const current = tab === "invoices" ? invoiceFilter : poFilter;
            const setFilter = tab === "invoices" ? setInvoiceFilter : setPoFilter;
            const active = current === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setFilter(filter)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                    : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
                }`}
              >
                {humanize(filter)}
              </button>
            );
          })}
        </div>
        <form onSubmit={applyWorkOrderFilter} className="flex w-full flex-wrap items-end gap-2 sm:ml-auto sm:w-auto">
          <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
            <label className={ADMIN_LABEL} htmlFor="admin-invoice-wo">
              Work order ID
            </label>
            <input
              id="admin-invoice-wo"
              value={workOrderInput}
              onChange={(event) => setWorkOrderInput(event.target.value)}
              placeholder="Filter by workOrderId"
              className={ADMIN_FIELD}
            />
          </div>
          <button type="submit" className={ADMIN_BTN_GHOST}>
            Apply
          </button>
          {appliedWorkOrderId && (
            <button
              type="button"
              onClick={() => {
                setWorkOrderInput("");
                setAppliedWorkOrderId("");
              }}
              className={ADMIN_BTN_GHOST}
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {appliedWorkOrderId && (
        <div className="mt-3">
          <NoticeBanner tone="info" message={`Filtering documents for work order ${appliedWorkOrderId}.`} />
        </div>
      )}

      {actionError && (
        <div className="mt-4">
          <ErrorBanner message={actionError} />
        </div>
      )}
      {notice && (
        <div className="mt-4">
          <NoticeBanner message={notice} />
        </div>
      )}
      {error && (
        <div className="mt-4 space-y-2">
          <ErrorBanner message={error} />
          <button type="button" onClick={() => setTick((n) => n + 1)} className={ADMIN_BTN_GHOST}>
            Try again
          </button>
        </div>
      )}

      <section className={`${ADMIN_CARD} mt-5 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <SectionTitle>
              {tab === "invoices" ? "Client invoices" : "Vendor purchase orders"}
            </SectionTitle>
            <p className="mt-1 text-[11px] text-[#8f8069]">
              {activeTotal} document{activeTotal === 1 ? "" : "s"} loaded
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(activeCounts).map(([status, n]) => (
              <StatusPill key={status} status={`${status}: ${n}`} />
            ))}
          </div>
        </div>

        {loading && activeTotal === 0 ? (
          <LoadingRow label="Loading documents…" />
        ) : tab === "invoices" ? (
          invoices.length === 0 ? (
            <div className="mt-4">
              <EmptyState>
                No invoices match these filters. Invoices are created by owners from accepted work
                orders in Studio → Event tools → Invoices &amp; POs.
              </EmptyState>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {invoices.map((invoice) => (
                <article
                  key={invoice.invoiceId}
                  className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="break-all text-xs font-bold text-[#f1e4cc]">
                          {invoice.invoiceNumber || invoice.invoiceId}
                        </p>
                        <StatusPill status={invoice.status} />
                      </div>
                      <p className="mt-1 text-[11px] text-[#a99c88]">
                        {adminText(invoice.title, "Client invoice")}
                        {invoice.clientName ? ` · ${invoice.clientName}` : ""}
                        {invoice.clientEmail ? ` · ${invoice.clientEmail}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Total</p>
                      <p className="text-lg font-extrabold text-[#f2d593]">
                        {formatInr(invoice.total)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <InfoField label="Subtotal">{formatInr(invoice.subtotal)}</InfoField>
                    <InfoField label="Taxes">
                      {formatInr(invoice.taxes)} · {adminText(invoice.taxNote, adminText(invoice.taxStatus, "—"))}
                    </InfoField>
                    <InfoField label="Work order">{adminText(invoice.workOrderId)}</InfoField>
                    <InfoField label="Owner">{adminText(invoice.ownerId)}</InfoField>
                    <InfoField label="Due date">{formatDateTime(invoice.dueDate)}</InfoField>
                    <InfoField label="Created">{formatDateTime(invoice.createdAt)}</InfoField>
                    <InfoField label="Event">{adminText(invoice.eventId)}</InfoField>
                    <InfoField label="Document ID">{adminText(invoice.invoiceId)}</InfoField>
                  </div>
                  {invoice.planningFeeNote && (
                    <p className="mt-2 text-[10.5px] leading-relaxed text-[#8f8069]">
                      {invoice.planningFeeNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(INVOICE_TRANSITIONS[invoice.status] || []).map((next) => (
                      <button
                        key={next}
                        type="button"
                        onClick={() => changeInvoiceStatus(invoice, next)}
                        disabled={busy !== null}
                        className={BTN_SMALL}
                      >
                        {busy === `invoice:${invoice.invoiceId}:${next}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : null}
                        {nextActionLabel(next)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => downloadInvoice(invoice)}
                      disabled={busy !== null}
                      className={BTN_SMALL}
                    >
                      {busy === `invoice-pdf:${invoice.invoiceId}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      PDF
                    </button>
                  </div>

                  <details className="mt-3 rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                    <summary className="cursor-pointer text-[11px] font-semibold text-[#c9bca2]">
                      Line items ({invoice.lineItems.length}) &amp; history (
                      {invoice.statusHistory.length})
                    </summary>
                    <div className="mt-2 space-y-2">
                      {invoice.lineItems.length === 0 ? (
                        <p className="text-[10.5px] text-[#8f8069]">No line items stored.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[520px] text-left text-[10.5px] text-[#cdbfa9]">
                            <thead className="text-[9px] uppercase tracking-wide text-[#8f8069]">
                              <tr>
                                <th className="py-1 pr-2">Item</th>
                                <th className="py-1 pr-2">Spec</th>
                                <th className="py-1 pr-2">Qty</th>
                                <th className="py-1 pr-2">Rate</th>
                                <th className="py-1">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {invoice.lineItems.map((line, index) => (
                                <tr key={index} className="border-t border-[#241e17]">
                                  <td className="py-1 pr-2 text-[#f1e4cc]">{adminText(line.itemName)}</td>
                                  <td className="py-1 pr-2">{adminText(line.specification)}</td>
                                  <td className="py-1 pr-2">
                                    {line.quantity ?? "—"} {line.unit || ""}
                                  </td>
                                  <td className="py-1 pr-2">{formatInr(line.rate)}</td>
                                  <td className="py-1">{formatInr(line.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {invoice.notes && (
                        <p className="text-[10.5px] text-[#a99c88]">Notes: {invoice.notes}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {invoice.statusHistory.map((entry, index) => (
                          <span
                            key={index}
                            className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[9.5px] text-[#9c8e79]"
                          >
                            {humanize(entry.status)} · {formatDateTime(entry.at)}
                            {entry.note ? ` · ${entry.note}` : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  </details>
                </article>
              ))}
            </div>
          )
        ) : purchaseOrders.length === 0 ? (
          <div className="mt-4">
            <EmptyState>
              No purchase orders match these filters. POs are created by owners from accepted work
              orders in Studio → Event tools → Invoices &amp; POs.
            </EmptyState>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {purchaseOrders.map((po) => (
              <article
                key={po.purchaseOrderId}
                className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="break-all text-xs font-bold text-[#f1e4cc]">
                        {po.poNumber || po.purchaseOrderId}
                      </p>
                      <StatusPill status={po.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#a99c88]">
                      {adminText(po.title, "Vendor purchase order")}
                      {po.supplierName ? ` · ${po.supplierName}` : ""}
                      {po.supplierEmail ? ` · ${po.supplierEmail}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Total</p>
                    <p className="text-lg font-extrabold text-[#f2d593]">
                      {formatInr(po.total)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <InfoField label="Subtotal">{formatInr(po.subtotal)}</InfoField>
                  <InfoField label="Taxes">
                    {formatInr(po.taxes)} · {adminText(po.taxNote, adminText(po.taxStatus, "—"))}
                  </InfoField>
                  <InfoField label="Work order">{adminText(po.workOrderId)}</InfoField>
                  <InfoField label="Owner">{adminText(po.ownerId)}</InfoField>
                  <InfoField label="Delivery date">{formatDateTime(po.deliveryDate)}</InfoField>
                  <InfoField label="Created">{formatDateTime(po.createdAt)}</InfoField>
                  <InfoField label="Event">{adminText(po.eventId)}</InfoField>
                  <InfoField label="Document ID">{adminText(po.purchaseOrderId)}</InfoField>
                </div>
                {po.planningFeeNote && (
                  <p className="mt-2 text-[10.5px] leading-relaxed text-[#8f8069]">
                    {po.planningFeeNote}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(PO_TRANSITIONS[po.status] || []).map((next) => (
                    <button
                      key={next}
                      type="button"
                      onClick={() => changePoStatus(po, next)}
                      disabled={busy !== null}
                      className={BTN_SMALL}
                    >
                      {busy === `po:${po.purchaseOrderId}:${next}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : null}
                      {nextActionLabel(next)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => downloadPo(po)}
                    disabled={busy !== null}
                    className={BTN_SMALL}
                  >
                    {busy === `po-pdf:${po.purchaseOrderId}` ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    PDF
                  </button>
                </div>

                <details className="mt-3 rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                  <summary className="cursor-pointer text-[11px] font-semibold text-[#c9bca2]">
                    Line items ({po.lineItems.length}) &amp; history ({po.statusHistory.length})
                  </summary>
                  <div className="mt-2 space-y-2">
                    {po.lineItems.length === 0 ? (
                      <p className="text-[10.5px] text-[#8f8069]">No line items stored.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left text-[10.5px] text-[#cdbfa9]">
                          <thead className="text-[9px] uppercase tracking-wide text-[#8f8069]">
                            <tr>
                              <th className="py-1 pr-2">Item</th>
                              <th className="py-1 pr-2">Spec</th>
                              <th className="py-1 pr-2">Qty</th>
                              <th className="py-1 pr-2">Rate</th>
                              <th className="py-1">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {po.lineItems.map((line, index) => (
                              <tr key={index} className="border-t border-[#241e17]">
                                <td className="py-1 pr-2 text-[#f1e4cc]">{adminText(line.itemName)}</td>
                                <td className="py-1 pr-2">{adminText(line.specification)}</td>
                                <td className="py-1 pr-2">
                                  {line.quantity ?? "—"} {line.unit || ""}
                                </td>
                                <td className="py-1 pr-2">{formatInr(line.rate)}</td>
                                <td className="py-1">{formatInr(line.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {po.notes && (
                      <p className="text-[10.5px] text-[#a99c88]">Notes: {po.notes}</p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {po.statusHistory.map((entry, index) => (
                        <span
                          key={index}
                          className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[9.5px] text-[#9c8e79]"
                        >
                          {humanize(entry.status)} · {formatDateTime(entry.at)}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                </details>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
