"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getPublicApiBase } from "@/lib/catalogApi";

const CONSENT_KEY = "eventalogy_analytics_consent";
const SESSION_KEY = "eventalogy_analytics_session";

declare global {
  interface Window {
    _paq?: unknown[][];
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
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

/**
 * Call GA4 through window.gtag so dataLayer receives an Arguments object
 * (gtag.js silently ignores plain JavaScript Arrays).
 */
function pushGtagFallback(...args: unknown[]) {
  window.dataLayer = window.dataLayer || [];
  (function (..._inner: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  })(...args);
}

function gtagEvent(...args: unknown[]) {
  try {
    if (typeof window.gtag === "function") {
      window.gtag(...args);
      return;
    }
    pushGtagFallback(...args);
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
 * Consent-gated analytics combining first-party backend telemetry,
 * self-hosted Matomo, and Google Analytics 4 (Consent Mode v2).
 * No pageview or click event is recorded until the visitor opts in.
 */
export default function AnalyticsProvider() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [consent, setConsent] = useState<"granted" | "denied" | null>(null);
  const [ready, setReady] = useState(false);
  const prevUrlRef = useRef<string>("");
  const lastTrackedPageRef = useRef<string>("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (saved === "granted" || saved === "denied") {
        setConsent(saved);
        if (saved === "granted") {
          matomo(["rememberConsentGiven"]);
          gtagEvent("consent", "update", { analytics_storage: "granted" });
        }
      }
    } catch {
      // ignore storage errors
    }
    setReady(true);
  }, []);

  // Page views on every route change once consent is granted.
  // Deferred one tick so Next.js finishes updating document.title first.
  useEffect(() => {
    if (consent !== "granted") return;
    const query = searchParams?.toString() || "";
    const page = query ? `${pathname}?${query}` : pathname || "/";
    if (lastTrackedPageRef.current === page) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastTrackedPageRef.current = page;
      const currentUrl = window.location.href;
      const currentTitle = document.title;

      sendAnalyticsEvent("page_view", page, {
        path: pathname || "/",
        query,
      });

      if (prevUrlRef.current && prevUrlRef.current !== currentUrl) {
        matomo(["setReferrerUrl", prevUrlRef.current]);
      }
      prevUrlRef.current = currentUrl;

      matomo(["setCustomUrl", currentUrl]);
      matomo(["setDocumentTitle", currentTitle]);
      matomo(["trackPageView"]);
      matomo(["enableLinkTracking"]);

      gtagEvent("event", "page_view", {
        page_title: currentTitle,
        page_location: currentUrl,
        page_path: page,
      });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pathname, searchParams, consent]);

  // Interaction tracking for buttons and links (no form field values).
  useEffect(() => {
    if (consent !== "granted") return;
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
      const eventName = custom || "ui_click";
      const page = pathname || "/";

      sendAnalyticsEvent(eventName, page, {
        label,
        tag: el.tagName.toLowerCase(),
        href: href.slice(0, 200),
      });

      matomo(["trackEvent", "UI", eventName, `${page} | ${label}`]);
      gtagEvent("event", eventName, {
        event_category: "UI",
        event_label: label,
        page_path: page,
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname, consent]);

  const choose = (value: "granted" | "denied") => {
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // ignore
    }
    if (value === "denied") {
      lastTrackedPageRef.current = "";
    }
    matomo([value === "granted" ? "rememberConsentGiven" : "forgetConsentGiven"]);
    gtagEvent("consent", "update", {
      analytics_storage: value === "granted" ? "granted" : "denied",
    });
    setConsent(value);
  };

  return (
    <>
      {ready && consent === null && (
        <div
          role="dialog"
          aria-label="Analytics consent"
          className="fixed inset-x-3 bottom-[76px] z-[100] mx-auto max-w-3xl rounded-2xl border border-[#E8E2D5] bg-white p-4 shadow-2xl md:bottom-3 md:flex md:items-center md:gap-4 md:px-5"
        >
          <p className="flex-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
            We use first-party analytics, self-hosted Matomo, and Google
            Analytics 4 to understand which pages help you plan. No ad
            trackers and no form data. You can decline and still use the site.{" "}
            <Link
              href="/privacy"
              className="font-semibold text-[#B8860B] hover:underline"
            >
              Privacy policy
            </Link>
          </p>
          <div className="mt-3 flex gap-2 md:mt-0 md:shrink-0">
            <button
              type="button"
              onClick={() => choose("denied")}
              className="flex-1 rounded-xl border border-[#E8E2D5] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#18181B] hover:border-[#B8860B] md:flex-none"
            >
              No thanks
            </button>
            <button
              type="button"
              onClick={() => choose("granted")}
              className="flex-1 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 md:flex-none"
            >
              Allow analytics
            </button>
          </div>
        </div>
      )}
    </>
  );
}
