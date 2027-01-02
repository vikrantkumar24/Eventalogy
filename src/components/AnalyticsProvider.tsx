"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getPublicApiBase } from "@/lib/catalogApi";

const CONSENT_KEY = "eventalogy_analytics_consent";
const PRIVACY_CONSENT_KEY = "eventalogy_privacy_consent_v1";
const SESSION_KEY = "eventalogy_analytics_session";

export interface PrivacyConsentState {
  essentialCookies: true;
  privacyAccepted: boolean;
  analytics: "granted" | "denied";
  updatedAt: string;
}

declare global {
  interface Window {
    _paq?: unknown[][];
    dataLayer?: unknown[];
  }
}

function injectAnalyticsScripts() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  try {
    // Load GA4 strictly after consent is granted
    if (!document.getElementById("eventalogy-ga4-script")) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(["js", new Date()]);
      window.dataLayer.push(["consent", "default", { analytics_storage: "granted" }]);
      window.dataLayer.push(["config", "G-1S2VP9J9WY"]);
      const ga = document.createElement("script");
      ga.id = "eventalogy-ga4-script";
      ga.async = true;
      ga.src = "https://www.googletagmanager.com/gtag/js?id=G-1S2VP9J9WY";
      document.head.appendChild(ga);
    }
    // Load Matomo strictly after consent is granted
    if (!document.getElementById("eventalogy-matomo-script")) {
      window._paq = window._paq || [];
      window._paq.push(["rememberConsentGiven"]);
      window._paq.push(["enableLinkTracking"]);
      window._paq.push(["setTrackerUrl", "https://analytics.eventalogy.com/matomo.php"]);
      window._paq.push(["setSiteId", "1"]);
      const mt = document.createElement("script");
      mt.id = "eventalogy-matomo-script";
      mt.async = true;
      mt.src = "https://analytics.eventalogy.com/matomo.js";
      document.head.appendChild(mt);
    }
  } catch {
    // Analytics must never break the page.
  }
}

function matomo(args: unknown[]) {
  try {
    window._paq = window._paq || [];
    window._paq.push(args);
  } catch {
    // Analytics must never break the page.
  }
}

function gtagEvent(...args: unknown[]) {
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(args);
  } catch {
    // Analytics must never break the page.
  }
}

function getSessionId(): string {
  try {
    let sid = window.localStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function sendAnalyticsEvent(
  name: string,
  page: string,
  properties: Record<string, string | number | boolean> = {}
) {
  if (!hasAnalyticsConsent()) return;
  try {
    fetch(`${getPublicApiBase()}/api/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        name,
        surface: "website",
        page,
        sessionId: getSessionId(),
        properties,
      }),
    }).catch(() => {});
  } catch {
    // Analytics must never break the page.
  }
}

/**
 * First-party analytics with a consent banner. No event is sent until the
 * visitor accepts analytics. Events go to our own backend only.
 */
export default function AnalyticsProvider() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isStudio3d =
    pathname === "/studio/3d" ||
    pathname?.startsWith("/studio/3d/") ||
    pathname === "/studio-app" ||
    pathname?.startsWith("/studio-app/");
  const [consent, setConsent] = useState<"granted" | "denied" | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [analyticsDraft, setAnalyticsDraft] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const savedV1 = window.localStorage.getItem(PRIVACY_CONSENT_KEY);
      if (savedV1) {
        const parsed = JSON.parse(savedV1) as Partial<PrivacyConsentState>;
        if (parsed.analytics === "granted" || parsed.analytics === "denied") {
          setConsent(parsed.analytics);
          setAnalyticsDraft(parsed.analytics === "granted");
          if (parsed.analytics === "granted") {
            matomo(["rememberConsentGiven"]);
            gtagEvent("consent", "update", { analytics_storage: "granted" });
          }
          setReady(true);
          return;
        }
      }
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (saved === "granted" || saved === "denied") {
        setConsent(saved);
        setAnalyticsDraft(saved === "granted");
        if (saved === "granted") {
          matomo(["rememberConsentGiven"]);
          gtagEvent("consent", "update", { analytics_storage: "granted" });
        }
      }
    } catch {
      // ignore storage errors
    }
    setReady(true);
    const onOpenConsent = () => {
      setShowPrefs(true);
      setConsent(null);
    };
    window.addEventListener("eventalogy:open-consent", onOpenConsent);
    return () => window.removeEventListener("eventalogy:open-consent", onOpenConsent);
  }, []);

  // Page views on every route change once consent is granted.
  useEffect(() => {
    if (isStudio3d || consent !== "granted") return;
    injectAnalyticsScripts();
    const page = searchParams?.toString()
      ? `${pathname}?${searchParams.toString()}`
      : pathname || "/";
    sendAnalyticsEvent("page_view", page, {
      path: pathname || "/",
      query: searchParams?.toString() || "",
    });
    try {
      matomo(["setCustomUrl", window.location.href]);
      matomo(["setDocumentTitle", document.title]);
      matomo(["trackPageView"]);
      gtagEvent("event", "page_view", {
        page_title: document.title,
        page_location: window.location.href,
        page_path: page,
      });
    } catch {
      // ignore
    }
  }, [pathname, searchParams, consent, isStudio3d]);

  // Interaction tracking for buttons and links (no form field values).
  useEffect(() => {
    if (isStudio3d || consent !== "granted") return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest("button, a") as HTMLElement | null;
      if (!el) return;
      const custom = el.getAttribute("data-analytics");
      const label = (
        custom ||
        el.getAttribute("aria-label") ||
        el.textContent ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      if (!label) return;
      const href = el.getAttribute("href") || "";
      sendAnalyticsEvent(custom || "ui_click", pathname || "/", {
        label,
        tag: el.tagName.toLowerCase(),
        href: href.slice(0, 200),
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname, consent, isStudio3d]);

  const choose = (value: "granted" | "denied") => {
    try {
      const record: PrivacyConsentState = {
        essentialCookies: true,
        privacyAccepted: true,
        analytics: value,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(PRIVACY_CONSENT_KEY, JSON.stringify(record));
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // ignore
    }
    if (value === "granted") {
      injectAnalyticsScripts();
    }
    matomo([value === "granted" ? "rememberConsentGiven" : "forgetConsentGiven"]);
    gtagEvent("consent", "update", {
      analytics_storage: value === "granted" ? "granted" : "denied",
    });
    setShowPrefs(false);
    setConsent(value);
  };

  if (isStudio3d) return null;

  return (
    <>
      {ready && consent === null && (
        <div
          role="dialog"
          aria-label="Cookies, privacy and analytics consent"
          className="fixed inset-x-3 bottom-[76px] z-[100] mx-auto max-w-3xl rounded-2xl border border-[#E8E2D5] bg-white p-4 shadow-2xl md:bottom-4 sm:px-5 sm:py-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="flex-1 space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#996515]">
                Cookies · Privacy · Analytics
              </p>
              <p className="text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                We use essential cookies to keep your session and shortlist working, plus
                optional analytics (Google Analytics 4 and our self-hosted Matomo) to improve
                Eventalogy. No ad trackers or form data are collected. Review our{" "}
                <Link href="/privacy" className="font-semibold text-[#B8860B] hover:underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" className="font-semibold text-[#B8860B] hover:underline">
                  Terms
                </Link>
                .
              </p>
            </div>
            <div className="flex flex-wrap gap-2 sm:shrink-0 sm:items-center">
              <button
                type="button"
                onClick={() => setShowPrefs((prev) => !prev)}
                className="rounded-xl border border-[#E8E2D5] bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-[#B8860B] hover:text-[#18181B]"
              >
                {showPrefs ? "Hide" : "Manage"}
              </button>
              <button
                type="button"
                onClick={() => choose("denied")}
                className="rounded-xl border border-[#E8E2D5] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#18181B] hover:border-[#B8860B]"
              >
                Essential only
              </button>
              <button
                type="button"
                onClick={() => choose("granted")}
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Accept all
              </button>
            </div>
          </div>

          {showPrefs && (
            <div className="mt-3 grid gap-2.5 border-t border-[#E8E2D5] pt-3 sm:grid-cols-2">
              <div className="flex items-start justify-between gap-3 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-[#18181B]">Essential cookies</p>
                  <p className="text-[11px] text-slate-500">
                    Required for sign-in, security &amp; shortlist.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  Always on
                </span>
              </div>
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-[#18181B]">Optional analytics (GA4 &amp; Matomo)</p>
                  <p className="text-[11px] text-slate-500">
                    Page views and clicks only after you allow it. No ad trackers.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsDraft}
                  onChange={(e) => setAnalyticsDraft(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#996515]"
                />
              </label>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => choose(analyticsDraft ? "granted" : "denied")}
                  className="rounded-xl bg-[#996515] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#7f5310]"
                >
                  Save preferences
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
