"use client";

import { useState } from "react";
import { CloudSun, Loader2 } from "lucide-react";
import { errMessage, fetchWeatherForecast, type WeatherForecast } from "./eventToolsApi";
import {
  ET_BTN_PRIMARY,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtEmpty,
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

const FALLBACK_REASONS: Record<string, string> = {
  date_outside_live_forecast_range:
    "The chosen date is outside the live 16-day forecast window, so a seasonal estimate is shown.",
  geocode_failed: "City lookup failed (network or offline), so a seasonal estimate is shown.",
  city_not_found: "The city was not found by the lookup service, so a seasonal estimate is shown.",
  forecast_failed: "The live forecast service failed, so a seasonal estimate is shown.",
};

function riskTone(level: string): string {
  if (level === "high") return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  if (level === "medium") return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
}

export default function WeatherTool() {
  const [city, setCity] = useState("");
  const [date, setDate] = useState("");
  const [eventType, setEventType] = useState("wedding");
  const [openSky, setOpenSky] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!city.trim()) {
      setError("Enter a city to check the forecast.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchWeatherForecast({
        city: city.trim(),
        date: date || undefined,
        eventType,
        openSky,
      });
      setForecast(result);
    } catch (err) {
      setForecast(null);
      setError(errMessage(err, "Could not load the weather forecast."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolCard
      icon={<CloudSun className="h-4 w-4" />}
      title="Weather forecast"
      subtitle="Outdoor/indoor weather risk, tent advice and planning guidance for your event city and date. Planning aid only — verify conditions on site."
    >
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={ET_LABEL}>City</span>
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="e.g. Raipur"
            className={ET_FIELD}
            disabled={loading}
            maxLength={80}
          />
        </label>
        <label className="block">
          <span className={ET_LABEL}>Event date (optional)</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={ET_FIELD}
            disabled={loading}
          />
        </label>
        <label className="block">
          <span className={ET_LABEL}>Event type</span>
          <select
            value={eventType}
            onChange={(event) => setEventType(event.target.value)}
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
        <div className="flex flex-col justify-end gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#d8cab4]">
            <input
              type="checkbox"
              checked={openSky}
              onChange={(event) => setOpenSky(event.target.checked)}
              className="h-3.5 w-3.5 accent-[#d6b25e]"
              disabled={loading}
            />
            Open-air / outdoor event
          </label>
          <button type="submit" disabled={loading} className={ET_BTN_PRIMARY}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudSun className="h-3.5 w-3.5" />}
            Check forecast
          </button>
        </div>
      </form>
      <p className="mt-2 text-[10.5px] leading-relaxed text-[#7d705e]">
        Leave the date blank for today. Live Open-Meteo forecasts cover today through 15 days ahead
        (India time); older or later dates return a deterministic seasonal estimate.
      </p>

      {error && (
        <div className="mt-3">
          <EtNotice tone="error">{error}</EtNotice>
        </div>
      )}

      {!forecast && !error && !loading && (
        <div className="mt-4">
          <EtEmpty>
            Enter a city and date to see the forecast, risk level and planning advice.
          </EtEmpty>
        </div>
      )}

      {forecast && (
        <div className="mt-4 space-y-3">
          {!forecast.live && (
            <EtNotice tone="warning">
              <span className="font-semibold">Seasonal fallback estimate — not a live forecast.</span>{" "}
              {FALLBACK_REASONS[forecast.fallbackReason || ""] ||
                "A live forecast was not available for this date/city."}
              {forecast.fallbackReason ? (
                <span className="text-[#9c8e79]"> ({forecast.fallbackReason})</span>
              ) : null}
            </EtNotice>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <EtBadge tone={forecast.live ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]" : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"}>
              {forecast.live ? "Live forecast" : "Seasonal estimate"}
            </EtBadge>
            <EtBadge tone={riskTone(forecast.risk.level)}>
              {humanize(forecast.risk.level)} risk
            </EtBadge>
            <span className="text-[11px] text-[#b8aa93]">
              {forecast.resolvedCity || forecast.city}
              {forecast.resolvedCity && forecast.resolvedCity.toLowerCase() !== forecast.city.toLowerCase()
                ? ` (asked: ${forecast.city})`
                : ""}{" "}
              · {fmtDate(forecast.date)} · {humanize(forecast.eventType)} ·{" "}
              {forecast.openSky ? "Outdoor" : "Indoor"}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Temperature</p>
              <p className="mt-1 text-sm font-extrabold text-[#f2d593]">
                {forecast.daily.tempMinC}°C – {forecast.daily.tempMaxC}°C
              </p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Rain chance</p>
              <p className="mt-1 text-sm font-extrabold text-[#f2d593]">
                {forecast.daily.precipitationProbability}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Wind</p>
              <p className="mt-1 text-sm font-extrabold text-[#f2d593]">
                {forecast.daily.windSpeedKph} km/h
              </p>
            </div>
            <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] px-3 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">Conditions</p>
              <p className="mt-1 text-sm font-extrabold text-[#f2d593]">
                {forecast.daily.weatherDescription}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Risk summary
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#d8cab4]">{forecast.risk.summary}</p>
            {forecast.risk.factors.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] text-[#b8aa93]">
                {forecast.risk.factors.map((factor, index) => (
                  <li key={`${factor.type}-${index}`} className="flex flex-wrap items-center gap-2">
                    <EtBadge tone={riskTone(factor.level)}>
                      {humanize(factor.type)} · {humanize(factor.level)}
                    </EtBadge>
                    <span>{factor.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Planning advice
            </p>
            <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-[#cdbfa9]">
              {(forecast.planningAdvice && forecast.planningAdvice.length > 0
                ? forecast.planningAdvice
                : [
                    forecast.advice?.tent,
                    forecast.advice?.rainBackup,
                    forecast.advice?.wind,
                    forecast.advice?.heat,
                    forecast.advice?.cold,
                    ...(forecast.advice?.general || []),
                  ].filter(Boolean) as string[]
              ).map((line, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2 text-[10px] text-[#8f8069]">
            <span className="rounded-full border border-[#2c251c] bg-[#120f0c] px-2.5 py-1">
              Source: {forecast.source}
            </span>
            <span className="rounded-full border border-[#2c251c] bg-[#120f0c] px-2.5 py-1">
              Live window: {fmtDate(forecast.forecastRange?.startDate)} – {fmtDate(forecast.forecastRange?.endDate)}
            </span>
            {forecast.coordinates && (
              <span className="rounded-full border border-[#2c251c] bg-[#120f0c] px-2.5 py-1">
                Coordinates: {forecast.coordinates.latitude?.toFixed(2)}, {forecast.coordinates.longitude?.toFixed(2)} ({forecast.coordinates.source})
              </span>
            )}
            {forecast.fromCache && (
              <span className="rounded-full border border-[#2c251c] bg-[#120f0c] px-2.5 py-1">
                Served from cache
              </span>
            )}
          </div>

          <EtNotice>{forecast.disclaimer}</EtNotice>
        </div>
      )}
    </ToolCard>
  );
}
