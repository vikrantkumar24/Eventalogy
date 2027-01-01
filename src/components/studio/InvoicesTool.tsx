"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  ReceiptText,
} from "lucide-react";
import {
  createInvoice,
  createPurchaseOrder,
  downloadInvoicePdf,
  downloadPurchaseOrderPdf,
  errMessage,
  INVOICE_TRANSITIONS,
  listInvoices,
  listPurchaseOrders,
  PURCHASE_ORDER_TRANSITIONS,
  updateInvoiceStatus,
  updatePurchaseOrderStatus,
  type InvoiceRecord,
  type InvoiceStatus,
  type PurchaseOrderRecord,
  type PurchaseOrderStatus,
} from "./eventToolsApi";
import {
  listMyWorkOrders,
  type WorkOrder,
} from "./studioApi";
import {
  ET_BTN_GHOST,
  ET_BTN_SMALL,
  EtBadge,
  EtEmpty,
  EtLoading,
  EtNotice,
  ToolCard,
  fmtDate,
  fmtDateTime,
  humanize,
  inr,
} from "./EventToolsUi";

const INVOICE_FILTERS = ["all", "draft", "issued", "paid", "cancelled"];
const PO_FILTERS = ["all", "draft", "issued", "fulfilled", "cancelled"];

function isAcceptedWorkOrder(status: string): boolean {
  const s = status.toLowerCase();
  return s === "accepted" || s === "change_approved";
}

function nextStatusLabel(status: string): string {
  if (status === "issued") return "Issue";
  if (status === "paid") return "Mark paid";
  if (status === "fulfilled") return "Mark fulfilled";
  if (status === "cancelled") return "Cancel";
  return humanize(status);
}

export default function InvoicesTool({
  token,
  ownerId,
}: {
  token: string | null;
  ownerId?: string;
}) {
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);

  const [invoiceFilter, setInvoiceFilter] = useState("all");
  const [poFilter, setPoFilter] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const list = await listMyWorkOrders(token, ownerId);
      setOrders(list);
    } catch (err) {
      setOrdersError(errMessage(err, "Could not load your work orders."));
    } finally {
      setOrdersLoading(false);
    }
  }, [token, ownerId]);

  const loadDocs = useCallback(async () => {
    if (!token) return;
    setDocsLoading(true);
    setDocsError(null);
    try {
      const [invoiceList, poList] = await Promise.all([
        listInvoices(token),
        listPurchaseOrders(token),
      ]);
      setInvoices(invoiceList);
      setPurchaseOrders(poList);
    } catch (err) {
      setDocsError(errMessage(err, "Could not load invoices and purchase orders."));
    } finally {
      setDocsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOrders();
    void loadDocs();
  }, [loadOrders, loadDocs, reloadTick]);

  useEffect(() => {
    setActionError(null);
    setNotice(null);
  }, [token]);

  const act = async (key: string, fn: () => Promise<void>, successNote: string) => {
    if (busy) return;
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(successNote);
    } catch (err) {
      setActionError(errMessage(err, "That action could not be completed."));
    } finally {
      setBusy(null);
    }
  };

  const onCreateInvoice = (order: WorkOrder) => {
    if (!token) return;
    void act(
      `create-invoice:${order.id}`,
      async () => {
        const created = await createInvoice(token, { workOrderId: order.id });
        setInvoices((prev) => [created, ...prev.filter((i) => i.invoiceId !== created.invoiceId)]);
      },
      `Draft invoice created (${order.title}).`
    );
  };

  const onCreatePo = (order: WorkOrder) => {
    if (!token) return;
    void act(
      `create-po:${order.id}`,
      async () => {
        const created = await createPurchaseOrder(token, { workOrderId: order.id });
        setPurchaseOrders((prev) => [
          created,
          ...prev.filter((p) => p.purchaseOrderId !== created.purchaseOrderId),
        ]);
      },
      `Draft purchase order created (${order.title}).`
    );
  };

  const resultNote = (kind: string, number: string, status: string) =>
    `${kind} ${number} marked ${humanize(status)}.`;

  const changeInvoiceStatus = (invoice: InvoiceRecord, status: InvoiceStatus) => {
    if (!token) return;
    void act(
      `invoice-status:${invoice.invoiceId}:${status}`,
      async () => {
        const result = await updateInvoiceStatus(token, invoice.invoiceId, status);
        setInvoices((prev) =>
          prev.map((i) => (i.invoiceId === result.invoice.invoiceId ? result.invoice : i))
        );
      },
      resultNote("Invoice", invoice.invoiceNumber, status)
    );
  };

  const changePoStatus = (po: PurchaseOrderRecord, status: PurchaseOrderStatus) => {
    if (!token) return;
    void act(
      `po-status:${po.purchaseOrderId}:${status}`,
      async () => {
        const result = await updatePurchaseOrderStatus(token, po.purchaseOrderId, status);
        setPurchaseOrders((prev) =>
          prev.map((p) =>
            p.purchaseOrderId === result.purchaseOrder.purchaseOrderId
              ? result.purchaseOrder
              : p
          )
        );
      },
      resultNote("Purchase order", po.poNumber, status)
    );
  };

  const onDownloadInvoice = (invoice: InvoiceRecord) => {
    if (!token) return;
    void act(
      `invoice-pdf:${invoice.invoiceId}`,
      async () => {
        const filename = await downloadInvoicePdf(token, invoice);
        setNotice(`Downloaded ${filename}`);
      },
      `Downloaded ${invoice.invoiceNumber}.pdf`
    );
  };

  const onDownloadPo = (po: PurchaseOrderRecord) => {
    if (!token) return;
    void act(
      `po-pdf:${po.purchaseOrderId}`,
      async () => {
        const filename = await downloadPurchaseOrderPdf(token, po);
        setNotice(`Downloaded ${filename}`);
      },
      `Downloaded ${po.poNumber}.pdf`
    );
  };

  const eligibleOrders = useMemo(
    () => orders.filter((order) => isAcceptedWorkOrder(order.status)),
    [orders]
  );
  const otherOrders = useMemo(
    () => orders.filter((order) => !isAcceptedWorkOrder(order.status)),
    [orders]
  );

  const filteredInvoices = useMemo(
    () =>
      invoiceFilter === "all"
        ? invoices
        : invoices.filter((invoice) => invoice.status === invoiceFilter),
    [invoices, invoiceFilter]
  );
  const filteredPos = useMemo(
    () =>
      poFilter === "all"
        ? purchaseOrders
        : purchaseOrders.filter((po) => po.status === poFilter),
    [purchaseOrders, poFilter]
  );

  return (
    <ToolCard
      icon={<ReceiptText className="h-4 w-4" />}
      title="Invoices & purchase orders"
      subtitle="Create a draft client invoice or vendor purchase order from an accepted work order, move it through issue → paid/fulfilled and download the PDF. Taxes are not configured (0); GST is not calculated. The planning fee is shown separately and never added to these totals."
      right={
        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          disabled={ordersLoading || docsLoading}
          className={ET_BTN_GHOST}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${ordersLoading || docsLoading ? "animate-spin" : ""}`}
          />{" "}
          Refresh
        </button>
      }
    >
      <div className="space-y-4">
        {actionError && <EtNotice tone="error">{actionError}</EtNotice>}
        {notice && <EtNotice tone="success">{notice}</EtNotice>}
        <EtNotice tone="warning">
          Invoices and POs are records only: no payment gateway call, no payout and no e-sign. GST/tax
          is not configured on the server, so taxes stay 0 with an explicit note.
        </EtNotice>

        <section>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
            Accepted work orders — create documents
          </p>
          {ordersLoading && orders.length === 0 ? (
            <EtLoading label="Loading your work orders…" />
          ) : ordersError ? (
            <div className="mt-2 space-y-2">
              <EtNotice tone="error">{ordersError}</EtNotice>
              <button type="button" onClick={() => void loadOrders()} className={ET_BTN_GHOST}>
                Try again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-2">
              <EtEmpty>
                No work orders found. Create a draft work order from a saved plan in Work orders
                first; invoices and POs unlock once a vendor accepts it.
              </EtEmpty>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {eligibleOrders.length === 0 && (
                <EtNotice tone="warning">
                  None of your work orders are accepted yet. A work order must be accepted (or have
                  an approved change) before an invoice or PO can be created — the backend returns
                  409 WORK_ORDER_NOT_ACCEPTED otherwise.
                </EtNotice>
              )}
              {eligibleOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-[#f1e4cc]">{order.title}</p>
                      <EtBadge status={order.status} />
                    </div>
                    <p className="mt-1 text-[10.5px] text-[#8f8069]">
                      {order.id}
                      {order.raw?.eventId ? ` · event ${order.raw.eventId}` : ""} · Accepted{" "}
                      <span className="font-semibold text-[#8fe3b3]">
                        {inr(order.acceptedQuoteTotal ?? order.quotedTotal)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCreateInvoice(order)}
                      disabled={busy !== null}
                      className={ET_BTN_SMALL}
                    >
                      {busy === `create-invoice:${order.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FileText className="h-3 w-3" />
                      )}
                      Create invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreatePo(order)}
                      disabled={busy !== null}
                      className={ET_BTN_SMALL}
                    >
                      {busy === `create-po:${order.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="h-3 w-3" />
                      )}
                      Create PO
                    </button>
                  </div>
                </div>
              ))}
              {eligibleOrders.length > 0 && otherOrders.length > 0 && (
                <p className="text-[10.5px] text-[#8f8069]">
                  {otherOrders.length} other work order{otherOrders.length === 1 ? "" : "s"} not yet
                  accepted (draft / sent / pending / declined) — not eligible for invoicing.
                </p>
              )}
            </div>
          )}
        </section>

        {docsError && (
          <div className="space-y-2">
            <EtNotice tone="error">{docsError}</EtNotice>
            <button type="button" onClick={() => void loadDocs()} className={ET_BTN_GHOST}>
              Try again
            </button>
          </div>
        )}

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              <FileText className="h-3.5 w-3.5" /> Client invoices ({invoices.length})
            </p>
            <div className="flex flex-wrap gap-1">
              {INVOICE_FILTERS.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setInvoiceFilter(filter)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                    invoiceFilter === filter
                      ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                      : "border border-[#3a3024] bg-[#15110d] text-[#c9bca6] hover:border-[#c9a24f]"
                  }`}
                >
                  {humanize(filter)}
                </button>
              ))}
            </div>
          </div>
          {docsLoading && invoices.length === 0 ? (
            <EtLoading label="Loading invoices…" />
          ) : filteredInvoices.length === 0 ? (
            <div className="mt-2">
              <EtEmpty>
                {invoices.length === 0
                  ? "No invoices yet. Create a draft from an accepted work order above."
                  : "No invoices match this status filter."}
              </EtEmpty>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {filteredInvoices.map((invoice) => {
                const key = `invoice-${invoice.invoiceId}`;
                const allowed = INVOICE_TRANSITIONS[invoice.status as InvoiceStatus] || [];
                const open = expanded[key] === true;
                return (
                  <article
                    key={invoice.invoiceId}
                    className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-bold text-[#f1e4cc]">
                            {invoice.invoiceNumber}
                          </p>
                          <EtBadge status={invoice.status} />
                        </div>
                        <p className="mt-1 text-[10.5px] text-[#8f8069]">
                          {invoice.title || "Client invoice"}
                          {invoice.client?.name || invoice.client?.email
                            ? ` · ${invoice.client?.name || invoice.client?.email}`
                            : ""}
                          {invoice.workOrderId ? ` · WO ${invoice.workOrderId}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Total</p>
                        <p className="text-sm font-extrabold text-[#f2d593]">{inr(invoice.total)}</p>
                      </div>
                    </div>

                    <div className="mt-2 grid gap-1.5 text-[10.5px] text-[#9c8e79] sm:grid-cols-2 lg:grid-cols-4">
                      <span>Subtotal: <span className="text-[#d8cab4]">{inr(invoice.subtotal)}</span></span>
                      <span>Taxes: <span className="text-[#d8cab4]">{inr(invoice.taxes)}</span> ({invoice.taxNote || invoice.taxStatus || "not configured"})</span>
                      <span>Due: <span className="text-[#d8cab4]">{fmtDate(invoice.dueDate)}</span></span>
                      <span>Created: <span className="text-[#d8cab4]">{fmtDateTime(invoice.createdAt)}</span></span>
                    </div>
                    {invoice.planningFeeNote && (
                      <p className="mt-1.5 text-[10px] leading-relaxed text-[#8f8069]">
                        {invoice.planningFeeNote}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {allowed.map((next) => (
                        <button
                          key={next}
                          type="button"
                          onClick={() => changeInvoiceStatus(invoice, next)}
                          disabled={busy !== null}
                          className={ET_BTN_SMALL}
                        >
                          {busy === `invoice-status:${invoice.invoiceId}:${next}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          {nextStatusLabel(next)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onDownloadInvoice(invoice)}
                        disabled={busy !== null}
                        className={ET_BTN_SMALL}
                      >
                        {busy === `invoice-pdf:${invoice.invoiceId}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpanded((prev) => ({ ...prev, [key]: !open }))}
                        className={ET_BTN_SMALL}
                      >
                        {open ? "Hide details" : "Line items & history"}
                      </button>
                    </div>

                    {open && (
                      <div className="mt-2 space-y-2 rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                        {(invoice.lineItems?.length || 0) === 0 ? (
                          <p className="text-[10.5px] text-[#8f8069]">No line items.</p>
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
                                {invoice.lineItems?.map((line, index) => (
                                  <tr key={index} className="border-t border-[#241e17]">
                                    <td className="py-1 pr-2 text-[#f1e4cc]">{line.itemName || "—"}</td>
                                    <td className="py-1 pr-2">{line.specification || "—"}</td>
                                    <td className="py-1 pr-2">{line.quantity ?? "—"} {line.unit || ""}</td>
                                    <td className="py-1 pr-2">{inr(line.rate)}</td>
                                    <td className="py-1">{inr(line.amount)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {invoice.notes && (
                          <p className="text-[10.5px] text-[#a99c88]">Notes: {invoice.notes}</p>
                        )}
                        {(invoice.statusHistory?.length || 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {invoice.statusHistory?.map((entry, index) => (
                              <span key={index} className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[9.5px] text-[#9c8e79]">
                                {humanize(entry.status)} · {fmtDateTime(entry.at)}
                                {entry.note ? ` · ${entry.note}` : ""}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Vendor purchase orders ({purchaseOrders.length})
            </p>
            <div className="flex flex-wrap gap-1">
              {PO_FILTERS.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setPoFilter(filter)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                    poFilter === filter
                      ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                      : "border border-[#3a3024] bg-[#15110d] text-[#c9bca6] hover:border-[#c9a24f]"
                  }`}
                >
                  {humanize(filter)}
                </button>
              ))}
            </div>
          </div>
          {docsLoading && purchaseOrders.length === 0 ? (
            <EtLoading label="Loading purchase orders…" />
          ) : filteredPos.length === 0 ? (
            <div className="mt-2">
              <EtEmpty>
                {purchaseOrders.length === 0
                  ? "No purchase orders yet. Create a draft from an accepted work order above."
                  : "No purchase orders match this status filter."}
              </EtEmpty>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {filteredPos.map((po) => {
                const key = `po-${po.purchaseOrderId}`;
                const allowed = PURCHASE_ORDER_TRANSITIONS[po.status as PurchaseOrderStatus] || [];
                const open = expanded[key] === true;
                return (
                  <article
                    key={po.purchaseOrderId}
                    className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-bold text-[#f1e4cc]">{po.poNumber}</p>
                          <EtBadge status={po.status} />
                        </div>
                        <p className="mt-1 text-[10.5px] text-[#8f8069]">
                          {po.title || "Vendor purchase order"}
                          {po.supplier?.name ? ` · ${po.supplier.name}` : ""}
                          {po.workOrderId ? ` · WO ${po.workOrderId}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">Total</p>
                        <p className="text-sm font-extrabold text-[#f2d593]">{inr(po.total)}</p>
                      </div>
                    </div>

                    <div className="mt-2 grid gap-1.5 text-[10.5px] text-[#9c8e79] sm:grid-cols-2 lg:grid-cols-4">
                      <span>Subtotal: <span className="text-[#d8cab4]">{inr(po.subtotal)}</span></span>
                      <span>Taxes: <span className="text-[#d8cab4]">{inr(po.taxes)}</span> ({po.taxNote || po.taxStatus || "not configured"})</span>
                      <span>Delivery: <span className="text-[#d8cab4]">{fmtDate(po.deliveryDate)}</span></span>
                      <span>Created: <span className="text-[#d8cab4]">{fmtDateTime(po.createdAt)}</span></span>
                    </div>
                    {po.planningFeeNote && (
                      <p className="mt-1.5 text-[10px] leading-relaxed text-[#8f8069]">
                        {po.planningFeeNote}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {allowed.map((next) => (
                        <button
                          key={next}
                          type="button"
                          onClick={() => changePoStatus(po, next)}
                          disabled={busy !== null}
                          className={ET_BTN_SMALL}
                        >
                          {busy === `po-status:${po.purchaseOrderId}:${next}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          {nextStatusLabel(next)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onDownloadPo(po)}
                        disabled={busy !== null}
                        className={ET_BTN_SMALL}
                      >
                        {busy === `po-pdf:${po.purchaseOrderId}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpanded((prev) => ({ ...prev, [key]: !open }))}
                        className={ET_BTN_SMALL}
                      >
                        {open ? "Hide details" : "Line items & history"}
                      </button>
                    </div>

                    {open && (
                      <div className="mt-2 space-y-2 rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                        {(po.lineItems?.length || 0) === 0 ? (
                          <p className="text-[10.5px] text-[#8f8069]">No line items.</p>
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
                                {po.lineItems?.map((line, index) => (
                                  <tr key={index} className="border-t border-[#241e17]">
                                    <td className="py-1 pr-2 text-[#f1e4cc]">{line.itemName || "—"}</td>
                                    <td className="py-1 pr-2">{line.specification || "—"}</td>
                                    <td className="py-1 pr-2">{line.quantity ?? "—"} {line.unit || ""}</td>
                                    <td className="py-1 pr-2">{inr(line.rate)}</td>
                                    <td className="py-1">{inr(line.amount)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {po.notes && (
                          <p className="text-[10.5px] text-[#a99c88]">Notes: {po.notes}</p>
                        )}
                        {(po.statusHistory?.length || 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {po.statusHistory?.map((entry, index) => (
                              <span key={index} className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[9.5px] text-[#9c8e79]">
                                {humanize(entry.status)} · {fmtDateTime(entry.at)}
                                {entry.note ? ` · ${entry.note}` : ""}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </ToolCard>
  );
}
