"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  friendlyAuthError,
  getStudioAuth,
  signInWithEmail,
  signInWithGoogle,
  signOutFromStudio,
  subscribeStudioAuth,
} from "@/components/wedding3d/firebaseAuth";

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";

function money(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function label(status: unknown): string {
  return String(status || "draft").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusTone(status: unknown): string {
  const s = String(status || "").toLowerCase();
  if (/(approv|accept|confirm|complete|final|paid|active)/.test(s)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (/(reject|declin|cancel|expire)/.test(s)) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
}

export default function SharedWorkOrderPage() {
  const params = useParams<{ token?: string | string[] }>();
  const tokenParam = Array.isArray(params?.token) ? params.token[0] : params?.token;
  const shareToken = decodeURIComponent(tokenParam || "");

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [workOrder, setWorkOrder] = useState<any>(null);

  useEffect(() => {
    if (!shareToken) return;
    const unsub = subscribeStudioAuth((nextUser) => {
      setUser(nextUser || null);
      setAuthReady(true);
    });
    return () => unsub();
  }, [shareToken]);

  const loadOrder = useCallback(async () => {
    if (!shareToken) {
      setLoadError("This work-order link is missing its secure token.");
      return;
    }
    const auth = getStudioAuth();
    const current = auth.currentUser;
    if (!current) {
      setLoadError("Sign in first to open this work order.");
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const idToken = await current.getIdToken();
      const res = await fetch(
        `/api/studio/work-orders/shared/${encodeURIComponent(shareToken)}`,
        {
          headers: { Authorization: `Bearer ${idToken}`, Accept: "application/json" },
          cache: "no-store",
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "This work order could not be opened.");
      }
      setWorkOrder(data?.workOrder || data);
    } catch (error: any) {
      setLoadError(error?.message || "Could not load this work order.");
      setWorkOrder(null);
    } finally {
      setLoading(false);
    }
  }, [shareToken]);

  useEffect(() => {
    if (user) void loadOrder();
    else {
      setWorkOrder(null);
      setLoadError(null);
    }
  }, [user, loadOrder]);

  const onEmailSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setAuthError(null);
    setBusy("email");
    try {
      await signInWithEmail(email, password);
      setPassword("");
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const onGoogleSignIn = async () => {
    if (busy) return;
    setAuthError(null);
    setBusy("google");
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    await signOutFromStudio();
    setWorkOrder(null);
    setLoadError(null);
  };

  const scopeItems = Array.isArray(workOrder?.scopeItems) ? workOrder.scopeItems : [];
  const milestones = Array.isArray(workOrder?.paymentSchedule?.milestones)
    ? workOrder.paymentSchedule.milestones
    : [];
  const schedule = workOrder?.schedule && typeof workOrder.schedule === "object" ? workOrder.schedule : {};

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.12), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.08), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6 sm:px-6">
        <header className="flex items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] transition hover:border-[#c9a24f]"
              aria-label="Eventalogy home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">
                EVENTALOGY
              </p>
              <p className="text-sm font-bold text-[#f8f1e4]">Shared work order</p>
            </div>
          </div>
          {user && (
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 py-8">
          {!shareToken ? (
            <div className="rounded-3xl border border-[#6b2d34] bg-[#2a1317] p-5 text-sm text-[#ffb4bc]">
              This work-order link is incomplete.
            </div>
          ) : !authReady ? (
            <div className="flex items-center gap-2 py-10 text-sm text-[#b8aa93]">
              <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Preparing secure sign-in…
            </div>
          ) : !user ? (
            <section className="mx-auto max-w-md rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-6 shadow-2xl">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#1c160e] text-[#e4bf72]">
                <Lock className="h-5 w-5" />
              </div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
                Login required
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-[#fbf5e8]">
                Sign in to view this work order
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[#a99c88]">
                This link is private. Sign in with your email or Google account first, then the
                shared work order opens for your account only.
              </p>
              <form onSubmit={onEmailSignIn} className="mt-5 space-y-3">
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  required
                  className={FIELD}
                  disabled={busy !== null}
                />
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  required
                  className={FIELD}
                  disabled={busy !== null}
                />
                {authError && (
                  <p className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-xs text-[#ffb4bc]">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308] disabled:opacity-50"
                >
                  {busy === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Sign in
                </button>
              </form>
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={busy !== null}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#3a3024] bg-[#17120e] px-4 py-2.5 text-sm font-semibold text-[#f1d189] transition hover:border-[#c9a24f] disabled:opacity-50"
              >
                {busy === "google" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Continue with Google
              </button>
            </section>
          ) : loading ? (
            <div className="flex items-center gap-2 py-10 text-sm text-[#b8aa93]">
              <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Loading work order…
            </div>
          ) : loadError ? (
            <div className="rounded-3xl border border-[#3a3024] bg-[#120f0c] p-6">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#f1d189]">
                <AlertTriangle className="h-4 w-4" /> Could not open this work order
              </p>
              <p className="mt-2 text-xs text-[#b8aa93]">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadOrder()}
                className="mt-4 rounded-xl border border-[#3a3024] px-3 py-1.5 text-xs font-semibold text-[#e6c37c] hover:border-[#c9a24f]"
              >
                Try again
              </button>
            </div>
          ) : workOrder ? (
            <div className="space-y-5">
              <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                      <ClipboardList className="h-3.5 w-3.5" /> {label(workOrder.type)} work order
                    </p>
                    <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8]">
                      {workOrder.title || "Work order"}
                    </h1>
                    <p className="mt-1 text-xs text-[#8f8069]">
                      {workOrder.workOrderId || workOrder.id}
                      {workOrder.responseDueAt
                        ? ` · respond by ${new Date(workOrder.responseDueAt).toLocaleString("en-IN")}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${statusTone(workOrder.status)}`}
                  >
                    {label(workOrder.status)}
                  </span>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
                    <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">
                      Vendor quote
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#f2d593]">
                      {money(workOrder.quotedTotal)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
                    <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">
                      Accepted total
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#8fe3b3]">
                      {money(workOrder.acceptedQuoteTotal)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
                    <p className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">
                      Version
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#f8f1e4]">
                      v{workOrder.version ?? 1}
                    </p>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5">
                <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                  Scope
                </h2>
                {scopeItems.length === 0 ? (
                  <p className="mt-2 text-xs text-[#8f8069]">No scope items listed yet.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {scopeItems.map((item: any, index: number) => (
                      <div
                        key={item.id || index}
                        className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#f1e4cc]">
                            {item.itemName || item.name || "Scope item"}
                            {item.quantity !== undefined && (
                              <span className="ml-1.5 font-normal text-[#9c8e79]">
                                {item.quantity} {item.unit || ""}
                              </span>
                            )}
                          </p>
                          {item.rate !== undefined && Number(item.rate) > 0 && (
                            <p className="text-xs font-semibold text-[#f2d593]">
                              {money(item.rate)}
                            </p>
                          )}
                        </div>
                        {item.specification && (
                          <p className="mt-1 text-[11px] text-[#9c8e79]">{item.specification}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {Object.keys(schedule).length > 0 && (
                <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                    Production schedule
                  </h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {Object.entries(schedule).map(([key, value]) => (
                      <div
                        key={key}
                        className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2 text-[11px] text-[#c9bca6]"
                      >
                        <span className="font-semibold text-[#f1d189]">{label(key)}:</span>{" "}
                        {String(value || "—")}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {milestones.length > 0 && (
                <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                    Client payment plan
                  </h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {milestones.map((m: any, index: number) => (
                      <span
                        key={m.key || index}
                        className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-1.5 text-[11px] text-[#d0c2aa]"
                      >
                        {m.label || m.key} · {money(m.amount)} · {label(m.status)}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#8f8069]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#8fe3b3]" /> View-only shared work order.
                All actions happen inside the Eventalogy Partner app.
              </p>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
