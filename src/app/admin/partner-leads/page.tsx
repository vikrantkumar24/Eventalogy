"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  ADMIN_LEAD_STATUSES,
  listAdminPartnerLeads,
  updateAdminPartnerLead,
  type AdminPartnerLead,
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
  NoticeBanner,
  SectionTitle,
  StatusPill,
  adminText,
  formatDateTime,
  humanize,
} from "@/components/admin/AdminUi";

const FILTERS = [
  { value: "all", label: "All" },
  ...ADMIN_LEAD_STATUSES.map((status) => ({ value: status, label: humanize(status) })),
];

export default function AdminPartnerLeadsPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [leads, setLeads] = useState<AdminPartnerLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAdminPartnerLeads(statusFilter === "all" ? undefined : statusFilter);
      setLeads(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load partner leads.");
      setLeads([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads, tick]);

  const onUpdated = (updated: AdminPartnerLead) => {
    setNotice(
      `Updated lead “${updated.name}” to ${humanize(updated.status)}.`
    );
    setLeads((prev) => {
      if (statusFilter !== "all" && updated.status !== statusFilter) {
        return prev.filter((lead) => lead.leadId !== updated.leadId);
      }
      return prev.map((lead) => (lead.leadId === updated.leadId ? updated : lead));
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            Partner leads
          </p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Client-submitted partner leads</h1>
          <p className={ADMIN_SUBTITLE}>
            Vendor and venue contacts submitted by clients from Studio. Update follow-up status and
            add notes for the team.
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

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => {
          const active = statusFilter === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => {
                setStatusFilter(filter.value);
                setNotice(null);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                active
                  ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                  : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
        <span className="ml-auto text-[11px] text-[#8f8069]">
          {loading ? "Loading…" : `${leads.length} lead${leads.length === 1 ? "" : "s"}`}
        </span>
      </div>

      {notice && (
        <div className="mt-4">
          <NoticeBanner message={notice} />
        </div>
      )}

      <div className="mt-5">
        {loading && leads.length === 0 ? (
          <LoadingRow label="Loading partner leads…" />
        ) : error ? (
          <div className="space-y-3">
            <ErrorBanner message={error} />
            <button
              type="button"
              onClick={() => setTick((value) => value + 1)}
              className={ADMIN_BTN_GHOST}
            >
              Try again
            </button>
          </div>
        ) : leads.length === 0 ? (
          <EmptyState>No partner leads in this status filter.</EmptyState>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {leads.map((lead) => (
              <LeadCard key={lead.leadId} lead={lead} onUpdated={onUpdated} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LeadCard({
  lead,
  onUpdated,
}: {
  lead: AdminPartnerLead;
  onUpdated: (lead: AdminPartnerLead) => void;
}) {
  const [statusDraft, setStatusDraft] = useState(lead.status || "new");
  const [noteDraft, setNoteDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setStatusDraft(lead.status || "new");
  }, [lead.status]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await updateAdminPartnerLead(lead.leadId, {
        status: statusDraft,
        note: noteDraft.trim() || undefined,
      });
      onUpdated(result.lead);
      setNoteDraft("");
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this lead.");
    } finally {
      setBusy(false);
    }
  };

  const history = [...lead.statusHistory].reverse();

  return (
    <article className={`${ADMIN_CARD} flex flex-col p-4 sm:p-5`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                lead.type === "venue"
                  ? "border-[#3b4e6b] bg-[#121c2a] text-[#a8c8ff]"
                  : "border-[#44371f] bg-[#1c160e] text-[#e4bf72]"
              }`}
            >
              {humanize(lead.type)}
            </span>
            {lead.category && (
              <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[10px] text-[#c9bca6]">
                {lead.category}
              </span>
            )}
          </div>
          <h2 className="mt-2 break-words font-display text-xl font-extrabold text-[#fbf5e8]">
            {lead.name}
          </h2>
          <p className="mt-0.5 break-all text-[10.5px] text-[#7d705e]">Lead ID: {lead.leadId}</p>
        </div>
        <StatusPill status={lead.status} />
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <InfoField label="Contact person">{adminText(lead.contactPerson)}</InfoField>
        <InfoField label="City">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3 text-[#c9a24f]" /> {adminText(lead.city)}
          </span>
        </InfoField>
        <InfoField label="Phone">
          {lead.phone ? (
            <a
              href={`tel:${lead.phone}`}
              className="inline-flex items-center gap-1 text-[#e6c37c] hover:text-[#f2d593]"
            >
              <Phone className="h-3 w-3" /> {lead.phone}
            </a>
          ) : (
            "—"
          )}
        </InfoField>
        <InfoField label="WhatsApp">{adminText(lead.whatsapp)}</InfoField>
        <InfoField label="Created">{formatDateTime(lead.createdAt)}</InfoField>
        <InfoField label="Updated">{formatDateTime(lead.updatedAt)}</InfoField>
      </div>

      {lead.notes && (
        <div className="mt-3 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
            Client notes
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#d8ccb8]">{lead.notes}</p>
        </div>
      )}

      {lead.lastNote && (
        <div className="mt-2 rounded-xl border border-[#4b3c23] bg-[#1c160e] px-3 py-2">
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#a4926f]">
            Last admin note
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#e6cf9c]">{lead.lastNote}</p>
        </div>
      )}

      {history.length > 0 && (
        <details className="mt-3 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
          <summary className="cursor-pointer text-[11px] font-semibold text-[#c9bca2]">
            Status history ({history.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {history.map((entry, index) => (
              <li key={index} className="border-t border-[#241e17] pt-2 text-[11px] text-[#a99c88] first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={entry.status} />
                  <span className="text-[10px] text-[#7d705e]">{formatDateTime(entry.at)}</span>
                </div>
                {entry.note && <p className="mt-1 break-words text-[#d8ccb8]">{adminText(entry.note)}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      <form onSubmit={onSubmit} className="mt-4 space-y-2 border-t border-[#2a231a] pt-4">
        <SectionTitle>Update follow-up</SectionTitle>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,0.6fr)_minmax(0,1.4fr)]">
          <div>
            <label className={ADMIN_LABEL} htmlFor={`lead-status-${lead.leadId}`}>
              Status
            </label>
            <select
              id={`lead-status-${lead.leadId}`}
              value={statusDraft}
              onChange={(event) => setStatusDraft(event.target.value)}
              disabled={busy}
              className={ADMIN_FIELD}
            >
              {ADMIN_LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {humanize(status)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={ADMIN_LABEL} htmlFor={`lead-note-${lead.leadId}`}>
              Note (optional)
            </label>
            <input
              id={`lead-note-${lead.leadId}`}
              type="text"
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              placeholder="Add a follow-up note"
              disabled={busy}
              className={ADMIN_FIELD}
            />
          </div>
        </div>
        {error && <ErrorBanner message={error} />}
        {saved && !error && <NoticeBanner message="Lead updated." />}
        <div className="flex items-center justify-end">
          <button type="submit" disabled={busy} className={ADMIN_BTN_PRIMARY}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
            Update lead
          </button>
        </div>
      </form>
    </article>
  );
}
