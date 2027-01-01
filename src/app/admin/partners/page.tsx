"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  approveAdminPartner,
  downloadAdminPartnerDocument,
  getAdminPartner,
  listAdminPartners,
  partnerDisplayName,
  rejectAdminPartner,
  type AdminPartner,
  type AdminPartnerDetail,
} from "@/components/admin/adminApi";
import {
  ADMIN_BTN_DANGER,
  ADMIN_BTN_GHOST,
  ADMIN_BTN_PRIMARY,
  ADMIN_BTN_SECONDARY,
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
  adminStr,
  adminText,
  formatBytes,
  formatDateTime,
  formatInr,
  humanize,
} from "@/components/admin/AdminUi";

const STATUS_FILTERS = [
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

function Chips({ values }: { values: unknown }) {
  if (!Array.isArray(values) || values.length === 0) {
    return <span className="text-[#8f8069]">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((value, index) => (
        <span
          key={`${index}-${adminStr(value)}`}
          className="rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-1 text-[11px] text-[#d0c2aa]"
        >
          {adminStr(value)}
        </span>
      ))}
    </div>
  );
}

function SocialLinks({ value }: { value: unknown }) {
  const entries: Array<{ label: string; url?: string }> = [];
  if (Array.isArray(value)) {
    value.forEach((item) => {
      if (typeof item === "string") {
        entries.push({ label: item, url: /^https?:\/\//i.test(item) ? item : undefined });
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, any>;
        const url =
          typeof obj.url === "string"
            ? obj.url
            : typeof obj.link === "string"
              ? obj.link
              : undefined;
        const platform = typeof obj.platform === "string" ? obj.platform : "";
        const handle = typeof obj.handle === "string" ? obj.handle : "";
        entries.push({
          label: [platform, handle || url || adminStr(item)].filter(Boolean).join(": "),
          url: url && /^https?:\/\//i.test(url) ? url : undefined,
        });
      }
    });
  } else if (value && typeof value === "object") {
    Object.entries(value as Record<string, unknown>).forEach(([key, raw]) => {
      entries.push({
        label: `${humanize(key)}: ${adminStr(raw) || "—"}`,
        url: typeof raw === "string" && /^https?:\/\//i.test(raw) ? raw : undefined,
      });
    });
  }
  if (entries.length === 0) return <span className="text-[#8f8069]">No social links added.</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {entries.map((entry, index) =>
        entry.url ? (
          <a
            key={`${index}-${entry.label}`}
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#3a3024] bg-[#120f0c] px-2.5 py-1 text-[11px] text-[#e6c37c] transition hover:border-[#c9a24f]"
          >
            <span className="truncate">{entry.label}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        ) : (
          <span
            key={`${index}-${entry.label}`}
            className="inline-flex max-w-full items-center rounded-full border border-[#3a3024] bg-[#120f0c] px-2.5 py-1 text-[11px] text-[#c9bca6]"
          >
            <span className="truncate">{entry.label}</span>
          </span>
        )
      )}
    </div>
  );
}

function DigiLockerPanel({ digilocker }: { digilocker: Record<string, any> | null | undefined }) {
  if (!digilocker || Object.keys(digilocker).length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-4 text-xs text-[#8f8069]">
        DigiLocker is not linked for this partner. Approval requires at least one verification
        document or a DigiLocker-verified document.
      </p>
    );
  }
  const verified = digilocker.verified === true;
  const entries = Object.entries(digilocker).filter(([, value]) => value !== undefined && value !== null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
            verified
              ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
              : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
          }`}
        >
          {verified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
          {verified ? "DigiLocker verified" : "DigiLocker not verified"}
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <InfoField key={key} label={humanize(key)}>
            {adminText(value)}
          </InfoField>
        ))}
      </div>
    </div>
  );
}

function DocumentList({ documents }: { documents: Record<string, any>[] }) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [openErrors, setOpenErrors] = useState<Record<string, string>>({});

  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-4 text-xs text-[#8f8069]">
        No documents uploaded yet.
      </p>
    );
  }

  const openDocument = async (doc: Record<string, any>, key: string) => {
    if (busyKey) return;
    setBusyKey(key);
    setOpenErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      await downloadAdminPartnerDocument(
        adminStr(doc.documentId),
        adminStr(doc.name) || "document"
      );
    } catch (error) {
      setOpenErrors((prev) => ({
        ...prev,
        [key]: error instanceof Error ? error.message : "Could not open this document.",
      }));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-2">
      {documents.map((doc, index) => {
        const docId = adminStr(doc.documentId);
        const key = docId || String(index);
        const busy = busyKey === key;
        const error = openErrors[key];
        return (
          <div
            key={key}
            className="rounded-xl border border-[#2c251c] bg-[#120f0c] p-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words text-xs font-bold text-[#f1e4cc]">
                  {adminText(doc.name, "Document")}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#9c8e79]">
                  {humanize(doc.type)} · {humanize(doc.source)} · {humanize(doc.storage)} ·{" "}
                  {formatBytes(doc.size)}
                  {doc.mimeType ? ` · ${adminStr(doc.mimeType)}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    doc.verified === true
                      ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                      : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                  }`}
                >
                  {doc.verified === true ? "Verified" : "Unverified"}
                </span>
                <button
                  type="button"
                  onClick={() => void openDocument(doc, key)}
                  disabled={busyKey !== null || !docId}
                  title={
                    docId
                      ? "Open PDFs and images in a new tab; other files download."
                      : "This document has no ID."
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#3a3024] bg-[#17120e] px-2.5 py-1.5 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  {busy ? "Opening…" : "View / Download"}
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-[10px] text-[#7d705e]">
              {humanize(doc.type)} · uploaded {formatDateTime(doc.createdAt)}
              {doc.verifiedSource ? ` · source: ${humanize(doc.verifiedSource)}` : ""}
              {docId ? ` · ID: ${docId}` : ""}
            </p>
            {error && (
              <p className="mt-2 rounded-lg border border-[#6b2d34] bg-[#2a1317] px-2.5 py-1.5 text-[10.5px] text-[#ffb4bc]">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function InventoryList({ inventory }: { inventory: Record<string, any>[] }) {
  if (inventory.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-4 text-xs text-[#8f8069]">
        No inventory uploaded yet.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {inventory.map((item, index) => {
        const name = adminStr(item.itemName) || adminStr(item.name) || `Item ${index + 1}`;
        const rentalRate = Number(item.rentalRate);
        const oneTimeRate = Number(item.oneTimeRate);
        const photoUrl =
          typeof item.photoUrl === "string" && /^https?:\/\//i.test(item.photoUrl)
            ? item.photoUrl
            : null;
        return (
          <div
            key={adminStr(item.itemId) || index}
            className="rounded-xl border border-[#2c251c] bg-[#120f0c] p-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="break-words text-xs font-bold text-[#f1e4cc]">{name}</p>
              <div className="flex flex-wrap gap-1.5 text-[10px] text-[#9c8e79]">
                {item.categoryId && (
                  <span className="rounded-full border border-[#3a3024] px-2 py-0.5">
                    {humanize(item.categoryId)}
                  </span>
                )}
                {Number(item.quantity) > 0 && (
                  <span className="rounded-full border border-[#3a3024] px-2 py-0.5">
                    {adminStr(item.quantity)} {adminStr(item.unit)}
                  </span>
                )}
                {item.rateType && (
                  <span className="rounded-full border border-[#3a3024] px-2 py-0.5">
                    {humanize(item.rateType)}
                  </span>
                )}
              </div>
            </div>
            {item.specification && (
              <p className="mt-1 break-words text-[11px] text-[#b8aa93]">{adminStr(item.specification)}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#a99c88]">
              {Number.isFinite(rentalRate) && rentalRate > 0 && (
                <span>
                  Rental: <span className="font-semibold text-[#f2d593]">{formatInr(rentalRate)}</span>
                </span>
              )}
              {Number.isFinite(oneTimeRate) && oneTimeRate > 0 && (
                <span>
                  One-time: <span className="font-semibold text-[#f2d593]">{formatInr(oneTimeRate)}</span>
                </span>
              )}
              {Number.isFinite(Number(item.extraCharge)) && Number(item.extraCharge) > 0 && (
                <span>Extra charge: {formatInr(item.extraCharge)}</span>
              )}
              {Number.isFinite(Number(item.manpowerCharge)) &&
                Number(item.manpowerCharge) > 0 && (
                  <span>Manpower charge: {formatInr(item.manpowerCharge)}</span>
                )}
              {item.manpowerIncluded !== undefined && item.manpowerIncluded !== null && (
                <span>Manpower included: {item.manpowerIncluded ? "Yes" : "No"}</span>
              )}
              {Number.isFinite(Number(item.transportIncludedKm)) &&
                Number(item.transportIncludedKm) > 0 && (
                  <span>Transport included: {adminStr(item.transportIncludedKm)} km</span>
                )}
              {Number.isFinite(Number(item.transportCharge)) &&
                Number(item.transportCharge) > 0 && (
                  <span>Transport charge: {formatInr(item.transportCharge)}</span>
                )}
              {item.rateCover && <span>Rate cover: {adminStr(item.rateCover)}</span>}
              {item.setupTime && <span>Setup: {adminStr(item.setupTime)}</span>}
              {item.strikeTime && <span>Strike: {adminStr(item.strikeTime)}</span>}
              {Array.isArray(item.stagesIncluded) && item.stagesIncluded.length > 0 && (
                <span>Stages: {item.stagesIncluded.map((s: unknown) => adminStr(s)).join(", ")}</span>
              )}
              {item.licenseRef && <span>Licence: {adminStr(item.licenseRef)}</span>}
              {item.notes && <span>Notes: {adminStr(item.notes)}</span>}
            </div>
            {photoUrl && (
              <a
                href={photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#e4bf72] hover:text-[#f2d593]"
              >
                View photo <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function AdminPartnersPage() {
  const [statusFilter, setStatusFilter] = useState("submitted");
  const [partners, setPartners] = useState<AdminPartner[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listTick, setListTick] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminPartnerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTick, setDetailTick] = useState(0);

  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const list = await listAdminPartners(statusFilter === "all" ? undefined : statusFilter);
      setPartners(list);
      setSelectedId((prev) => {
        if (prev && list.some((partner) => partner.partnerId === prev)) return prev;
        return list.length > 0 ? list[0].partnerId : null;
      });
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Could not load partners.");
      setPartners([]);
    } finally {
      setListLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList, listTick]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    getAdminPartner(selectedId)
      .then((result) => {
        if (!cancelled) setDetail(result);
      })
      .catch((error) => {
        if (!cancelled) {
          setDetailError(error instanceof Error ? error.message : "Could not load partner details.");
          setDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, detailTick]);

  const activeDetail =
    detail && selectedId && detail.partner.partnerId === selectedId ? detail : null;

  const selectPartner = (partnerId: string) => {
    setSelectedId(partnerId);
    setDetail(null);
    setActionError(null);
    setActionNote(null);
    setRejectOpen(false);
    setRejectReason("");
  };

  const changeFilter = (value: string) => {
    setStatusFilter(value);
    setActionError(null);
    setActionNote(null);
    setRejectOpen(false);
    setRejectReason("");
  };

  const refreshAll = () => {
    setListTick((tick) => tick + 1);
    setDetailTick((tick) => tick + 1);
  };

  const onApprove = async () => {
    if (!activeDetail || busy) return;
    const partner = activeDetail.partner;
    setBusy("approve");
    setActionError(null);
    setActionNote(null);
    try {
      const result = await approveAdminPartner(partner.partnerId);
      const nextPartner: AdminPartner = result.partner ?? {
        ...partner,
        status: "approved",
        approvalStatus: "approved",
        verified: true,
        rejectionReason: null,
      };
      setActionNote(
        result.alreadyApproved
          ? `${partnerDisplayName(partner)} is already approved.`
          : `Approved ${partnerDisplayName(partner)} and published to the catalog.`
      );
      setDetail((prev) => (prev ? { ...prev, partner: nextPartner } : prev));
      setRejectOpen(false);
      setRejectReason("");
      refreshAll();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not approve partner.");
    } finally {
      setBusy(null);
    }
  };

  const onReject = async () => {
    if (!activeDetail || busy) return;
    const partner = activeDetail.partner;
    const reason = rejectReason.trim();
    if (!reason) {
      setActionError("Enter a rejection reason before rejecting.");
      return;
    }
    setBusy("reject");
    setActionError(null);
    setActionNote(null);
    try {
      const result = await rejectAdminPartner(partner.partnerId, reason);
      const nextPartner: AdminPartner = result.partner ?? {
        ...partner,
        status: "rejected",
        approvalStatus: "rejected",
        verified: false,
        rejectionReason: reason,
      };
      setActionNote(`Rejected ${partnerDisplayName(partner)} with a reason.`);
      setDetail((prev) => (prev ? { ...prev, partner: nextPartner } : prev));
      setRejectOpen(false);
      setRejectReason("");
      refreshAll();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not reject partner.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">Partners</p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Partner approvals</h1>
          <p className={ADMIN_SUBTITLE}>
            Review submitted onboarding, GSTIN, documents, inventory and DigiLocker status. Approving
            publishes the partner to the live catalog; rejecting requires a reason.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setListTick((tick) => tick + 1)}
          disabled={listLoading}
          className={ADMIN_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => changeFilter(filter.value)}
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
          {listLoading ? "Loading…" : `${partners.length} partner${partners.length === 1 ? "" : "s"}`}
        </span>
      </div>

      {(actionError || actionNote) && (
        <div className="mt-4 space-y-2">
          {actionError && <ErrorBanner message={actionError} />}
          {actionNote && <NoticeBanner message={actionNote} />}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          <SectionTitle>Queue</SectionTitle>
          {listLoading && partners.length === 0 ? (
            <LoadingRow label="Loading partners…" />
          ) : listError ? (
            <div className="mt-3 space-y-3">
              <ErrorBanner message={listError} />
              <button
                type="button"
                onClick={() => setListTick((tick) => tick + 1)}
                className={ADMIN_BTN_SECONDARY}
              >
                Try again
              </button>
            </div>
          ) : partners.length === 0 ? (
            <div className="mt-3">
              <EmptyState>No partners in this status filter.</EmptyState>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {partners.map((partner) => {
                const active = partner.partnerId === selectedId;
                return (
                  <button
                    key={partner.partnerId}
                    type="button"
                    onClick={() => selectPartner(partner.partnerId)}
                    className={`w-full rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-[#c9a24f] bg-[#1c160e]"
                        : "border-[#2c251c] bg-[#120f0c] hover:border-[#6b5736]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-sm font-bold text-[#f7f0e2]">
                        {partnerDisplayName(partner)}
                      </p>
                      <StatusPill status={partner.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#e4bf72]">
                        {humanize(partner.partnerType)}
                      </span>
                      {partner.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#2b4a36] bg-[#12241a] px-2 py-0.5 text-[10px] font-semibold text-[#8fe3b3]">
                          <BadgeCheck className="h-3 w-3" /> Verified
                        </span>
                      )}
                      {partner.city && <span className="text-[11px] text-[#a99c88]">{partner.city}</span>}
                    </div>
                    <p className="mt-1.5 truncate text-[11px] text-[#9c8e79]">
                      {partner.email || partner.phonePrimary || "No contact"} ·{" "}
                      {partner.gstin ? `GSTIN ${partner.gstin}` : "No GSTIN"}
                    </p>
                    <p className="mt-1 text-[10px] text-[#7d705e]">
                      Updated {formatDateTime(partner.updatedAt || partner.createdAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          {!selectedId ? (
            <EmptyState>Select a partner from the queue to see details.</EmptyState>
          ) : detailError ? (
            <div className="space-y-3">
              <ErrorBanner message={detailError} />
              <button
                type="button"
                onClick={() => setDetailTick((tick) => tick + 1)}
                className={ADMIN_BTN_SECONDARY}
              >
                Try again
              </button>
            </div>
          ) : !activeDetail ? (
            <LoadingRow label="Loading partner details…" />
          ) : (
            <PartnerDetailPanel
              detail={activeDetail}
              busy={busy}
              rejectOpen={rejectOpen}
              rejectReason={rejectReason}
              onRejectReasonChange={setRejectReason}
              onToggleReject={() => {
                setRejectOpen((open) => !open);
                setActionError(null);
              }}
              onApprove={() => void onApprove()}
              onReject={() => void onReject()}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function PartnerDetailPanel({
  detail,
  busy,
  rejectOpen,
  rejectReason,
  onRejectReasonChange,
  onToggleReject,
  onApprove,
  onReject,
}: {
  detail: AdminPartnerDetail;
  busy: string | null;
  rejectOpen: boolean;
  rejectReason: string;
  onRejectReasonChange: (value: string) => void;
  onToggleReject: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const partner = detail.partner;
  const raw = partner.raw || {};
  const name = partnerDisplayName(partner);
  const canApprove = ["submitted", "under_review"].includes(partner.status);
  const canReject = partner.status !== "approved";
  const catalogDoc = detail.catalogDoc;
  const verificationDocTypes = [
    "id_proof",
    "gst_certificate",
    "trade_licence",
    "fssai",
    "psara",
    "dgca",
  ];
  const hasVerificationDoc = detail.documents.some((doc) => {
    const type = adminStr(doc.type).toLowerCase();
    const storage = adminStr(doc.storage).toLowerCase();
    const hasUrl = typeof doc.url === "string" && /^https?:\/\//i.test(doc.url);
    return verificationDocTypes.includes(type) && (storage !== "metadata_only" || hasUrl);
  });
  const digilockerVerified = partner.digilocker?.verified === true;
  const hasApprovalProof = hasVerificationDoc || digilockerVerified;
  const catalogRecordId =
    adminStr(catalogDoc?.vendorId) ||
    adminStr(catalogDoc?.venueId) ||
    adminStr(catalogDoc?.catalogDocId) ||
    adminStr(raw.catalogDocId);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
              {humanize(partner.partnerType)} onboarding
            </p>
            <h2 className="mt-1 break-words font-display text-2xl font-extrabold text-[#fbf5e8]">
              {name}
            </h2>
            <p className="mt-1 break-all text-[11px] text-[#8f8069]">Partner ID: {partner.partnerId}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={partner.status} />
            {partner.verified && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#2b4a36] bg-[#12241a] px-2.5 py-1 text-[10.5px] font-semibold text-[#8fe3b3]">
                <BadgeCheck className="h-3.5 w-3.5" /> Verified
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <InfoField label="Submitted">{formatDateTime(partner.submittedAt)}</InfoField>
          <InfoField label="Approved">{formatDateTime(partner.approvedAt)}</InfoField>
          <InfoField label="Rejected">{formatDateTime(partner.rejectedAt)}</InfoField>
        </div>

        {partner.rejectionReason && (
          <div className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-xs text-[#ffb4bc]">
            <span className="font-semibold">Rejection reason:</span> {partner.rejectionReason}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4">
        <SectionTitle>Decision</SectionTitle>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApprove}
            disabled={!canApprove || busy !== null}
            className={ADMIN_BTN_PRIMARY}
          >
            {busy === "approve" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            Approve partner
          </button>
          {canReject && (
            <button
              type="button"
              onClick={onToggleReject}
              disabled={busy !== null}
              className={ADMIN_BTN_DANGER}
            >
              <XCircle className="h-4 w-4" /> {rejectOpen ? "Close reject form" : "Reject…"}
            </button>
          )}
        </div>
        {!canApprove && partner.status !== "approved" && (
          <p className="mt-2 text-[11px] text-[#8f8069]">
            Only partners with status Submitted or Under review can be approved.
          </p>
        )}
        {partner.status === "approved" && (
          <p className="mt-2 text-[11px] text-[#8f8069]">
            Approved partners cannot be rejected through onboarding review. Suspend the public
            listing instead.
          </p>
        )}
        {canApprove && !hasApprovalProof && (
          <p className="mt-2 rounded-xl border border-[#5d4a27] bg-[#221a10] px-3 py-2 text-[11px] text-[#e6c27a]">
            No verification document (ID proof, GST certificate, trade licence, FSSAI, PSARA or
            DGCA) or DigiLocker verification is on file yet. Backend approval will fail until one
            is uploaded and visible. You can still open the documents below to check them.
          </p>
        )}
        {rejectOpen && canReject && (
          <div className="mt-3 space-y-2">
            <label className={ADMIN_LABEL} htmlFor="partner-reject-reason">
              Rejection reason
            </label>
            <textarea
              id="partner-reject-reason"
              value={rejectReason}
              onChange={(event) => onRejectReasonChange(event.target.value)}
              rows={3}
              placeholder="Explain what needs to be fixed (sent to the partner)."
              className={ADMIN_FIELD}
              disabled={busy !== null}
            />
            <button
              type="button"
              onClick={onReject}
              disabled={busy !== null || rejectReason.trim().length === 0}
              className={ADMIN_BTN_DANGER}
            >
              {busy === "reject" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Confirm rejection
            </button>
          </div>
        )}
      </div>

      <section>
        <SectionTitle>Business profile</SectionTitle>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <InfoField label="Business name">{adminText(partner.businessName)}</InfoField>
          <InfoField label="Display name">{adminText(partner.displayName)}</InfoField>
          <InfoField label="Owner name">{adminText(partner.ownerName)}</InfoField>
          <InfoField label="Partner type">{humanize(partner.partnerType)}</InfoField>
          <InfoField label="Email">{adminText(partner.email)}</InfoField>
          <InfoField label="Primary phone">{adminText(partner.phonePrimary)}</InfoField>
          <InfoField label="Secondary phone">
            {adminText(raw.phoneSecondary || raw.secondaryPhone)}
          </InfoField>
          <InfoField label="Backup phone">
            {adminText(raw.phoneBackup || raw.backupPhone)}
          </InfoField>
          <InfoField label="WhatsApp">{adminText(partner.whatsapp)}</InfoField>
          <InfoField label="Entity type">{humanize(raw.entityType)}</InfoField>
          <InfoField label="GSTIN">{adminText(partner.gstin)}</InfoField>
          <InfoField label="PAN">{adminText(raw.pan)}</InfoField>
          <InfoField label="CIN">{adminText(raw.cin)}</InfoField>
          <InfoField label="Website">
            {partner.website && /^https?:\/\//i.test(partner.website) ? (
              <a
                href={partner.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#e4bf72] hover:text-[#f2d593]"
              >
                <span className="break-all">{partner.website}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            ) : (
              adminText(partner.website)
            )}
          </InfoField>
          <InfoField label="City">{adminText(partner.city)}</InfoField>
          <InfoField label="State">{adminText(partner.state)}</InfoField>
          <InfoField label="Pincode">{adminText(raw.pincode)}</InfoField>
          <InfoField label="Years experience">{adminText(raw.yearsExperience)}</InfoField>
        </div>
        <div className="mt-2 grid gap-2">
          <InfoField label="Address">{adminText(raw.address)}</InfoField>
          <InfoField label="Categories">
            <Chips values={raw.categoryIds} />
          </InfoField>
          <InfoField label="Sub-categories">
            <Chips values={raw.subCategories} />
          </InfoField>
          <InfoField label="Keywords">
            <Chips values={raw.keywords} />
          </InfoField>
          <InfoField label="Event types">
            <Chips values={raw.eventTypes} />
          </InfoField>
          <InfoField label="Service cities">
            <Chips values={raw.serviceCities} />
          </InfoField>
          {raw.launchRegion && (
            <InfoField label="Launch region">{adminText(raw.launchRegion)}</InfoField>
          )}
          <InfoField label="Social links">
            <SocialLinks value={raw.socialLinks} />
          </InfoField>
          <InfoField label="Booking terms">{adminText(raw.bookingTerms)}</InfoField>
          <InfoField label="Cancellation policy">
            {adminText(raw.cancellationPolicy)}
          </InfoField>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-2">
          <SectionTitle>Documents</SectionTitle>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#9c8e79]">
            <FileText className="h-3.5 w-3.5" /> {detail.documents.length}
          </span>
        </div>
        <p className="mt-2 text-[11px] text-[#8f8069]">
          Open each document to check it manually (PDFs and images open in a new tab; other files
          download). DigiLocker is optional while manual verification is in use.
        </p>
        <div className="mt-3">
          <DocumentList documents={detail.documents} />
        </div>
      </section>

      <section>
        <SectionTitle>DigiLocker status</SectionTitle>
        <div className="mt-3">
          <DigiLockerPanel digilocker={partner.digilocker} />
        </div>
      </section>

      <section>
        <SectionTitle>Inventory</SectionTitle>
        <div className="mt-3">
          <InventoryList inventory={detail.inventory} />
        </div>
      </section>

      <section>
        <SectionTitle>Catalog record</SectionTitle>
        <div className="mt-3">
          {catalogDoc ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <InfoField label="Catalog record ID">{adminText(catalogRecordId)}</InfoField>
              <InfoField label="Catalog name">
                {adminText(
                  catalogDoc.name || catalogDoc.displayName || catalogDoc.businessName
                )}
              </InfoField>
              <InfoField label="Catalog status">
                <StatusPill status={catalogDoc.status || "unknown"} />
              </InfoField>
              <InfoField label="Approval status">
                <StatusPill status={catalogDoc.approvalStatus || "unknown"} />
              </InfoField>
              <InfoField label="Catalog verified">
                {catalogDoc.verified === true ? "Yes" : "No"}
              </InfoField>
              <InfoField label="Profile complete">
                {catalogDoc.profileComplete === true ? "Yes" : "No"}
              </InfoField>
              <InfoField label="Quality status">
                {humanize(catalogDoc.qualityStatus)}
              </InfoField>
              <InfoField label="Updated">{formatDateTime(catalogDoc.updatedAt)}</InfoField>
              <InfoField label="Published">{formatDateTime(catalogDoc.publishedAt)}</InfoField>
              {Array.isArray(catalogDoc.categoryIds) && (
                <div className="sm:col-span-2">
                  <InfoField label="Catalog categories">
                    <Chips values={catalogDoc.categoryIds} />
                  </InfoField>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-4 text-xs text-[#8f8069]">
              No catalog record yet. A published vendor or venue record is created when this partner
              is approved.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
