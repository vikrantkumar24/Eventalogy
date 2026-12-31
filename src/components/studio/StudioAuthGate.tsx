"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Building2, Gem, Loader2, LogOut } from "lucide-react";
import {
  cleanStudioPath,
  joinStudioPath,
  safeInternalNext,
  studioBase,
} from "./studioPaths";
import { useStudioSession } from "./StudioSession";

function LoadingScreen({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0c0a08] text-[#e9dcc4]">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4c3e27] bg-[#1a150f]">
        <Gem className="h-6 w-6 animate-pulse text-[#d6b25e]" />
      </div>
      <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" />
      <p className="text-sm font-semibold text-[#d6c7ad]">{label}</p>
    </div>
  );
}

export default function StudioAuthGate({ children }: { children: React.ReactNode }) {
  const { user, role, loading, signOut } = useStudioSession();
  const pathname = usePathname() || "/";
  const base = studioBase();
  const cleanPath = cleanStudioPath(pathname || "/");
  const isLogin = cleanPath === "/login";

  useEffect(() => {
    if (loading) return;
    if (typeof window === "undefined") return;

    if (!user) {
      if (isLogin) return;
      const params = new URLSearchParams(window.location.search);
      const handoff = params.get("handoff");
      params.delete("handoff");
      const restQuery = params.toString();
      const nextPath = `${cleanPath}${restQuery ? `?${restQuery}` : ""}`;
      const loginParams = new URLSearchParams();
      if (handoff) loginParams.set("handoff", handoff);
      if (nextPath && nextPath !== "/") loginParams.set("next", nextPath);
      const hash = window.location.hash;
      const keepHash = hash && (hash.includes("handoff=") || hash.includes("access_token"));
      const target = `${joinStudioPath("/login", base)}${
        loginParams.toString() ? `?${loginParams.toString()}` : ""
      }${keepHash ? hash : ""}`;
      window.location.replace(target);
      return;
    }

    if (isLogin) {
      const params = new URLSearchParams(window.location.search);
      const next = safeInternalNext(params.get("next"));
      window.location.replace(joinStudioPath(next || "/", base));
    }
  }, [user, loading, isLogin, cleanPath, base]);

  if (loading) {
    return <LoadingScreen label="Opening Eventalogy Studio…" />;
  }

  if (!user) {
    if (isLogin) return <>{children}</>;
    return <LoadingScreen label="Redirecting to sign in…" />;
  }

  if (role === "vendor") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#15110d] p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#493c28] bg-[#1f1912] text-[#d6b25e]">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#f8f1e4]">
            Eventalogy Studio is for clients &amp; admins
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#a99c88]">
            Vendor and venue accounts manage onboarding, availability, enquiries
            and bookings in the Eventalogy Partner app. The web studio is for
            clients, hosts and admins.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <a
              href="https://app.eventalogy.com"
              className="rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
            >
              Open Eventalogy Partner app
            </a>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#3d3325] px-4 py-2.5 text-sm font-semibold text-[#d6c9b4] transition hover:border-[#c9a24f]"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isLogin) {
    return <LoadingScreen label="Opening Eventalogy Studio…" />;
  }

  return <>{children}</>;
}
