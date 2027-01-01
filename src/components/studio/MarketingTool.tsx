"use client";

import { useEffect, useState } from "react";
import { BarChart3, Loader2, Megaphone, Sparkles } from "lucide-react";
import {
  errMessage,
  fetchMarketingAnalyticsSummary,
  fetchMarketingContentPlan,
  type EventOption,
  type MarketingAnalyticsSummary,
  type MarketingContentPlan,
} from "./eventToolsApi";
import {
  CopyButton,
  ET_BTN_GHOST,
  ET_BTN_PRIMARY,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtLoading,
  EtNotice,
  ToolCard,
  fmtDateTime,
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

function normalizeEventType(raw?: string): string {
  const s = (raw || "").toLowerCase();
  if (!s) return "wedding";
  if (EVENT_TYPES.includes(s)) return s;
  if (s.includes("corporate") || s.includes("conference")) return "corporate";
  if (s.includes("wedding") || s.includes("shaadi")) return "wedding";
  if (s.includes("birthday") || s.includes("party")) return "birthday";
  return "other";
}

export default function MarketingTool({
  token,
  role,
  eventId,
  eventOption,
}: {
  token: string | null;
  role: string;
  eventId: string;
  eventOption: EventOption | null;
}) {
  const [eventType, setEventType] = useState("wedding");
  const [city, setCity] = useState("");
  const [services, setServices] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<MarketingContentPlan | null>(null);

  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<MarketingAnalyticsSummary | null>(null);

  useEffect(() => {
    if (eventOption) {
      setEventType(normalizeEventType(eventOption.eventType));
      if (eventOption.eventDate) {
        setEventDate(String(eventOption.eventDate).slice(0, 10));
      }
    }
  }, [eventOption]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchMarketingContentPlan({
        eventType,
        city: city.trim() || undefined,
        services: services.trim() || undefined,
      });
      setPlan(result);
    } catch (err) {
      setPlan(null);
      setError(errMessage(err, "Could not build the marketing content plan."));
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async () => {
    if (!token || analyticsLoading) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const summary = await fetchMarketingAnalyticsSummary(token);
      setAnalytics(summary);
    } catch (err) {
      setAnalytics(null);
      setAnalyticsError(errMessage(err, "Could not load the analytics summary."));
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const isAdmin = role === "admin";

  return (
    <ToolCard
      icon={<Megaphone className="h-4 w-4" />}
      title="Marketing content plan"
      subtitle="Deterministic post ideas, captions, SEO keywords, CTAs and competitor angles for an event type and city. No paid ads, LLMs or external network calls are made."
    >
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={ET_LABEL}>Event type</span>
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className={ET_FIELD}
            disabled={loading}
          >
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type} className="bg-[#15110d]">
                {humanize(type)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={ET_LABEL}>City (optional)</span>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Raipur"
            className={ET_FIELD}
            disabled={loading}
          />
        </label>
        <label className="block">
          <span className={ET_LABEL}>Services (comma separated)</span>
          <input
            value={services}
            onChange={(e) => setServices(e.target.value)}
            placeholder="catering,decor,photography"
            className={ET_FIELD}
            disabled={loading}
          />
        </label>
        <label className="block">
          <span className={ET_LABEL}>Event date (context only)</span>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className={ET_FIELD}
            disabled={loading}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" disabled={loading} className={ET_BTN_PRIMARY}>
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Build content plan
          </button>
          {eventId.trim() && (
            <EtBadge tone="border-[#3a3024] bg-[#17120e] text-[#c9bca6]">
              Event: {eventId.trim()}
              {eventOption?.title ? ` · ${eventOption.title}` : ""}
            </EtBadge>
          )}
          <span className="text-[10px] text-[#7d705e]">
            The backend plan uses event type, city and services (max 10). Event date is shown for
            context and not sent.
          </span>
        </div>
      </form>

      {error && (
        <div className="mt-3">
          <EtNotice tone="error">{error}</EtNotice>
        </div>
      )}

      {plan && (
        <div className="mt-4 space-y-3">
          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <EtBadge tone="border-[#5d4a27] bg-[#221a10] text-[#e6c27a]">
                {plan.displayEventType} · {plan.city}
              </EtBadge>
              {plan.services.map((service) => (
                <span key={service} className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[10px] text-[#b8aa93]">
                  {service}
                </span>
              ))}
              <span className="ml-auto text-[9.5px] text-[#6f6454]">{plan.planVersion}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#d8cab4]">{plan.positioning}</p>
            {plan.contentPillars.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {plan.contentPillars.map((pillar, index) => (
                  <span key={index} className="rounded-full border border-[#44371f] bg-[#1c160e] px-2.5 py-1 text-[10px] font-semibold text-[#e4bf72]">
                    {pillar}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Post ideas ({plan.postIdeas.length})
            </p>
            <div className="mt-2 grid gap-2.5 lg:grid-cols-2">
              {plan.postIdeas.map((post) => (
                <article key={post.id} className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#b7a583]">
                        {post.format}
                      </p>
                      <h3 className="mt-0.5 text-xs font-bold text-[#f1e4cc]">{post.title}</h3>
                    </div>
                    <CopyButton text={post.caption} label="Copy caption" />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#a99c88]">{post.idea}</p>
                  <p className="mt-2 rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5 text-[11px] leading-relaxed text-[#d8cab4]">
                    {post.caption}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {post.hashtags.map((tag, index) => (
                      <span key={index} className="rounded-full border border-[#2c251c] px-2 py-0.5 text-[9.5px] text-[#b8aa93]">
                        {tag.startsWith("#") ? tag : `#${tag}`}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[10.5px] font-semibold text-[#e6c27a]">CTA: {post.cta}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Ready captions ({plan.captions.length})
              </p>
              <div className="mt-2 space-y-2">
                {plan.captions.map((caption, index) => (
                  <div key={index} className="flex items-start justify-between gap-2 rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                    <p className="text-[11px] leading-relaxed text-[#cdbfa9]">{caption}</p>
                    <CopyButton text={caption} label="Copy" />
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  SEO keywords &amp; hashtags
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {plan.seoKeywords.map((keyword, index) => (
                    <span key={index} className="rounded-full border border-[#2c251c] bg-[#0f0c09] px-2 py-0.5 text-[10px] text-[#cdbfa9]">
                      {keyword}
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {plan.hashtags.map((tag, index) => (
                    <span key={index} className="rounded-full border border-[#44371f] bg-[#1c160e] px-2 py-0.5 text-[10px] text-[#e4bf72]">
                      {tag.startsWith("#") ? tag : `#${tag}`}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                  Channels, CTAs &amp; competitor angles
                </p>
                <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-[#cdbfa9]">
                  <p><span className="font-semibold text-[#f1e4cc]">Channels:</span> {plan.channels.join(", ")}</p>
                  <ul className="space-y-1">
                    {plan.ctas.map((cta, index) => (
                      <li key={index}>• {cta}</li>
                    ))}
                  </ul>
                  <ul className="space-y-1">
                    {plan.competitorAngles.map((angle, index) => (
                      <li key={index}>• {angle}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {plan.disclaimer && <EtNotice>{plan.disclaimer}</EtNotice>}
        </div>
      )}

      {!plan && !loading && !error && (
        <p className="mt-3 text-[11px] text-[#7d705e]">
          Choose an event type, city and optional services, then build the plan. Output is stable for
          the same inputs.
        </p>
      )}

      <div className="mt-5 border-t border-[#241e17] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#d6b25e]" />
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Analytics summary (admin)
            </p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={analyticsLoading}
              className={ET_BTN_GHOST}
            >
              {analyticsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BarChart3 className="h-3.5 w-3.5" />
              )}
              Load analytics summary
            </button>
          ) : (
            <span className="text-[10.5px] text-[#8f8069]">
              Admin account required — aggregate counts only.
            </span>
          )}
        </div>
        {analyticsError && (
          <div className="mt-3">
            <EtNotice tone="error">{analyticsError}</EtNotice>
          </div>
        )}
        {analyticsLoading && !analytics && <EtLoading label="Loading analytics summary…" />}
        {analytics && (
          <div className="mt-3 space-y-3">
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(analytics.counts).map(([key, value]) => (
                <div key={key} className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">
                    {humanize(key)}
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#f2d593]">
                    {typeof value === "number" ? value.toLocaleString("en-IN") : String(value)}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Funnel &amp; conversion
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(analytics.conversion).map(([key, value]) => (
                  <div key={key} className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                    <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">{humanize(key)}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                      {value === null || value === undefined
                        ? "—"
                        : key.endsWith("Percent")
                          ? `${value}%`
                          : key.includes("Per100")
                            ? `${value} / 100`
                            : String(value)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analytics.funnel.map((step, index) => (
                  <span key={`${step.stage}-${index}`} className="rounded-full border border-[#3b3123] bg-[#17120e] px-2.5 py-1 text-[10px] text-[#cdbfa9]">
                    {humanize(step.label || step.stage)}: {step.count}
                  </span>
                ))}
              </div>
              <ul className="mt-2 space-y-1 text-[10.5px] leading-relaxed text-[#a99c88]">
                {analytics.funnelNotes.map((note, index) => (
                  <li key={index}>• {note}</li>
                ))}
              </ul>
            </div>
            {(analytics.countErrors?.length || 0) > 0 && (
              <EtNotice tone="warning">
                Some collections could not be counted: {analytics.countErrors?.join(", ")}
              </EtNotice>
            )}
            <p className="text-[10px] text-[#7d705e]">
              {analytics.dataPolicy}
              {analytics.generatedAt ? ` Generated ${fmtDateTime(analytics.generatedAt)}.` : ""}
            </p>
          </div>
        )}
      </div>
    </ToolCard>
  );
}
