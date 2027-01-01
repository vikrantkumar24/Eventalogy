"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileCheck2, Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import {
  LEGAL_STATUS_TRANSITIONS,
  createLegalItem,
  errMessage,
  generateLegalChecklist,
  listLegalItems,
  updateLegalItemStatus,
  type LegalItem,
  type LegalSummary,
} from "./eventToolsApi";
import {
  ET_BTN_GHOST,
  ET_BTN_PRIMARY,
  ET_BTN_SMALL,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtEmpty,
  EtLoading,
  EtNotice,
  ToolCard,
  fmtDate,
  humanize,
} from "./EventToolsUi";

const EVENT_TYPES = [
  "wedding",
  "reception",
  "sangeet",
  "engagement",
  "birthday",
  "anniversary",
  "baby_shower",
  "corporate",
  "conference",
  "exhibition",
  "concert",
  "festival",
  "college_fest",
  "other",
];

const STATES = [
  "Chhattisgarh",
  "Madhya Pradesh",
  "Odisha",
  "Maharashtra",
  "Uttarakhand",
  "Delhi NCR",
  "Telangana",
  "Gujarat",
];

const VENUE_KINDS = [
  "banquet_hall",
  "hotel",
  "resort",
  "convention_center",
  "community_hall",
  "open_ground",
  "farmhouse",
  "private_residence",
  "public_space",
  "other",
];

const FLAG_KEYS: Array<{ key: string; label: string }> = [
  { key: "hasCatering", label: "Catering" },
  { key: "hasSecurity", label: "Security" },
  { key: "hasDrone", label: "Drone" },
  { key: "hasFireworks", label: "Fireworks" },
  { key: "hasLiquor", label: "Liquor" },
  { key: "hasMusic", label: "Music / DJ" },
  { key: "hasVehicles", label: "Vehicles / parking" },
  { key: "hasTemporaryStructure", label: "Temporary structure" },
  { key: "hasOpenFlame", label: "Open flame" },
  { key: "hasVip", label: "VIP" },
];

const EMPTY_SUMMARY: LegalSummary = {
  total: 0,
  required: 0,
  advisory: 0,
  requiredApproved: 0,
  allRequiredApproved: false,
  byStatus: {},
  overdue: 0,
  nextDueDate: null,
};

export default function LegalTool({
  token,
  designId,
  eventId,
}: {
  token: string | null;
  designId: string;
  eventId: string;
}) {
  const [items, setItems] = useState<LegalItem[]>([]);
  const [summary, setSummary] = useState<LegalSummary>(EMPTY_SUMMARY);
  const [disclaimer, setDisclaimer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [showGenerate, setShowGenerate] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  // Generate brief state
  const [eventType, setEventType] = useState("wedding");
  const [guestCount, setGuestCount] = useState("200");
  const [eventDate, setEventDate] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [venueKind, setVenueKind] = useState("banquet_hall");
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);

  // Custom item state
  const [title, setTitle] = useState("");
  const [requirement, setRequirement] = useState<"required" | "advisory">("required");
  const [authority, setAuthority] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [itemNotes, setItemNotes] = useState("");

  // Status drafts
  const [statusDraft, setStatusDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [rejectionDraft, setRejectionDraft] = useState<Record<string, string>>({});
  const [referenceDraft, setReferenceDraft] = useState<Record<string, string>>({});

  const scopeReady = Boolean(eventId.trim() || designId.trim());
  const scopeKey = `${eventId.trim()}|${designId.trim()}`;

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!eventId.trim() && !designId.trim()) {
        setItems([]);
        setSummary(EMPTY_SUMMARY);
        return;
      }
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const result = await listLegalItems(token, {
          eventId: eventId.trim() || undefined,
          designId: eventId.trim() ? undefined : designId.trim() || undefined,
        });
        setItems(result.items);
        setSummary(result.summary);
        setDisclaimer(result.disclaimer);
        setStatusDraft((prev) => {
          const next = { ...prev };
          for (const item of result.items) {
            if (!next[item.itemId] || next[item.itemId] === item.status) {
              next[item.itemId] =
                LEGAL_STATUS_TRANSITIONS[item.status]?.[0] || item.status;
            }
          }
          return next;
        });
      } catch (err) {
        setError(errMessage(err, "Could not load legal items."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, eventId, designId]
  );

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, token]);

  const onGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || busy) return;
    if (!scopeReady) {
      setActionError("Set an Event ID or Design ID above first.");
      return;
    }
    setBusy("generate");
    setActionError(null);
    setNotice(null);
    try {
      const result = await generateLegalChecklist(token, {
        eventId: eventId.trim() || undefined,
        designId: designId.trim() || undefined,
        eventType,
        guestCount,
        eventDate: eventDate || undefined,
        city: city.trim() || undefined,
        state: state || undefined,
        venueKind,
        ...flags,
      });
      setItems(result.items || []);
      setSummary(result.summary || EMPTY_SUMMARY);
      if (result.disclaimer) setDisclaimer(result.disclaimer);
      setShowGenerate(false);
      setNotice(
        result.generation
          ? `Checklist saved: ${result.generation.created} created, ${result.generation.updated} updated (${result.generation.total} total).`
          : "Legal checklist generated and saved."
      );
      void load(true);
    } catch (err) {
      setActionError(errMessage(err, "Could not generate the legal checklist."));
    } finally {
      setBusy(null);
    }
  };

  const onAddItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || busy) return;
    if (!scopeReady) {
      setActionError("Set an Event ID or Design ID above first.");
      return;
    }
    if (title.trim().length < 2) {
      setActionError("Title is required (at least 2 characters).");
      return;
    }
    setBusy("add");
    setActionError(null);
    setNotice(null);
    try {
      await createLegalItem(token, {
        eventId: eventId.trim() || undefined,
        designId: designId.trim() || undefined,
        title: title.trim(),
        requirement,
        authority: authority.trim() || undefined,
        dueDate: dueDate || undefined,
        notes: itemNotes.trim() || undefined,
      });
      setTitle("");
      setAuthority("");
      setDueDate("");
      setItemNotes("");
      setRequirement("required");
      setShowAdd(false);
      setNotice("Custom legal item added.");
      await load(true);
    } catch (err) {
      setActionError(errMessage(err, "Could not add the legal item."));
    } finally {
      setBusy(null);
    }
  };

  const onUpdateStatus = async (item: LegalItem) => {
    if (!token || busy) return;
    const nextStatus = statusDraft[item.itemId] || "";
    if (!nextStatus || nextStatus === item.status) {
      setActionError("Pick a different status to update.");
      return;
    }
    if (nextStatus === "rejected" && !(rejectionDraft[item.itemId] || noteDraft[item.itemId] || "").trim()) {
      setActionError("Rejecting an item requires a rejection reason (or note).");
      return;
    }
    setBusy(`status:${item.itemId}`);
    setActionError(null);
    setNotice(null);
    try {
      await updateLegalItemStatus(token, item.itemId, {
        status: nextStatus,
        note: noteDraft[item.itemId]?.trim() || undefined,
        rejectionReason:
          nextStatus === "rejected"
            ? rejectionDraft[item.itemId]?.trim() || noteDraft[item.itemId]?.trim() || undefined
            : undefined,
        referenceNumber: referenceDraft[item.itemId]?.trim() || undefined,
      });
      setNoteDraft((prev) => ({ ...prev, [item.itemId]: "" }));
      setRejectionDraft((prev) => ({ ...prev, [item.itemId]: "" }));
      setNotice(`Updated "${item.title}" to ${humanize(nextStatus)}.`);
      await load(true);
    } catch (err) {
      setActionError(errMessage(err, "Could not update the legal item status."));
    } finally {
      setBusy(null);
    }
  };

  const statusCounts = useMemo(() => Object.entries(summary.byStatus || {}), [summary.byStatus]);

  return (
    <ToolCard
      icon={<FileCheck2 className="h-4 w-4" />}
      title="Legal & licensing"
      subtitle="Permit and licence checklist for an event — municipal permission, fire NOC, police, FSSAI, PSARA, DGCA drone, liquor and more. Planning aid only, not legal advice; the system never files an application."
      right={
        <>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={!scopeReady || loading || refreshing}
            className={ET_BTN_GHOST}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>
        </>
      }
    >
      {!scopeReady ? (
        <EtEmpty>
          Set an Event ID or a Design ID in the context bar above to load and manage legal items.
        </EtEmpty>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <EtBadge tone="border-[#3a3024] bg-[#17120e] text-[#c9bca6]">
              Scope: {eventId.trim() ? `event ${eventId.trim()}` : `design ${designId.trim()}`}
            </EtBadge>
            <button
              type="button"
              onClick={() => {
                setShowGenerate((v) => !v);
                setShowAdd(false);
              }}
              className={ET_BTN_SMALL}
            >
              <Sparkles className="h-3 w-3" /> {showGenerate ? "Close brief" : "Generate checklist"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAdd((v) => !v);
                setShowGenerate(false);
              }}
              className={ET_BTN_SMALL}
            >
              <Plus className="h-3 w-3" /> {showAdd ? "Close custom item" : "Add custom item"}
            </button>
          </div>

          {error && <EtNotice tone="error">{error}</EtNotice>}
          {actionError && <EtNotice tone="error">{actionError}</EtNotice>}
          {notice && <EtNotice tone="success">{notice}</EtNotice>}

          {showGenerate && (
            <form
              onSubmit={onGenerate}
              className="rounded-2xl border border-[#3b3123] bg-[#120f0c] p-3.5"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Generate checklist from event brief
              </p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-[#8f8069]">
                Deterministic India-focused checklist. Refreshing keeps existing status, notes and
                history for the same requirement keys.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block">
                  <span className={ET_LABEL}>Event type</span>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                  >
                    {EVENT_TYPES.map((type) => (
                      <option key={type} value={type} className="bg-[#15110d]">
                        {humanize(type)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Guest count</span>
                  <input
                    type="number"
                    min={1}
                    max={200000}
                    value={guestCount}
                    onChange={(e) => setGuestCount(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                    required
                  />
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Event date</span>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                    required
                  />
                </label>
                <label className="block">
                  <span className={ET_LABEL}>City</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Raipur"
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                  />
                </label>
                <label className="block">
                  <span className={ET_LABEL}>State</span>
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                  >
                    <option value="" className="bg-[#15110d]">
                      Select state (optional)
                    </option>
                    {STATES.map((s) => (
                      <option key={s} value={s} className="bg-[#15110d]">
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Venue kind</span>
                  <select
                    value={venueKind}
                    onChange={(e) => setVenueKind(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "generate"}
                  >
                    {VENUE_KINDS.map((v) => (
                      <option key={v} value={v} className="bg-[#15110d]">
                        {humanize(v)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-3">
                <p className={ET_LABEL}>Activity flags</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {FLAG_KEYS.map((flag) => (
                    <label
                      key={flag.key}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#d8cab4]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(flags[flag.key])}
                        onChange={(e) =>
                          setFlags((prev) => ({ ...prev, [flag.key]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 accent-[#d6b25e]"
                        disabled={busy === "generate"}
                      />
                      {flag.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="submit" disabled={busy === "generate"} className={ET_BTN_PRIMARY}>
                  {busy === "generate" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Generate & save checklist
                </button>
              </div>
            </form>
          )}

          {showAdd && (
            <form
              onSubmit={onAddItem}
              className="rounded-2xl border border-[#3b3123] bg-[#120f0c] p-3.5"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Add custom legal item
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className={ET_LABEL}>Title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Society NOC for loudspeaker"
                    className={ET_FIELD}
                    disabled={busy === "add"}
                    required
                  />
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Requirement</span>
                  <select
                    value={requirement}
                    onChange={(e) => setRequirement(e.target.value as "required" | "advisory")}
                    className={ET_FIELD}
                    disabled={busy === "add"}
                  >
                    <option value="required" className="bg-[#15110d]">Required</option>
                    <option value="advisory" className="bg-[#15110d]">Advisory</option>
                  </select>
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Authority (optional)</span>
                  <input
                    value={authority}
                    onChange={(e) => setAuthority(e.target.value)}
                    placeholder="e.g. Local police station"
                    className={ET_FIELD}
                    disabled={busy === "add"}
                  />
                </label>
                <label className="block">
                  <span className={ET_LABEL}>Due date (optional)</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy === "add"}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className={ET_LABEL}>Notes (optional)</span>
                  <input
                    value={itemNotes}
                    onChange={(e) => setItemNotes(e.target.value)}
                    placeholder="Any reference or reminder"
                    className={ET_FIELD}
                    disabled={busy === "add"}
                  />
                </label>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="submit" disabled={busy === "add"} className={ET_BTN_PRIMARY}>
                  {busy === "add" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Add item
                </button>
              </div>
            </form>
          )}

          {loading && items.length === 0 ? (
            <EtLoading label="Loading legal items…" />
          ) : items.length === 0 && !error ? (
            <EtEmpty>
              No legal items saved for this scope yet. Use “Generate checklist” with the event brief
              or add a custom item. If this is a fresh event, generate the checklist first.
            </EtEmpty>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Total items</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#f2d593]">{summary.total}</p>
                </div>
                <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Required approved</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#8fe3b3]">
                    {summary.requiredApproved} / {summary.required}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Overdue required</p>
                  <p className={`mt-0.5 text-lg font-extrabold ${summary.overdue > 0 ? "text-[#ffb4bc]" : "text-[#8fe3b3]"}`}>
                    {summary.overdue}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Next due date</p>
                  <p className="mt-0.5 text-sm font-extrabold text-[#f2d593]">
                    {fmtDate(summary.nextDueDate)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {statusCounts.map(([status, count]) => (
                  <EtBadge key={status} status={status}>
                    {humanize(status)}: {count}
                  </EtBadge>
                ))}
                {summary.allRequiredApproved && (
                  <EtBadge tone="border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]">
                    All required approved
                  </EtBadge>
                )}
              </div>

              <div className="space-y-2.5">
                {items.map((item) => {
                  const allowed = LEGAL_STATUS_TRANSITIONS[item.status] || [];
                  const draft = statusDraft[item.itemId] || allowed[0] || item.status;
                  const itemBusy = busy === `status:${item.itemId}`;
                  return (
                    <article
                      key={item.itemId}
                      className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-xs font-bold text-[#f1e4cc]">{item.title}</h3>
                            <EtBadge
                              tone={
                                item.requirement === "required"
                                  ? "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                                  : "border-[#3a3024] bg-[#17120e] text-[#c9bca6]"
                              }
                            >
                              {humanize(item.requirement)}
                            </EtBadge>
                            <EtBadge status={item.status} />
                            {item.category && (
                              <span className="text-[10px] text-[#8f8069]">{humanize(item.category)}</span>
                            )}
                          </div>
                          {item.reason && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#a99c88]">{item.reason}</p>
                          )}
                          <p className="mt-1 text-[10.5px] text-[#8f8069]">
                            Authority: {item.authority || "—"}
                            {item.leadTimeDays !== undefined ? ` · Lead time ${item.leadTimeDays} days` : ""}
                            {item.dueDate ? ` · Due ${fmtDate(item.dueDate)}` : ""}
                          </p>
                          {item.authorityNotes && (
                            <p className="mt-1 text-[10.5px] leading-relaxed text-[#8f8069]">
                              {item.authorityNotes}
                            </p>
                          )}
                          {(item.referenceNumber || item.notes || item.rejectionReason) && (
                            <p className="mt-1 text-[10.5px] text-[#b8aa93]">
                              {item.referenceNumber ? `Reference: ${item.referenceNumber}. ` : ""}
                              {item.notes ? `Notes: ${item.notes}. ` : ""}
                              {item.rejectionReason ? `Rejected: ${item.rejectionReason}` : ""}
                            </p>
                          )}
                        </div>
                        <span className="text-[9.5px] text-[#6f6454]">{item.itemId}</span>
                      </div>

                      {allowed.length > 0 ? (
                        <div className="mt-3 grid gap-2 border-t border-[#241e17] pt-3 sm:grid-cols-12">
                          <label className="block sm:col-span-3">
                            <span className={ET_LABEL}>New status</span>
                            <select
                              value={draft}
                              onChange={(e) =>
                                setStatusDraft((prev) => ({
                                  ...prev,
                                  [item.itemId]: e.target.value,
                                }))
                              }
                              className={ET_FIELD}
                              disabled={itemBusy}
                            >
                              {allowed.map((s) => (
                                <option key={s} value={s} className="bg-[#15110d]">
                                  {humanize(s)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block sm:col-span-3">
                            <span className={ET_LABEL}>Reference no. (optional)</span>
                            <input
                              value={referenceDraft[item.itemId] || ""}
                              onChange={(e) =>
                                setReferenceDraft((prev) => ({
                                  ...prev,
                                  [item.itemId]: e.target.value,
                                }))
                              }
                              className={ET_FIELD}
                              disabled={itemBusy}
                            />
                          </label>
                          {draft === "rejected" && (
                            <label className="block sm:col-span-3">
                              <span className={ET_LABEL}>Rejection reason</span>
                              <input
                                value={rejectionDraft[item.itemId] || ""}
                                onChange={(e) =>
                                  setRejectionDraft((prev) => ({
                                    ...prev,
                                    [item.itemId]: e.target.value,
                                  }))
                                }
                                className={ET_FIELD}
                                disabled={itemBusy}
                                placeholder="Required to reject"
                              />
                            </label>
                          )}
                          <label className={`block ${draft === "rejected" ? "sm:col-span-3" : "sm:col-span-4"}`}>
                            <span className={ET_LABEL}>Note (optional)</span>
                            <input
                              value={noteDraft[item.itemId] || ""}
                              onChange={(e) =>
                                setNoteDraft((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                              }
                              className={ET_FIELD}
                              disabled={itemBusy}
                            />
                          </label>
                          <div className="flex items-end sm:col-span-2">
                            <button
                              type="button"
                              onClick={() => void onUpdateStatus(item)}
                              disabled={itemBusy || busy !== null}
                              className={`${ET_BTN_SMALL} w-full`}
                            >
                              {itemBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : null}
                              Update
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 text-[10px] text-[#8f8069]">
                          Final status — no further transitions.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {disclaimer && <EtNotice>{disclaimer}</EtNotice>}
        </div>
      )}
    </ToolCard>
  );
}
