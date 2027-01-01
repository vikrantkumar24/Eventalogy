"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, Loader2, Plus, RefreshCw, Star } from "lucide-react";
import { StudioApiError } from "@/components/wedding3d/api";
import {
  createEventClosure,
  errMessage,
  getEventClosure,
  updateEventClosure,
  type ClosureChecklistItem,
  type ClosureRecord,
  type ClosureReport,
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
  fmtDateTime,
  humanize,
  inr,
} from "./EventToolsUi";

const CLOSURE_STATUSES = ["pending", "in_progress", "completed", "waived"];

function balanceTone(status?: string): string {
  if (status === "settled") return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  if (status === "balance_due") return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export default function ClosureTool({
  token,
  eventId,
  designId,
}: {
  token: string | null;
  eventId: string;
  designId: string;
}) {
  const [closure, setClosure] = useState<ClosureRecord | null>(null);
  const [report, setReport] = useState<ClosureReport | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [statusDraft, setStatusDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [waiveDraft, setWaiveDraft] = useState<Record<string, string>>({});

  const [notes, setNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);

  const [fbRating, setFbRating] = useState("");
  const [fbNps, setFbNps] = useState("");
  const [fbComment, setFbComment] = useState("");
  const [fbRecommend, setFbRecommend] = useState("");

  const [damageDesc, setDamageDesc] = useState("");
  const [damageAmount, setDamageAmount] = useState("");
  const [ratingVendor, setRatingVendor] = useState("");
  const [ratingValue, setRatingValue] = useState("5");

  const resetDrafts = () => {
    setStatusDraft({});
    setNoteDraft({});
    setWaiveDraft({});
  };

  const applyState = (nextClosure: ClosureRecord, nextReport: ClosureReport | null) => {
    setClosure(nextClosure);
    setReport(nextReport);
    setNotes(nextClosure.notes || "");
    setNotesDirty(false);
    setFbRating(
      nextClosure.feedback?.rating !== undefined && nextClosure.feedback?.rating !== null
        ? String(nextClosure.feedback.rating)
        : ""
    );
    setFbNps(
      nextClosure.feedback?.nps !== undefined && nextClosure.feedback?.nps !== null
        ? String(nextClosure.feedback.nps)
        : ""
    );
    setFbComment(nextClosure.feedback?.comment || "");
    setFbRecommend(
      nextClosure.feedback?.wouldRecommend === undefined
        ? ""
        : nextClosure.feedback.wouldRecommend
          ? "yes"
          : "no"
    );
    resetDrafts();
  };

  const load = useCallback(
    async (silent = false) => {
      if (!token || !eventId.trim()) return;
      if (!silent) setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const result = await getEventClosure(token, eventId.trim());
        applyState(result.closure, result.report);
      } catch (err) {
        if (
          err instanceof StudioApiError &&
          (err.code === "CLOSURE_NOT_FOUND" || err.status === 404)
        ) {
          setClosure(null);
          setReport(null);
          setNotFound(true);
        } else {
          setClosure(null);
          setReport(null);
          setError(errMessage(err, "Could not load the event closure."));
        }
      } finally {
        setLoading(false);
      }
    },
    [token, eventId]
  );

  useEffect(() => {
    setActionError(null);
    setNotice(null);
    setClosure(null);
    setReport(null);
    setNotFound(false);
    if (token && eventId.trim()) {
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, eventId]);

  const createClosure = async () => {
    if (!token || busy) return;
    setBusy("create");
    setActionError(null);
    setNotice(null);
    try {
      const result = await createEventClosure(token, eventId.trim(), {
        ...(designId.trim() ? { designId: designId.trim() } : {}),
      });
      applyState(result.closure, result.report);
      setNotFound(false);
      setNotice(
        result.created === false
          ? "A closure already existed for this event — loaded it."
          : "Closure created. Work through the checklist below."
      );
    } catch (err) {
      setActionError(errMessage(err, "Could not create the closure."));
    } finally {
      setBusy(null);
    }
  };

  const patchClosure = async (
    key: string,
    body: Record<string, unknown>,
    successMessage: string
  ): Promise<boolean> => {
    if (!token || busy) return false;
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      const result = await updateEventClosure(token, eventId.trim(), body);
      applyState(result.closure, result.report);
      setNotice(
        result.alreadyClosed
          ? "Closure was already closed — no changes were made."
          : successMessage
      );
      return !result.alreadyClosed;
    } catch (err) {
      setActionError(errMessage(err, "Could not update the closure."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveChecklistItem = (item: ClosureChecklistItem) => {
    const status = statusDraft[item.key] ?? item.status;
    const note = noteDraft[item.key] ?? item.note ?? "";
    const waiveReason = waiveDraft[item.key] ?? item.waiveReason ?? "";
    if (status === "waived" && !waiveReason.trim()) {
      setActionError("A waive reason is required to waive a checklist item.");
      return;
    }
    void patchClosure(
      `item:${item.key}`,
      {
        checklist: [
          {
            key: item.key,
            status,
            ...(note.trim() ? { note: note.trim() } : {}),
            ...(status === "waived" ? { waiveReason: waiveReason.trim() } : {}),
          },
        ],
      },
      `Updated "${item.title}" to ${humanize(status)}.`
    );
  };

  const saveNotes = () => {
    void patchClosure("notes", { notes }, "Closure notes saved.");
  };

  const saveFeedback = () => {
    const feedback: Record<string, unknown> = {};
    if (fbRating) feedback.rating = Number(fbRating);
    if (fbNps !== "") feedback.nps = Number(fbNps);
    if (fbComment.trim()) feedback.comment = fbComment.trim();
    if (fbRecommend) feedback.wouldRecommend = fbRecommend === "yes";
    if (Object.keys(feedback).length === 0) {
      setActionError("Enter at least one feedback field (rating, NPS, comment or recommendation).");
      return;
    }
    void patchClosure("feedback", { feedback }, "Client feedback saved.");
  };

  const addDamage = () => {
    if (!closure) return;
    if (!damageDesc.trim()) {
      setActionError("Damage description is required.");
      return;
    }
    const amount = Number(damageAmount || "0");
    if (!Number.isFinite(amount) || amount < 0) {
      setActionError("Damage amount must be a non-negative number.");
      return;
    }
    const existing = Array.isArray(closure.damageRecords) ? closure.damageRecords : [];
    void patchClosure(
      "damage",
      {
        damageRecords: [
          ...existing.map((r) => ({
            description: r.description,
            amount: r.amount,
            vendorId: r.vendorId,
            workOrderId: r.workOrderId,
            notes: r.notes,
          })),
          { description: damageDesc.trim(), amount },
        ],
      },
      "Damage record added."
    ).then((ok) => {
      if (ok) {
        setDamageDesc("");
        setDamageAmount("");
      }
    });
  };

  const addRating = () => {
    if (!closure) return;
    if (!ratingVendor.trim()) {
      setActionError("Vendor ID is required for a vendor rating.");
      return;
    }
    const rating = Number(ratingValue);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      setActionError("Vendor rating must be between 1 and 5.");
      return;
    }
    const existing = Array.isArray(closure.vendorRatings) ? closure.vendorRatings : [];
    void patchClosure(
      "rating",
      {
        vendorRatings: [
          ...existing.map((r) => ({
            vendorId: r.vendorId,
            vendorName: r.vendorName,
            rating: r.rating,
            notes: r.notes,
          })),
          { vendorId: ratingVendor.trim(), rating },
        ],
      },
      "Vendor rating added."
    ).then((ok) => {
      if (ok) {
        setRatingVendor("");
        setRatingValue("5");
      }
    });
  };

  const closeEvent = () => {
    void patchClosure("close", { close: true }, "Event closure is complete and locked.");
  };

  const checklist = closure?.checklist || [];
  const closed = closure?.status === "closed";
  const summary = report?.checklist?.summary;
  const incompleteKeys = summary?.incompleteRequiredKeys || [];

  return (
    <ToolCard
      icon={<ClipboardCheck className="h-4 w-4" />}
      title="Post-event closure"
      subtitle="Close out an event with the 6-item checklist, damage record, vendor ratings, client feedback and financial reconciliation. No real payouts, refunds or vendor-profile writes are performed."
      right={
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={!eventId.trim() || loading}
          className={ET_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      }
    >
      {!eventId.trim() ? (
        <EtEmpty>Set an Event ID in the context bar above to open or create its closure.</EtEmpty>
      ) : loading && !closure ? (
        <EtLoading label="Loading event closure…" />
      ) : error ? (
        <div className="space-y-2">
          <EtNotice tone="error">{error}</EtNotice>
          <button type="button" onClick={() => void load()} className={ET_BTN_GHOST}>
            Try again
          </button>
        </div>
      ) : notFound || !closure ? (
        <div className="space-y-3">
          <EtEmpty>
            No closure record exists for event <span className="font-semibold text-[#d8c9b2]">{eventId}</span> yet.
            Create it to start the post-event checklist.
          </EtEmpty>
          <button
            type="button"
            onClick={() => void createClosure()}
            disabled={busy !== null}
            className={ET_BTN_PRIMARY}
          >
            {busy === "create" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Create closure
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {actionError && <EtNotice tone="error">{actionError}</EtNotice>}
          {notice && <EtNotice tone="success">{notice}</EtNotice>}

          <div className="flex flex-wrap items-center gap-2">
            <EtBadge status={closure.status}>{humanize(closure.status)}</EtBadge>
            {summary && (
              <span className="text-[11px] text-[#b8aa93]">
                Checklist: {summary.completed} completed · {summary.waived ?? 0} waived ·{" "}
                {summary.required} required
              </span>
            )}
            {closed && (
              <EtBadge tone="border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]">
                Closed {fmtDateTime(closure.closedAt)}
              </EtBadge>
            )}
          </div>

          {closed && (
            <EtNotice tone="warning">
              This closure is closed and locked. Further edits return 409 CLOSURE_ALREADY_CLOSED.
            </EtNotice>
          )}

          {incompleteKeys.length > 0 && (
            <EtNotice tone="warning">
              Incomplete required items before closing: {incompleteKeys.map(humanize).join(", ")}.
            </EtNotice>
          )}

          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Closure checklist
            </p>
            {checklist.map((item) => {
              const draftStatus = statusDraft[item.key] ?? item.status;
              const draftNote = noteDraft[item.key] ?? item.note ?? "";
              const draftWaive = waiveDraft[item.key] ?? item.waiveReason ?? "";
              const itemBusy = busy === `item:${item.key}`;
              return (
                <div
                  key={item.key}
                  className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-[#f1e4cc]">{item.title}</p>
                        <EtBadge status={item.status} />
                        {item.required === false && (
                          <span className="text-[10px] text-[#8f8069]">optional</span>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-1 text-[10.5px] leading-relaxed text-[#9c8e79]">
                          {item.description}
                        </p>
                      )}
                      {item.completedAt && item.status === "completed" && (
                        <p className="mt-1 text-[10px] text-[#8f8069]">
                          Completed {fmtDateTime(item.completedAt)}
                        </p>
                      )}
                      {item.waiveReason && item.status === "waived" && (
                        <p className="mt-1 text-[10px] text-[#e6c27a]">
                          Waived: {item.waiveReason}
                        </p>
                      )}
                    </div>
                  </div>
                  {!closed && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-12">
                      <label className="block sm:col-span-3">
                        <span className={ET_LABEL}>Status</span>
                        <select
                          value={draftStatus}
                          onChange={(e) =>
                            setStatusDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className={ET_FIELD}
                          disabled={itemBusy}
                        >
                          {CLOSURE_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              {humanize(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {draftStatus === "waived" && (
                        <label className="block sm:col-span-4">
                          <span className={ET_LABEL}>Waive reason</span>
                          <input
                            value={draftWaive}
                            onChange={(e) =>
                              setWaiveDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                            }
                            className={ET_FIELD}
                            disabled={itemBusy}
                            placeholder="Required to waive"
                          />
                        </label>
                      )}
                      <label className={`block ${draftStatus === "waived" ? "sm:col-span-3" : "sm:col-span-7"}`}>
                        <span className={ET_LABEL}>Note (optional)</span>
                        <input
                          value={draftNote}
                          onChange={(e) =>
                            setNoteDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className={ET_FIELD}
                          disabled={itemBusy}
                        />
                      </label>
                      <div className="flex items-end sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => saveChecklistItem(item)}
                          disabled={itemBusy || busy !== null}
                          className={`${ET_BTN_SMALL} w-full`}
                        >
                          {itemBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Financial reconciliation
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Contracted</p>
                <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                  {inr(closure.financials?.totalContracted)}
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Paid</p>
                <p className="mt-0.5 text-sm font-bold text-[#8fe3b3]">
                  {inr(closure.financials?.totalPaid)}
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Outstanding</p>
                <p className="mt-0.5 text-sm font-bold text-[#ffb4bc]">
                  {inr(closure.financials?.totalOutstanding)}
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Balance status</p>
                <span
                  className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${balanceTone(
                    closure.financials?.balanceStatus
                  )}`}
                >
                  {humanize(closure.financials?.balanceStatus)}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[10px] text-[#8f8069]">
              Source: {humanize(closure.financials?.source)} · Work orders:{" "}
              {closure.financials?.workOrderCount ?? 0} · Credit refund due:{" "}
              {inr(closure.financials?.creditRefundDue)} · Payouts initiated:{" "}
              {closure.financials?.payoutsInitiated ? "yes" : "no"}
            </p>
            {report?.payoutNotice && <p className="mt-1 text-[10px] text-[#8f8069]">{report.payoutNotice}</p>}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Damage records ({closure.damageRecords?.length || 0})
              </p>
              {(closure.damageRecords || []).length === 0 ? (
                <p className="mt-1.5 text-[10.5px] text-[#8f8069]">No damage recorded.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px] text-[#cdbfa9]">
                  {(closure.damageRecords || []).map((record, index) => (
                    <li key={index} className="rounded-lg border border-[#241e17] bg-[#0f0c09] px-2.5 py-1.5">
                      {record.description} · {inr(record.amount)}
                    </li>
                  ))}
                </ul>
              )}
              {!closed && (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input
                    value={damageDesc}
                    onChange={(e) => setDamageDesc(e.target.value)}
                    placeholder="Damage description"
                    className={`${ET_FIELD} sm:col-span-2`}
                    disabled={busy !== null}
                  />
                  <input
                    type="number"
                    min={0}
                    value={damageAmount}
                    onChange={(e) => setDamageAmount(e.target.value)}
                    placeholder="Amount (₹)"
                    className={ET_FIELD}
                    disabled={busy !== null}
                  />
                  <button
                    type="button"
                    onClick={addDamage}
                    disabled={busy !== null}
                    className={`${ET_BTN_SMALL} sm:col-span-3`}
                  >
                    {busy === "damage" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                    Add damage record
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Vendor ratings ({closure.vendorRatings?.length || 0})
                {report?.vendorRatings?.averageRating !== null &&
                report?.vendorRatings?.averageRating !== undefined
                  ? ` · avg ${report.vendorRatings.averageRating}`
                  : ""}
              </p>
              {(closure.vendorRatings || []).length === 0 ? (
                <p className="mt-1.5 text-[10.5px] text-[#8f8069]">No vendor ratings yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px] text-[#cdbfa9]">
                  {(closure.vendorRatings || []).map((rating, index) => (
                    <li key={index} className="flex items-center justify-between gap-2 rounded-lg border border-[#241e17] bg-[#0f0c09] px-2.5 py-1.5">
                      <span>{rating.vendorName || rating.vendorId}</span>
                      <span className="inline-flex items-center gap-1 text-[#f2d593]">
                        <Star className="h-3 w-3" /> {rating.rating}/5
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!closed && (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input
                    value={ratingVendor}
                    onChange={(e) => setRatingVendor(e.target.value)}
                    placeholder="Vendor ID"
                    className={`${ET_FIELD} sm:col-span-2`}
                    disabled={busy !== null}
                  />
                  <select
                    value={ratingValue}
                    onChange={(e) => setRatingValue(e.target.value)}
                    className={ET_FIELD}
                    disabled={busy !== null}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={String(n)} className="bg-[#15110d]">
                        {n} / 5
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addRating}
                    disabled={busy !== null}
                    className={`${ET_BTN_SMALL} sm:col-span-3`}
                  >
                    {busy === "rating" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                    Add vendor rating
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Client feedback
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              <label className="block">
                <span className={ET_LABEL}>Rating (1–5)</span>
                <select
                  value={fbRating}
                  onChange={(e) => setFbRating(e.target.value)}
                  className={ET_FIELD}
                  disabled={closed || busy !== null}
                >
                  <option value="" className="bg-[#15110d]">Not set</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={String(n)} className="bg-[#15110d]">{n}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={ET_LABEL}>NPS (0–10)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={fbNps}
                  onChange={(e) => setFbNps(e.target.value)}
                  className={ET_FIELD}
                  disabled={closed || busy !== null}
                />
              </label>
              <label className="block">
                <span className={ET_LABEL}>Would recommend?</span>
                <select
                  value={fbRecommend}
                  onChange={(e) => setFbRecommend(e.target.value)}
                  className={ET_FIELD}
                  disabled={closed || busy !== null}
                >
                  <option value="" className="bg-[#15110d]">Not set</option>
                  <option value="yes" className="bg-[#15110d]">Yes</option>
                  <option value="no" className="bg-[#15110d]">No</option>
                </select>
              </label>
              <label className="block sm:col-span-4">
                <span className={ET_LABEL}>Comment</span>
                <textarea
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  rows={2}
                  className={ET_FIELD}
                  disabled={closed || busy !== null}
                />
              </label>
            </div>
            {!closed && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={saveFeedback}
                  disabled={busy !== null}
                  className={ET_BTN_SMALL}
                >
                  {busy === "feedback" ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  Save feedback
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">Notes</p>
            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesDirty(true);
              }}
              rows={2}
              className={`${ET_FIELD} mt-2`}
              disabled={closed || busy !== null}
              placeholder="Post-event notes, vendor follow-ups, settlement remarks…"
            />
            {!closed && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={saveNotes}
                  disabled={!notesDirty || busy !== null}
                  className={ET_BTN_SMALL}
                >
                  {busy === "notes" ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  Save notes
                </button>
              </div>
            )}
          </div>

          {report?.nextActions && report.nextActions.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Next actions
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-[#b8aa93]">
                {report.nextActions.map((action, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!closed && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#241e17] pt-3">
              <p className="text-[10.5px] text-[#8f8069]">
                Closing locks the record. All 6 required items must be completed or waived.
              </p>
              <button
                type="button"
                onClick={closeEvent}
                disabled={busy !== null}
                className={ET_BTN_PRIMARY}
              >
                {busy === "close" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-3.5 w-3.5" />
                )}
                Close event
              </button>
            </div>
          )}
        </div>
      )}
    </ToolCard>
  );
}
