"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, MessageSquare, RefreshCw } from "lucide-react";
import {
  listAdminAgentFeedback,
  type AdminAgentFeedbackRecord,
  type AdminAgentFeedbackSummary,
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
  SectionTitle,
  StatusPill,
  adminText,
  formatDateTime,
  humanize,
} from "@/components/admin/AdminUi";

const DEFAULT_SOURCES = ["qa", "integration", "verification", "plan_audit", "benchmark"];

function severityTone(severity: string): string {
  const s = severity.toLowerCase();
  if (s === "critical" || s === "high") {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (s === "medium") return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

function issueStatusTone(status: string): string {
  const s = status.toLowerCase();
  if (["resolved", "closed", "waived", "ignored", "done", "fixed", "completed", "cancelled", "skipped"].includes(s)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
}

function summaryText(summary: unknown): string {
  if (summary === undefined || summary === null || summary === "") return "—";
  if (typeof summary === "string") return summary;
  if (typeof summary === "number" || typeof summary === "boolean") return String(summary);
  try {
    return JSON.stringify(summary, null, 2);
  } catch {
    return String(summary);
  }
}

function FeedbackItems({
  title,
  items,
}: {
  title: string;
  items: AdminAgentFeedbackRecord["findings"];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
        {title} ({items.length})
      </p>
      <div className="mt-2 space-y-1.5">
        {items.map((item, index) => (
          <div
            key={`${item.code || item.title}-${index}`}
            className="rounded-xl border border-[#241e17] bg-[#120f0c] p-2.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${severityTone(
                  item.severity
                )}`}
              >
                {humanize(item.severity)}
              </span>
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${issueStatusTone(
                  item.status
                )}`}
              >
                {humanize(item.status)}
              </span>
              {item.code && (
                <code className="rounded bg-[#1c160e] px-1.5 py-0.5 text-[10px] text-[#e4bf72]">
                  {item.code}
                </code>
              )}
              {item.occurrences !== undefined && item.occurrences > 1 && (
                <span className="text-[10px] text-[#8f8069]">
                  {item.occurrences}× occurrences
                </span>
              )}
              {item.duplicateCount !== undefined && item.duplicateCount > 0 && (
                <span className="text-[10px] text-[#8f8069]">
                  {item.duplicateCount} duplicate{item.duplicateCount === 1 ? "" : "s"} merged
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#f1e4cc]">{item.title}</p>
            {typeof item.raw?.message === "string" && item.raw.message !== item.title && (
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#a99c88]">
                {item.raw.message}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminAgentFeedbackPage() {
  const [source, setSource] = useState("all");
  const [reportIdInput, setReportIdInput] = useState("");
  const [appliedReportId, setAppliedReportId] = useState("");

  const [records, setRecords] = useState<AdminAgentFeedbackRecord[]>([]);
  const [summary, setSummary] = useState<AdminAgentFeedbackSummary | null>(null);
  const [sources, setSources] = useState<string[]>(DEFAULT_SOURCES);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listAdminAgentFeedback({
        source: source === "all" ? undefined : source,
        reportId: appliedReportId || undefined,
        limit: 100,
      });
      setRecords(result.feedback);
      setSummary(result.summary);
      setCount(result.count);
      if (result.sources.length > 0) setSources(result.sources);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load agent feedback.");
      setRecords([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [source, appliedReportId]);

  useEffect(() => {
    void load();
  }, [load, tick]);

  const applyReportFilter = (event: React.FormEvent) => {
    event.preventDefault();
    setAppliedReportId(reportIdInput.trim());
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            Agent feedback
          </p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>Agent feedback memory</h1>
          <p className={ADMIN_SUBTITLE}>
            QA, integration, verification, plan-audit and benchmark reports written back by
            automation. Open issues are deduped by code across all reports; aggregate summary and
            every report are shown below.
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

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSource("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              source === "all"
                ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
            }`}
          >
            All sources
          </button>
          {sources.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSource(option)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                source === option
                  ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                  : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
              }`}
            >
              {humanize(option)}
            </button>
          ))}
        </div>
        <form
          onSubmit={applyReportFilter}
          className="flex w-full flex-wrap items-end gap-2 sm:ml-auto sm:w-auto"
        >
          <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
            <label className={ADMIN_LABEL} htmlFor="feedback-report-id">
              Report ID
            </label>
            <input
              id="feedback-report-id"
              value={reportIdInput}
              onChange={(event) => setReportIdInput(event.target.value)}
              placeholder="Filter by reportId"
              className={ADMIN_FIELD}
            />
          </div>
          <button type="submit" className={ADMIN_BTN_GHOST}>
            Apply
          </button>
          {appliedReportId && (
            <button
              type="button"
              onClick={() => {
                setReportIdInput("");
                setAppliedReportId("");
              }}
              className={ADMIN_BTN_GHOST}
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {error && (
        <div className="mt-4 space-y-3">
          <ErrorBanner message={error} />
          <button
            type="button"
            onClick={() => setTick((n) => n + 1)}
            className={ADMIN_BTN_GHOST}
          >
            Try again
          </button>
        </div>
      )}

      {loading && records.length === 0 ? (
        <LoadingRow label="Loading agent feedback…" />
      ) : (
        <>
          {summary && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3.5 py-3">
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                  Reports
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#f2d593]">
                  {summary.reportCount}
                </p>
                <p className="mt-0.5 text-[10px] text-[#8f8069]">
                  {count} returned{appliedReportId ? ` for ${appliedReportId}` : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3.5 py-3">
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                  Open issues
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#ffb4bc]">
                  {summary.openIssueCount}
                </p>
                <p className="mt-0.5 text-[10px] text-[#8f8069]">unique open findings/backlog</p>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3.5 py-3">
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                  Open occurrences
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#f2d593]">
                  {summary.totalOpenOccurrences}
                </p>
                <p className="mt-0.5 text-[10px] text-[#8f8069]">across all returned reports</p>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3.5 py-3">
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                  Top open issues
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#f2d593]">
                  {summary.topOpenIssues.length}
                </p>
                <p className="mt-0.5 text-[10px] text-[#8f8069]">grouped by code / title</p>
              </div>
            </div>
          )}

          {summary && summary.topOpenIssues.length > 0 && (
            <section className={`${ADMIN_CARD} mt-5 p-4 sm:p-5`}>
              <SectionTitle>Top open issues</SectionTitle>
              <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-extrabold text-[#fbf5e8]">
                <MessageSquare className="h-4 w-4 text-[#e4bf72]" /> Needs attention
              </h2>
              <div className="mt-3 space-y-2">
                {summary.topOpenIssues.map((issue, index) => (
                  <article
                    key={`${issue.code || issue.title}-${index}`}
                    className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {issue.code && (
                            <code className="rounded bg-[#1c160e] px-1.5 py-0.5 text-[10px] text-[#e4bf72]">
                              {issue.code}
                            </code>
                          )}
                          <StatusPill
                            status={issue.severity}
                            tone={severityTone(issue.severity)}
                          />
                          <StatusPill
                            status={issue.status}
                            tone={issueStatusTone(issue.status)}
                          />
                        </div>
                        <p className="mt-1.5 text-xs font-bold text-[#f1e4cc]">{issue.title}</p>
                      </div>
                      <div className="text-right text-[10px] text-[#8f8069]">
                        <p>
                          <span className="font-bold text-[#f2d593]">{issue.occurrences}</span>{" "}
                          occurrence{issue.occurrences === 1 ? "" : "s"}
                        </p>
                        <p>
                          <span className="font-bold text-[#f2d593]">{issue.reportCount}</span>{" "}
                          report{issue.reportCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <InfoField label="Sources">
                        {issue.sources.length > 0 ? issue.sources.join(", ") : "—"}
                      </InfoField>
                      <InfoField label="Reports">
                        {issue.reportIds.length > 0 ? issue.reportIds.join(", ") : "—"}
                      </InfoField>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className={`${ADMIN_CARD} mt-5 p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <SectionTitle>Reports</SectionTitle>
                <h2 className="mt-1 font-display text-xl font-extrabold text-[#fbf5e8]">
                  Feedback records
                </h2>
              </div>
              <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-3 py-1 text-[10px] text-[#9c8e79]">
                {records.length} record{records.length === 1 ? "" : "s"}
              </span>
            </div>

            {records.length === 0 && !loading && !error ? (
              <div className="mt-4">
                <EmptyState>
                  No agent feedback reports match these filters yet. QA/verification runs post
                  reports to <code className="text-[#c9bca2]">POST /api/agent-feedback</code>.
                </EmptyState>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {records.map((record) => (
                  <details
                    key={record.feedbackId || `${record.source}-${record.reportId}`}
                    className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5"
                  >
                    <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill status={record.source || "unknown"} />
                          <code className="break-all rounded bg-[#1c160e] px-1.5 py-0.5 text-[10px] text-[#e4bf72]">
                            {record.reportId || "—"}
                          </code>
                          <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                            {record.openIssueCount} open
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-[#8f8069]">
                          Generated {formatDateTime(record.generatedAt)} · recorded{" "}
                          {formatDateTime(record.recordedAt)}
                          {record.recordedBy ? ` · by ${record.recordedBy}` : ""}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#9c8e79]">
                        Details <ChevronDown className="h-3.5 w-3.5" />
                      </span>
                    </summary>

                    <div className="mt-3 space-y-3 border-t border-[#241e17] pt-3">
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        <InfoField label="Feedback ID">{adminText(record.feedbackId)}</InfoField>
                        <InfoField label="Findings">
                          {record.stats?.findingsInput !== undefined
                            ? `${record.stats.findingsDeduped ?? record.findings.length} of ${record.stats.findingsInput} after dedupe`
                            : record.findings.length}
                        </InfoField>
                        <InfoField label="Backlog">
                          {record.stats?.backlogInput !== undefined
                            ? `${record.stats.backlogDeduped ?? record.backlog.length} of ${record.stats.backlogInput} after dedupe`
                            : record.backlog.length}
                        </InfoField>
                        <InfoField label="Links">{record.links.length}</InfoField>
                      </div>

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                          Summary
                        </p>
                        <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5 font-sans text-[11px] leading-relaxed text-[#cdbfa9]">
                          {summaryText(record.summary)}
                        </pre>
                      </div>

                      <FeedbackItems title="Findings" items={record.findings} />
                      <FeedbackItems title="Backlog" items={record.backlog} />

                      {record.links.length > 0 && (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                            Links
                          </p>
                          <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5 font-sans text-[10.5px] text-[#a99c88]">
                            {summaryText(record.links)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
