"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, Gem, Lock, Mail, ShieldCheck } from "lucide-react";
import StudioInteractiveTour from "./StudioInteractiveTour";
import {
  friendlyAuthError,
  signInWithEmail,
  signInWithGoogle,
  signInWithHandoffCode,
} from "./firebaseAuth";

export default function AuthGate() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | "handoff" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const closeTour = () => {
    setPreviewOpen(false);
  };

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

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 15% 15%, rgba(214,178,94,0.16), transparent 60%), radial-gradient(700px circle at 85% 85%, rgba(232,160,168,0.12), transparent 60%)",
        }}
      />
      {/* Clean top bar so users are never trapped on /studio/3d */}
      <div className="relative mx-auto flex max-w-6xl items-center justify-between px-4 pt-5 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-[#3b3123] bg-[#16120e]/90 px-4 py-2 text-xs font-semibold text-[#e6dac3] transition hover:border-[#c9a24f] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#dfbd72]" />
          <span>Back to Eventalogy</span>
        </Link>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#5d4a27] bg-[#1f1912] px-4 py-2 text-xs font-semibold text-[#f1d184] transition hover:border-[#dfbd72] hover:bg-[#2a2117]"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Take guided tour</span>
        </button>
      </div>

      <div className="relative mx-auto flex min-h-[calc(100%-64px)] max-w-6xl flex-col items-center justify-center px-4 py-10 lg:flex-row lg:gap-16">
        <div className="hidden max-w-lg lg:block">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#493c28] bg-[#17130f] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#dfbd72]">
            <Gem className="h-3.5 w-3.5" />
            Eventalogy Web Studio · Weddings · Corporate · Concerts · Campus
          </div>
          <h1 className="font-display text-5xl font-extrabold leading-[1.05] tracking-[-0.03em] text-[#f7f0e2]">
            3D Event
            <br />
            <span className="bg-gradient-to-r from-[#f1d184] via-[#dfb45f] to-[#e9a8b3] bg-clip-text text-transparent">
              Design Studio
            </span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[#b7ab97]">
            Walk through a realistic venue for weddings, corporate summits, birthdays, concerts or campus events, drag pieces
            into place, and shape the plan in 3D with your AI planning assistant beside you.
          </p>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#5d4a27] bg-[#1b150e] px-5 py-2.5 text-xs font-bold text-[#f1d184] transition hover:border-[#dfbd72] hover:bg-[#251c12]"
          >
            <Eye className="h-4 w-4" />
            <span>Take the 6-step guided Studio tour before signing in</span>
          </button>
          <ul className="mt-7 space-y-3 text-sm text-[#d9cfbd]">
            {[
              "Drag, rotate and remove pieces with live collision and safe-spacing checks",
              "Eye-level walkthrough, sound coverage, guest flow and 2D drawings",
              "AI assistant that edits the plan through safe, validated steps",
              "Every change saves to the same Eventalogy plan and revision history as the 2D Studio",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#dfbd72]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs leading-relaxed text-[#807463]">
            Web-only studio for clients and admins. Preliminary planning visual — not a structural,
            fire-safety or fabrication drawing.
          </p>
        </div>

        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#16120e]/95 p-7 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.9)] backdrop-blur sm:p-8">
          <div className="mb-6 lg:hidden">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#493c28] bg-[#1f1912] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#dfbd72]">
              <Gem className="h-3 w-3" /> EVENTALOGY
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#f7f0e2]">
              3D Event Studio
            </h1>
          </div>

          <div className="mb-6 hidden lg:block">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">Sign in to continue</p>
            <h2 className="mt-1 text-2xl font-bold text-[#f7f0e2]">Welcome back</h2>
            <p className="mt-1.5 text-sm text-[#9d917e]">
              Use the same Eventalogy account as the 2D Studio. If you are already signed in there,
              this page opens automatically.
            </p>
          </div>

          {busy === "handoff" && (
            <div className="mb-4 rounded-xl border border-[#5d4a27] bg-[#221a10] px-3.5 py-2.5 text-xs text-[#e6c27a]">
              Signing you in from the app…
            </div>
          )}

          <form onSubmit={handleEmail} className="space-y-4">
            <div>
              <label htmlFor="studio3d-email" className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b7d67]" />
                <input
                  id="studio3d-email"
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
              <label htmlFor="studio3d-password" className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b7d67]" />
                <input
                  id="studio3d-password"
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
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
            </svg>
            {busy === "google" ? "Opening Google…" : "Continue with Google"}
          </button>

          <p className="mt-6 text-center text-xs leading-relaxed text-[#8d806c]">
            New to Eventalogy?{" "}
            <a
              href={`${(process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "")}/studio/index.html#/signup`}
              className="font-semibold text-[#dfbd72] underline decoration-[#8c6f36] underline-offset-4 hover:text-[#f2d593]"
            >
              Create an account in Studio
            </a>
            . Vendors and venues use the Eventalogy Partner app.
          </p>
          <p className="mt-3 text-center text-[10px] leading-relaxed text-[#6b6051]">
            Sign-in is required to edit &amp; save plans. We never post or send enquiries from this page.
          </p>
        </div>
      </div>

      <StudioInteractiveTour open={previewOpen} onClose={closeTour} />
    </div>
  );
}
