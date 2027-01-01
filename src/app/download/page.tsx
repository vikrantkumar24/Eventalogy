import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Package,
  ShieldAlert,
  Smartphone,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Download Eventalogy Partner App (Android)",
  description:
    "Download Eventalogy Partner 1.0.0 Android test builds: arm64-v8a, armeabi-v7a and x86_64 APKs plus the release AAB bundle.",
  alternates: {
    canonical: "/download",
  },
};

const ANDROID_DOWNLOADS = [
  {
    id: "arm64-v8a",
    label: "Android APK · arm64-v8a",
    fileName: "Eventalogy-Partner-1.0.0-arm64-v8a.apk",
    href: "/downloads/Eventalogy-Partner-1.0.0-arm64-v8a.apk",
    badge: "Most phones",
    note: "Recommended for most modern Android phones (64-bit ARM).",
  },
  {
    id: "armeabi-v7a",
    label: "Android APK · armeabi-v7a",
    fileName: "Eventalogy-Partner-1.0.0-armeabi-v7a.apk",
    href: "/downloads/Eventalogy-Partner-1.0.0-armeabi-v7a.apk",
    badge: "Older phones",
    note: "For older 32-bit Android phones.",
  },
  {
    id: "x86_64",
    label: "Android APK · x86_64",
    fileName: "Eventalogy-Partner-1.0.0-x86_64.apk",
    href: "/downloads/Eventalogy-Partner-1.0.0-x86_64.apk",
    badge: "Emulators",
    note: "For Android emulators and x86_64 devices.",
  },
  {
    id: "aab",
    label: "Android App Bundle (AAB)",
    fileName: "Eventalogy-Partner-1.0.0-release.aab",
    href: "/downloads/Eventalogy-Partner-1.0.0-release.aab",
    badge: "Play Store",
    note: "Release bundle for Google Play upload or bundletool testing — not directly installable on a phone.",
  },
];

export default function DownloadPage() {
  return (
    <div className="min-h-screen bg-background text-textPrimary antialiased">
      <section className="relative overflow-hidden border-b border-ink/10 bg-background px-4 py-14 sm:px-6 md:py-20 lg:px-8">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 340px at 10% 12%, rgba(212,175,55,0.14) 0%, transparent 72%), radial-gradient(circle 360px at 92% 20%, rgba(197,155,39,0.10) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto max-w-5xl space-y-5">
          <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-textSecondary shadow-sm">
            <span className="h-2 w-2 rounded-full bg-accent" />
            Eventalogy Partner app · Version 1.0.0 · Android
          </p>
          <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.04em] text-textPrimary sm:text-5xl">
            Download the Eventalogy Partner app
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Android test builds for vendors and venues. Install the APK that matches your device, or
            grab the release AAB bundle for Play Store testing.
          </p>

          <div className="flex items-start gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFF8E7] px-4 py-3.5 text-sm text-[#78350F]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B8860B]" />
            <div>
              <p className="font-bold">
                Debug-signed test build; iOS build via Apple workflow not yet signed.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#92400E]">
                These Android builds are for testing only. They are debug-signed, not store-signed,
                so Android may show a warning during install.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 md:py-16 lg:px-8">
        <div className="mx-auto max-w-5xl space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {ANDROID_DOWNLOADS.map((item) => (
              <div
                key={item.id}
                className="flex flex-col rounded-3xl border border-[#E8E2D5] bg-white p-5 shadow-sm transition-colors hover:border-[#D4AF37]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#FDE68A] bg-[#FFF8E7] text-[#B8860B]">
                      {item.id === "aab" ? (
                        <Package className="h-5 w-5" />
                      ) : (
                        <Smartphone className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <h2 className="font-outfit text-base font-bold text-[#18181B]">
                        {item.label}
                      </h2>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {item.badge}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">{item.note}</p>
                <p className="mt-2 break-all rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-500">
                  {item.fileName}
                </p>
                <a
                  href={item.href}
                  download={item.fileName}
                  className="gradient-cta mt-4 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download {item.id === "aab" ? "AAB bundle" : item.id}
                </a>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-[#E8E2D5] bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-outfit text-lg font-bold text-[#18181B]">Before you install</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong className="font-semibold text-[#18181B]">APK install:</strong> allow
                  &ldquo;Install unknown apps&rdquo; for your browser or file manager, then open the
                  downloaded file. A debug-signature warning is expected for these test builds.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong className="font-semibold text-[#18181B]">Which APK:</strong> pick
                  arm64-v8a for most modern phones, armeabi-v7a for older 32-bit phones, or x86_64
                  for emulators and x86_64 devices.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong className="font-semibold text-[#18181B]">AAB bundle:</strong> upload to
                  Google Play (internal testing) or inspect with bundletool. It is not a direct
                  phone install file.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B8860B]" />
                <span>
                  <strong className="font-semibold text-[#18181B]">iOS:</strong> no signed iOS build
                  is available yet — the Apple workflow build is not signed.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B8860B]" />
                <span>
                  Links point to <code className="font-mono text-xs">/downloads/…</code> on this
                  site and start working once the release files are uploaded. A 404 means the file
                  has not been uploaded yet.
                </span>
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-textPrimary transition-colors hover:border-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Open web app gateway
            </Link>
            <Link
              href="/partner"
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-textPrimary transition-colors hover:border-accent"
            >
              Partner onboarding
            </Link>
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-textPrimary transition-colors hover:border-accent"
            >
              Help &amp; support
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
