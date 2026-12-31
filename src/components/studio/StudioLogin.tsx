"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Gem, Lock, Mail, ShieldCheck } from "lucide-react";
import {
  friendlyAuthError,
  signInWithEmail,
  signInWithGoogle,
  signInWithHandoffCode,
} from "@/components/wedding3d/firebaseAuth";

/**
 * Studio login page. Supports email/password, Google and the existing in-app
 * handoff code (?handoff=... or #handoff=...) redeemed through Firebase.
 */
export default function StudioLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | "handoff" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const code = hash.get("handoff") || query.get("handoff");
    if (!code) return;
    hash.delete("handoff");
    query.delete("handoff");
    const nextHash = hash.toString();
    const nextSearch = query.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${nextHash ? `#${nextHash}` : ""}`
    );
    setBusy("handoff");
    setError(null);
    signInWithHandoffCode(code).catch((err) => {
      setError(friendlyAuthError(err));
      setBusy(null);
    });
  }, []);

  const handleEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy("email");
    setError(null);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(friendlyAuthError(err));
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setBusy("google");
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(friendlyAuthError(err));
      setBusy(null);
    }
  };

  const signupUrl = `${
    (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "")
  }/studio/index.html#/signup`;

  return (
    <div className="relative flex min-h-screen overflow-y-auto bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 15% 15%, rgba(214,178,94,0.16), transparent 60%), radial-gradient(700px circle at 85% 85%, rgba(232,160,168,0.12), transparent 60%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center justify-center px-4 py-10 lg:flex-row lg:gap-16">
        <div className="hidden max-w-lg lg:block">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#493c28] bg-[#17130f] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#dfbd72]">
            <Gem className="h-3.5 w-3.5" />
            Eventalogy Studio · 2D Planner · 3D View · Share
          </div>
          <h1 className="font-display text-5xl font-extrabold leading-[1.05] tracking-[-0.03em] text-[#f7f0e2]">
            Plan your event
            <br />
            <span className="bg-gradient-to-r from-[#f1d184] via-[#dfb45f] to-[#e9a8b3] bg-clip-text text-transparent">
              in one studio
            </span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[#b7ab97]">
            Chat with Stud to share your event brief, fine-tune the details, then
            arrange every piece on the 2D floor plan and optionally open the 3D
            venue view or share a read-only preview link.
          </p>
          <ul className="mt-7 space-y-3 text-sm text-[#d9cfbd]">
            {[
              "Chat-first planner with Stud: quick replies, free text and editable summary",
              "Editable 2D planner with component library and safe-spacing checks",
              "Optional view-only 3D studio walkthrough",
              "Owner-only exports and public read-only preview links",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#dfbd72]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs leading-relaxed text-[#807463]">
            Preliminary planning visual only — verify dimensions, exits, rigging and
            safety on site before use.
          </p>
        </div>

        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#16120e]/95 p-7 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.9)] backdrop-blur sm:p-8">
          <div className="mb-6 lg:hidden">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#493c28] bg-[#1f1912] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#dfbd72]">
              <Gem className="h-3 w-3" /> EVENTALOGY
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#f7f0e2]">
              Eventalogy Studio
            </h1>
          </div>

          <div className="mb-6 hidden lg:block">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
              Sign in to continue
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#f7f0e2]">Welcome back</h2>
            <p className="mt-1.5 text-sm text-[#9d917e]">
              Use your Eventalogy account. Links from the Eventalogy app sign you in
              automatically.
            </p>
          </div>

          {busy === "handoff" && (
            <div className="mb-4 rounded-xl border border-[#5d4a27] bg-[#221a10] px-3.5 py-2.5 text-xs text-[#e6c27a]">
              Signing you in from the app…
            </div>
          )}

          <form onSubmit={handleEmail} className="space-y-4">
            <div>
              <label
                htmlFor="studio-email"
                className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b7d67]" />
                <input
                  id="studio-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] py-3 pl-10 pr-3 text-sm text-[#f4eee2] placeholder:text-[#6c6151] outline-none transition focus:border-[#c9a24f]"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="studio-password"
                className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b7d67]" />
                <input
                  id="studio-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your password"
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] py-3 pl-10 pr-3 text-sm text-[#f4eee2] placeholder:text-[#6c6151] outline-none transition focus:border-[#c9a24f]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs leading-relaxed text-[#ffb4bc]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-3 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === "email" ? "Signing in…" : "Sign In"}
              {busy !== "email" && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#766a59]">
            <span className="h-px flex-1 bg-[#332b20]" />
            or
            <span className="h-px flex-1 bg-[#332b20]" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy !== null}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#4a3e2d] bg-[#1d1711] px-4 py-3 text-sm font-semibold text-[#efe6d6] transition hover:border-[#c9a24f] hover:bg-[#241c14] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
              />
            </svg>
            {busy === "google" ? "Opening Google…" : "Continue with Google"}
          </button>

          <p className="mt-6 text-center text-xs leading-relaxed text-[#8d806c]">
            New to Eventalogy?{" "}
            <a
              href={signupUrl}
              className="font-semibold text-[#dfbd72] underline decoration-[#8c6f36] underline-offset-4 hover:text-[#f2d593]"
            >
              Create an account
            </a>
            . Vendors and venues use the Eventalogy Partner app.
          </p>
          <p className="mt-3 text-center text-[10px] leading-relaxed text-[#6b6051]">
            Sign-in is required. We never post or send enquiries from this page.
          </p>
        </div>
      </div>
    </div>
  );
}
