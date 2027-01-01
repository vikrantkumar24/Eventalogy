"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  listAdminOutbox,
  type AdminOutboxRecord,
  type OutboxChannels,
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
  outboxTone,
} from "@/components/admin/AdminUi";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "queued", label: "Queued" },
  { value: "sent", label: "Sent" },
  { value: "skipped", label: "Skipped" },
  { value: "failed", label: "Failed" },
];

function ChannelIcon({ channel }: { channel: string }) {
  if (channel === "whatsapp") return <MessageCircle className="h-4 w-4" />;
  if (channel === "email") return <Mail className="h-4 w-4" />;
  return <Send className="h-4 w-4" />;
}

function ConfiguredBadge({ value }: { value: unknown }) {
  if (value === true) {
    return (
      <span className="rounded-full border border-[#2b4a36] bg-[#12241a] px-2.5 py-0.5 text-[10px] font-semibold text-[#8fe3b3]">
        Configured
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="rounded-full border border-[#6b2d34] bg-[#2a1317] px-2.5 py-0.5 text-[10px] font-semibold text-[#ffb4bc]">
        Not configured
      </span>
    );
  }
  return (
    <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-0.5 text-[10px] font-semibold text-[#9c8e79]">
      Unknown
    </span>
  );
}

export default function AdminOutboxPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [workOrderInput, setWorkOrderInput] = useState("");
  const [appliedWorkOrderId, setAppliedWorkOrderId] = useState("");
  const [outbox, setOutbox] = useState<AdminOutboxRecord[]>([]);
  const [channels, setChannels] = useState<OutboxChannels | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const loadOutbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listAdminOutbox({
        status: statusFilter === "all" ? undefined : statusFilter,
        workOrderId: appliedWorkOrderId || undefined,
      });
      setOutbox(result.outbox);
      setChannels(result.channels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the notification outbox.");
      setOutbox([]);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [statusFilter, appliedWorkOrderId]);

  useEffect(() => {
    void loadOutbox();
  }, [loadOutbox, tick]);

  const applyWorkOrderFilter = (event: React.FormEvent) => {
    event.preventDefault();
    const next = workOrderInput.trim();
    if (next === appliedWorkOrderId) {
      setTick((value) => value + 1);
    } else {
      setAppliedWorkOrderId(next);
    }
  };

  const clearWorkOrderFilter = () => {
    setWorkOrderInput("");
    if (appliedWorkOrderId) setAppliedWorkOrderId("");
    else setTick((value) => value + 1);
  };

  const channelCards = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      data: channels?.whatsapp,
      note: "Work-order notifications use the WhatsApp Cloud API when configured.",
    },
    {
      key: "email",
      label: "Email",
      data: channels?.email,
      note: channels?.email?.from
        ? `Sender: ${channels.email.from}`
        : "Email uses Resend when RESEND_API_KEY is configured.",
    },
    {
      key: "sms",
      label: "SMS",
      data: channels?.sms,
      note: channels?.sms?.note || "SMS is intentionally disabled for now.",
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">Outbox</p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Notification outbox</h1>
          <p className={ADMIN_SUBTITLE}>
            Every WhatsApp and email attempt is recorded with sent, skipped or failed status and the
            reason — so missing provider configuration is easy to spot.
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

      <section className={`${ADMIN_CARD} mt-5 p-4 sm:p-5`}>
        <SectionTitle>Channel configuration</SectionTitle>
        {!loaded && !channels ? (
          <LoadingRow label="Loading channel configuration…" />
        ) : !channels ? (
          <p className="mt-3 text-xs text-[#8f8069]">
            Channel configuration was not returned by the backend.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {channelCards.map((channel) => (
              <div key={channel.key} className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                      <ChannelIcon channel={channel.key} />
                    </span>
                    <p className="text-sm font-bold text-[#f1e4cc]">{channel.label}</p>
                  </div>
                  <ConfiguredBadge value={channel.data?.configured} />
                </div>
                <p className="mt-2 text-[11px] text-[#a99c88]">
                  Enabled:{" "}
                  <span className="font-semibold text-[#e8dcc8]">
                    {channel.data?.enabled === true
                      ? "Yes"
                      : channel.data?.enabled === false
                        ? "No"
                        : "Unknown"}
                  </span>
                </p>
                <p className="mt-1 break-words text-[10.5px] leading-relaxed text-[#8f8069]">
                  {channel.note}
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8f8069]">
          Skipped entries with reasons like <span className="text-[#e6c27a]">whatsapp_not_configured</span>{" "}
          or <span className="text-[#e6c27a]">email_not_configured</span> mean the provider keys are
          missing on the API server. Failed entries mean the provider rejected the send.
        </p>
      </section>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                onClick={() => setStatusFilter(filter.value)}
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
        </div>

        <form onSubmit={applyWorkOrderFilter} className="flex w-full flex-wrap items-end gap-2 sm:ml-auto sm:w-auto">
          <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
            <label className={ADMIN_LABEL} htmlFor="outbox-work-order">
              Work order ID
            </label>
            <input
              id="outbox-work-order"
              type="text"
              value={workOrderInput}
              onChange={(event) => setWorkOrderInput(event.target.value)}
              placeholder="Filter by workOrderId"
              className={ADMIN_FIELD}
            />
          </div>
          <button type="submit" className={ADMIN_BTN_PRIMARY}>
            Apply
          </button>
          {appliedWorkOrderId && (
            <button type="button" onClick={clearWorkOrderFilter} className={ADMIN_BTN_GHOST}>
              Clear
            </button>
          )}
        </form>
      </div>

      {appliedWorkOrderId && (
        <div className="mt-3">
          <NoticeBanner
            tone="info"
            message={`Filtering outbox for work order ${appliedWorkOrderId}.`}
          />
        </div>
      )}

      {error && (
        <div className="mt-4 space-y-3">
          <ErrorBanner message={error} />
          <button type="button" onClick={() => setTick((value) => value + 1)} className={ADMIN_BTN_GHOST}>
            Try again
          </button>
        </div>
      )}

      <div className="mt-4">
        {loading && outbox.length === 0 ? (
          <LoadingRow label="Loading outbox…" />
        ) : outbox.length === 0 && !error ? (
          <EmptyState>
            No outbox entries match these filters. Send a draft work order or clear the filters.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {outbox.map((record, index) => (
              <article
                key={record.outboxId || index}
                className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                      <ChannelIcon channel={record.channel} />
                    </span>
                    <div className="min-w-0">
                      <p className="break-all text-xs font-bold text-[#f1e4cc]">
                        {humanize(record.channel)} → {adminText(record.to, "No recipient")}
                      </p>
                      <p className="break-all text-[10.5px] text-[#8f8069]">
                        {record.outboxId}
                      </p>
                    </div>
                  </div>
                  <StatusPill status={record.status} tone={outboxTone(record.status)} />
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <InfoField label="Recipient">{adminText(record.recipientName)}</InfoField>
                  <InfoField label="Work order">{adminText(record.workOrderId)}</InfoField>
                  <InfoField label="Provider">{adminText(record.provider)}</InfoField>
                  <InfoField label="Created">{formatDateTime(record.createdAt)}</InfoField>
                  {record.changeId && <InfoField label="Change">{adminText(record.changeId)}</InfoField>}
                  {record.sentAt && <InfoField label="Sent at">{formatDateTime(record.sentAt)}</InfoField>}
                </div>

                {record.reason && (
                  <div
                    className={`mt-2 rounded-xl border px-3 py-2 text-[11px] ${
                      record.status === "failed"
                        ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
                        : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                    }`}
                  >
                    <span className="font-semibold">Reason:</span> {humanize(record.reason)}{" "}
                    <span className="text-[#9c8e79]">({record.reason})</span>
                  </div>
                )}

                {(record.subject || record.body) && (
                  <details className="mt-3 rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                    <summary className="cursor-pointer text-[11px] font-semibold text-[#c9bca2]">
                      {record.subject ? `Message: ${adminText(record.subject)}` : "Message preview"}
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-[#b8aa93]">
                      {adminText(record.body, "No message body stored.")}
                    </pre>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
