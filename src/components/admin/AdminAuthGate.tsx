"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  friendlyAuthError,
  signInWithEmail,
  signInWithGoogle,
  signOutFromStudio,
  subscribeStudioAuth,
} from "@/components/wedding3d/firebaseAuth";
import { AdminApiError, verifyAdminAccess } from "./adminApi";
import { ADMIN_BTN_PRIMARY, ADMIN_BTN_SECONDARY, ADMIN_FIELD } from "./AdminUi";

type GateStatus = "idle" | "checking" | "allowed" | "forbidden" | "error";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/partners", label: "Partners", icon: Building2, exact: false },
  { href: "/admin/partner-leads", label: "Partner leads", icon: Users, exact: false },
  { href: "/admin/work-orders", label: "Work orders", icon: ClipboardList, exact: false },
  { href: "/admin/invoices", label: "Invoices & POs", icon: FileText, exact: false },
  { href: "/admin/components", label: "3D components", icon: Boxes, exact: false },
  { href: "/admin/outbox", label: "Outbox", icon: Send, exact: false },
  { href: "/admin/agent-feedback", label: "Agent feedback", icon: MessageSquare, exact: false },
];

function AdminBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0"
      style={{
        background:
          "radial-gradient(900px circle at 10% 6%, rgba(214,178,94,0.14), transparent 58%), radial-gradient(760px circle at 90% 28%, rgba(201,154,65,0.09), transparent 60%), radial-gradient(700px circle at 50% 100%, rgba(232,160,168,0.06), transparent 62%)",
      }}
    />
  );
}

function FullScreenMessage({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 py-10 text-[#f4eee2]">
      <AdminBackdrop />
      <section className="relative w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-6 text-center shadow-2xl sm:p-7">
        <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#1c160e] text-[#e4bf72]">
          {icon}
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">{title}</h1>
        <div className="mt-2 text-sm leading-relaxed text-[#a99c88]">{body}</div>
        {children ? <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div> : null}
      </section>
    </div>
  );
}

export default function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/admin";

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [gate, setGate] = useState<GateStatus>("idle");
  const [gateError, setGateError] = useState<string | null>(null);
  const [checkTick, setCheckTick] = useState(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState<"email" | "google" | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeStudioAuth((nextUser) => {
      setUser(nextUser || null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const uid = user?.uid || "";

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setGate("idle");
      setGateError(null);
      return;
    }
    let cancelled = false;
    setGate("checking");
    setGateError(null);
    verifyAdminAccess()
      .then(() => {
        if (!cancelled) setGate("allowed");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof AdminApiError && error.status === 403) {
          setGate("forbidden");
          return;
        }
        setGateError(
          error instanceof Error && error.message
            ? error.message
            : "Could not verify admin access. Try again."
        );
        setGate("error");
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, checkTick]);

  const onEmailSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    setAuthBusy("email");
    try {
      await signInWithEmail(email, password);
      setPassword("");
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setAuthBusy(null);
    }
  };

  const onGoogleSignIn = async () => {
    if (authBusy) return;
    setAuthError(null);
    setAuthBusy("google");
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(friendlyAuthError(error));
    } finally {
      setAuthBusy(null);
    }
  };

  const signOut = async () => {
    try {
      await signOutFromStudio();
    } finally {
      setUser(null);
      setGate("idle");
      setGateError(null);
      setAuthError(null);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0c0a08] text-[#d6c7ad]">
        <Loader2 className="h-5 w-5 animate-spin text-[#d6b25e]" />
        <p className="text-sm font-semibold">Preparing secure sign-in…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 py-10 text-[#f4eee2]">
        <AdminBackdrop />
        <section className="relative w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-6 shadow-2xl sm:p-7">
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#1c160e] text-[#e4bf72]">
            <Lock className="h-5 w-5" />
          </div>
          <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
            <ShieldCheck className="h-3.5 w-3.5" /> Admin console
          </p>
          <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">
            Sign in to Admin Console
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#a99c88]">
            Use an Eventalogy admin account. Admin access is checked on the server before any admin
            data loads.
          </p>

          <form onSubmit={onEmailSignIn} className="mt-5 space-y-3">
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email address"
              autoComplete="email"
              required
              className={ADMIN_FIELD}
              disabled={authBusy !== null}
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              autoComplete="current-password"
              required
              className={ADMIN_FIELD}
              disabled={authBusy !== null}
            />
            {authError && (
              <p className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-xs text-[#ffb4bc]">
                {authError}
              </p>
            )}
            <button type="submit" disabled={authBusy !== null} className={`${ADMIN_BTN_PRIMARY} w-full`}>
              {authBusy === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Sign in
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wide text-[#7d705e]">
            <span className="h-px flex-1 bg-[#2a231a]" /> or <span className="h-px flex-1 bg-[#2a231a]" />
          </div>

          <button
            type="button"
            onClick={() => void onGoogleSignIn()}
            disabled={authBusy !== null}
            className={`${ADMIN_BTN_SECONDARY} w-full`}
          >
            {authBusy === "google" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            Continue with Google
          </button>

          <p className="mt-5 text-[11px] leading-relaxed text-[#8f8069]">
            Only accounts with the admin role can open this console. If admin access was just
            granted, sign out and sign in again to pick up the new role.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#c9a24f] transition hover:text-[#f2d593]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to eventalogy.com
          </Link>
        </section>
      </div>
    );
  }

  if (gate === "idle" || gate === "checking") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0c0a08] text-[#d6c7ad]">
        <Loader2 className="h-5 w-5 animate-spin text-[#d6b25e]" />
        <p className="text-sm font-semibold">Checking admin access…</p>
        <p className="max-w-xs text-center text-xs text-[#8f8069]">
          Signed in as {user.email || "your account"}. Admin data loads only after access is confirmed.
        </p>
      </div>
    );
  }

  if (gate === "forbidden") {
    return (
      <FullScreenMessage
        icon={<ShieldAlert className="h-5 w-5" />}
        title="Admin access required"
        body={
          <>
            <span className="font-semibold text-[#e6cf9c]">{user.email || "This account"}</span> is
            signed in, but it does not have admin access. Sign out and use an Eventalogy admin
            account instead.
          </>
        }
      >
        <button type="button" onClick={() => void signOut()} className={ADMIN_BTN_PRIMARY}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </FullScreenMessage>
    );
  }

  if (gate === "error") {
    return (
      <FullScreenMessage
        icon={<AlertTriangle className="h-5 w-5" />}
        title="Could not verify admin access"
        body={gateError || "The admin service did not answer. Check your connection and try again."}
      >
        <button
          type="button"
          onClick={() => setCheckTick((tick) => tick + 1)}
          className={ADMIN_BTN_PRIMARY}
        >
          Try again
        </button>
        <button type="button" onClick={() => void signOut()} className={ADMIN_BTN_SECONDARY}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </FullScreenMessage>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#0c0a08] text-[#f4eee2] selection:bg-[#d6b25e] selection:text-[#1b1308]">
      <AdminBackdrop />
      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <Link href="/admin" className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#1c160e] text-[#e4bf72]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">
                EVENTALOGY
              </span>
              <span className="block font-display text-lg font-extrabold text-[#fbf5e8]">
                Admin Console
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span
              className="hidden max-w-[240px] truncate rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block"
              title={user.email || undefined}
            >
              {user.email || "Admin"}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </header>

        <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Admin sections">
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308] shadow-[0_14px_36px_-18px_rgba(214,178,94,0.75)]"
                    : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <main className="flex-1 py-6">{children}</main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2a231a] pt-4 text-[11px] text-[#8f8069]">
          <span>Eventalogy Admin Console · admin actions are logged by the backend.</span>
          <Link href="/" className="font-semibold text-[#c9a24f] transition hover:text-[#f2d593]">
            Back to eventalogy.com
          </Link>
        </footer>
      </div>
    </div>
  );
}
