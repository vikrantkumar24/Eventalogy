"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Building2,
  ClipboardList,
  FileText,
  MessageSquare,
  RefreshCw,
  Send,
  Users,
  Wallet,
} from "lucide-react";
import {
  fetchPlanningFeeTiers,
  listAdminAgentFeedback,
  listAdminComponents,
  listAdminInvoices,
  listAdminOutbox,
  listAdminPartners,
  listAdminPartnerLeads,
  listAdminPurchaseOrders,
  listAdminWorkOrders,
  type AdminAgentFeedbackSummary,
  type AdminComponent,
  type AdminInvoice,
  type AdminOutboxRecord,
  type AdminPartner,
  type AdminPartnerLead,
  type AdminPurchaseOrder,
  type AdminWorkOrder,
  type OutboxChannels,
  type PlanningFeeTier,
} from "@/components/admin/adminApi";
import {
  ADMIN_BTN_GHOST,
  ADMIN_CARD,
  ADMIN_H2,
  ADMIN_SUBTITLE,
  ErrorBanner,
  LoadingRow,
  SectionTitle,
  formatInr,
  humanize,
} from "@/components/admin/AdminUi";

interface OverviewState {
  partners?: AdminPartner[];
  leads?: AdminPartnerLead[];
  orders?: AdminWorkOrder[];
  components?: AdminComponent[];
  componentsTotal?: number;
  outbox?: AdminOutboxRecord[];
  channels?: OutboxChannels | null;
  tiers?: PlanningFeeTier[];
  feedbackSummary?: AdminAgentFeedbackSummary;
  feedbackReports?: number;
  invoices?: AdminInvoice[];
  purchaseOrders?: AdminPurchaseOrder[];
  errors: string[];
}

function count<T>(list: T[] | undefined, predicate: (item: T) => boolean): number | null {
  if (!list) return null;
  return list.filter(predicate).length;
}

function MiniStat({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
      <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">{label}</p>
      <p className="mt-0.5 text-lg font-extrabold text-[#f2d593]">{value === null ? "—" : value}</p>
    </div>
  );
}

function OverviewCard({
  href,
  cta,
  icon: Icon,
  title,
  children,
}: {
  href: string;
  cta: string;
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${ADMIN_CARD} flex flex-col p-5`}>
      <div className="flex items-center gap-2">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
          <Icon className="h-4 w-4" />
        </span>
        <h2 className="font-display text-lg font-extrabold text-[#fbf5e8]">{title}</h2>
      </div>
      <div className="mt-4 flex-1">{children}</div>
      <Link
        href={href}
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#e4bf72] transition hover:text-[#f2d593]"
      >
        {cta} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

export default function AdminOverviewPage() {
  const [state, setState] = useState<OverviewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const errors: string[] = [];
    const safe = async <T,>(fn: () => Promise<T>, label: string): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (error) {
        errors.push(
          `${label}: ${error instanceof Error && error.message ? error.message : "Could not load."}`
        );
        return undefined;
      }
    };

    (async () => {
      const [
        partners,
        leads,
        orders,
        componentsResult,
        outboxResult,
        tiers,
        feedbackResult,
        invoices,
        purchaseOrders,
      ] = await Promise.all([
        safe(() => listAdminPartners(), "Partners"),
        safe(() => listAdminPartnerLeads(), "Partner leads"),
        safe(() => listAdminWorkOrders({}), "Work orders"),
        safe(() => listAdminComponents({ limit: 500 }), "3D components"),
        safe(() => listAdminOutbox({}), "Outbox"),
        safe(() => fetchPlanningFeeTiers(), "Planning fees"),
        safe(() => listAdminAgentFeedback({ limit: 100 }), "Agent feedback"),
        safe(() => listAdminInvoices({}), "Invoices"),
        safe(() => listAdminPurchaseOrders({}), "Purchase orders"),
      ]);
      if (cancelled) return;
      setState({
        partners: partners ?? undefined,
        leads: leads ?? undefined,
        orders: orders ?? undefined,
        components: componentsResult?.components,
        componentsTotal: componentsResult?.total,
        outbox: outboxResult?.outbox,
        channels: outboxResult?.channels ?? null,
        tiers: tiers ?? undefined,
        feedbackSummary: feedbackResult?.summary,
        feedbackReports: feedbackResult?.count,
        invoices: invoices ?? undefined,
        purchaseOrders: purchaseOrders ?? undefined,
        errors,
      });
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [tick]);

  const partners = state?.partners;
  const leads = state?.leads;
  const orders = state?.orders;
  const components = state?.components;
  const componentsTotal = state?.componentsTotal;
  const outbox = state?.outbox;
  const channels = state?.channels;
  const tiers = state?.tiers;
  const feedbackSummary = state?.feedbackSummary;
  const feedbackReports = state?.feedbackReports;
  const invoices = state?.invoices;
  const purchaseOrders = state?.purchaseOrders;

  const whatsappConfigured = channels?.whatsapp?.configured === true;
  const emailConfigured = channels?.email?.configured === true;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            Admin overview
          </p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Console overview</h1>
          <p className={ADMIN_SUBTITLE}>
            Live counts from the Eventalogy backend. Open a section to review partner approvals,
            work partner leads, send draft work orders, manage the 3D component catalog or inspect
            the notification outbox.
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

      {state && state.errors.length > 0 && (
        <div className="mt-4 space-y-2">
          {state.errors.map((message, index) => (
            <ErrorBanner key={`${index}-${message}`} message={message} />
          ))}
        </div>
      )}

      {loading && !state ? (
        <LoadingRow label="Loading admin overview…" />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <OverviewCard
              href="/admin/partners"
              cta="Review partners"
              icon={Building2}
              title="Partners"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Total" value={partners ? partners.length : null} />
                <MiniStat
                  label="Pending review"
                  value={count(partners, (p) => ["submitted", "under_review"].includes(p.status))}
                />
                <MiniStat label="Approved" value={count(partners, (p) => p.status === "approved")} />
                <MiniStat label="Rejected" value={count(partners, (p) => p.status === "rejected")} />
              </div>
            </OverviewCard>

            <OverviewCard
              href="/admin/partner-leads"
              cta="Open partner leads"
              icon={Users}
              title="Partner leads"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Total" value={leads ? leads.length : null} />
                <MiniStat label="New" value={count(leads, (l) => l.status === "new")} />
                <MiniStat
                  label="In progress"
                  value={count(leads, (l) => ["contacted", "interested", "onboarding"].includes(l.status))}
                />
                <MiniStat label="Onboarded" value={count(leads, (l) => l.status === "onboarded")} />
              </div>
            </OverviewCard>

            <OverviewCard
              href="/admin/work-orders"
              cta="Open work orders"
              icon={ClipboardList}
              title="Work orders"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Total" value={orders ? orders.length : null} />
                <MiniStat label="Draft" value={count(orders, (o) => o.status === "draft")} />
                <MiniStat label="Sent" value={count(orders, (o) => o.status === "sent")} />
                <MiniStat label="Accepted" value={count(orders, (o) => o.status === "accepted")} />
              </div>
            </OverviewCard>

            <OverviewCard
              href="/admin/components"
              cta="Open 3D components"
              icon={Boxes}
              title="3D components"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat
                  label="Total"
                  value={components ? componentsTotal ?? components.length : null}
                />
                <MiniStat label="Active" value={count(components, (c) => c.active)} />
                <MiniStat label="Inactive" value={count(components, (c) => !c.active)} />
                <MiniStat label="Custom" value={count(components, (c) => c.source === "custom")} />
              </div>
            </OverviewCard>

            <OverviewCard href="/admin/outbox" cta="Open outbox" icon={Send} title="Outbox">
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="Sent" value={count(outbox, (r) => r.status === "sent")} />
                <MiniStat label="Skipped" value={count(outbox, (r) => r.status === "skipped")} />
                <MiniStat label="Failed" value={count(outbox, (r) => r.status === "failed")} />
              </div>
              <div className="mt-2 space-y-1 text-[11px] text-[#a99c88]">
                <p>
                  WhatsApp:{" "}
                  <span className={whatsappConfigured ? "text-[#8fe3b3]" : "text-[#ffb4bc]"}>
                    {channels ? (whatsappConfigured ? "configured" : "not configured") : "unknown"}
                  </span>
                </p>
                <p>
                  Email:{" "}
                  <span className={emailConfigured ? "text-[#8fe3b3]" : "text-[#ffb4bc]"}>
                    {channels ? (emailConfigured ? "configured" : "not configured") : "unknown"}
                  </span>
                </p>
              </div>
            </OverviewCard>

            <OverviewCard
              href="/admin/invoices"
              cta="Open invoices & POs"
              icon={FileText}
              title="Invoices & POs"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Invoices" value={invoices ? invoices.length : null} />
                <MiniStat label="Purchase orders" value={purchaseOrders ? purchaseOrders.length : null} />
                <MiniStat
                  label="Invoice drafts"
                  value={count(invoices, (i) => i.status === "draft")}
                />
                <MiniStat
                  label="PO drafts"
                  value={count(purchaseOrders, (p) => p.status === "draft")}
                />
                <MiniStat
                  label="Invoices paid"
                  value={count(invoices, (i) => i.status === "paid")}
                />
                <MiniStat
                  label="POs fulfilled"
                  value={count(purchaseOrders, (p) => p.status === "fulfilled")}
                />
              </div>
            </OverviewCard>

            <OverviewCard
              href="/admin/agent-feedback"
              cta="Open agent feedback"
              icon={MessageSquare}
              title="Agent feedback"
            >
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Reports" value={feedbackSummary?.reportCount ?? feedbackReports ?? null} />
                <MiniStat label="Open issues" value={feedbackSummary?.openIssueCount ?? null} />
                <MiniStat
                  label="Occurrences"
                  value={feedbackSummary?.totalOpenOccurrences ?? null}
                />
                <MiniStat
                  label="Top open"
                  value={feedbackSummary?.topOpenIssues.length ?? null}
                />
              </div>
            </OverviewCard>
          </div>

          <section className={`${ADMIN_CARD} mt-5 p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <SectionTitle>Planning fee tiers</SectionTitle>
                <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-extrabold text-[#fbf5e8]">
                  <Wallet className="h-4 w-4 text-[#e4bf72]" /> Live planning fee config
                </h2>
              </div>
              <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-3 py-1 text-[10px] text-[#9c8e79]">
                config/planning_fees
              </span>
            </div>

            {tiers && tiers.length > 0 ? (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {tiers.map((tier) => (
                  <div key={tier.tier || tier.eventValue} className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#f1e4cc]">{tier.tierLabel}</p>
                      <span className="rounded-full border border-[#3a3024] px-2 py-0.5 text-[9.5px] text-[#9c8e79]">
                        {tier.tierName || humanize(tier.tier)}
                      </span>
                    </div>
                    <p className="mt-3 text-2xl font-extrabold text-[#f2d593]">
                      {formatInr(tier.planningFee)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#a99c88]">
                      3D mode:{" "}
                      <span className="font-semibold text-[#e4bf72]">{humanize(tier.threeDMode)}</span>
                    </p>
                    <p className="mt-1 text-[10px] text-[#7d705e]">
                      Source: {humanize(tier.source)} · sampled at {formatInr(tier.eventValue)} event value
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-5 text-sm text-[#8f8069]">
                {loading ? "Loading planning fee tiers…" : "Could not load planning fee tiers from the backend."}
              </p>
            )}

            <p className="mt-4 text-[11px] leading-relaxed text-[#8f8069]">
              Flat one-time planning fee billed to the client separately; vendors keep 100% of their
              accepted quote. Values come from the backend config and are admin-configurable.
            </p>
          </section>

          <section className={`${ADMIN_CARD} mt-5 p-5 sm:p-6`}>
            <SectionTitle>Typical workflow</SectionTitle>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  href: "/admin/partners",
                  title: "1 · Approve partners",
                  body: "Check profile, GSTIN, documents, inventory and DigiLocker. Approve to publish or reject with a reason.",
                },
                {
                  href: "/admin/partner-leads",
                  title: "2 · Work partner leads",
                  body: "Follow up client-submitted vendor and venue contacts and track status with notes.",
                },
                {
                  href: "/admin/work-orders",
                  title: "3 · Send draft work orders",
                  body: "Review scope, schedule, quote and changes, then send drafts to partners with a response window.",
                },
                {
                  href: "/admin/outbox",
                  title: "4 · Check the outbox",
                  body: "See WhatsApp and email results, including skipped or failed sends caused by missing provider config.",
                },
                {
                  href: "/admin/invoices",
                  title: "5 · Review invoices & POs",
                  body: "Track client invoices and vendor purchase orders created from accepted work orders, update status and download PDFs.",
                },
                {
                  href: "/admin/agent-feedback",
                  title: "6 · Read agent feedback",
                  body: "Review QA, integration and verification reports plus deduped top open issues written back by automation.",
                },
              ].map((step) => (
                <Link
                  key={step.href}
                  href={step.href}
                  className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-4 transition hover:border-[#6b5736]"
                >
                  <p className="text-xs font-bold text-[#f1e4cc]">{step.title}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#a99c88]">{step.body}</p>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
