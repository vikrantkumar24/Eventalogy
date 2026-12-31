"use client";

import { useEffect, useState } from "react";

export const STUDIO_BASE_PATH = "/studio-app";

/** Internal base path when testing directly on localhost (/studio-app); empty on the studio host. */
export function studioBase(): string {
  if (typeof window === "undefined") return "";
  const pathname = window.location.pathname || "";
  return pathname === STUDIO_BASE_PATH || pathname.startsWith(`${STUDIO_BASE_PATH}/`)
    ? STUDIO_BASE_PATH
    : "";
}

export function cleanStudioPath(pathname: string): string {
  if (pathname === STUDIO_BASE_PATH) return "/";
  if (pathname.startsWith(`${STUDIO_BASE_PATH}/`)) {
    return pathname.slice(STUDIO_BASE_PATH.length) || "/";
  }
  return pathname || "/";
}

export function joinStudioPath(path: string, base: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (!base) return clean;
  if (clean === "/") return base;
  return `${base}${clean}`;
}

export function studioHref(path: string): string {
  return joinStudioPath(path, studioBase());
}

/** Client-only base path hook for rendering studio links without hydration surprises. */
export function useStudioBase(): string {
  const [base, setBase] = useState("");
  useEffect(() => {
    setBase(studioBase());
  }, []);
  return base;
}

/** Only allow same-app internal redirect targets (no open redirects). */
export function safeInternalNext(value: string | null | undefined): string {
  if (!value) return "";
  const next = value.trim();
  if (!next.startsWith("/") || next.startsWith("//")) return "";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login#")) return "";
  return next;
}
