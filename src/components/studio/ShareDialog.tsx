"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Share2,
  X,
} from "lucide-react";
import { setDesignPreviewShare } from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import type { DesignPlan } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import { buildPublicPreviewUrl, copyText } from "./previewUrl";

interface ShareDialogProps {
  plan: DesignPlan;
  onClose: () => void;
}

export default function ShareDialog({ plan, onClose }: ShareDialogProps) {
  const { user } = useStudioSession();
  const [enabled, setEnabled] = useState(false);
  const [sharePath, setSharePath] = useState("");
  const [shareToken, setShareToken] = useState("");
  const [shareSlug, setShareSlug] = useState("");
  const [slugInput, setSlugInput] = useState("");
  const [busy, setBusy] = useState<"enable" | "disable" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const previewUrl = enabled
    ? buildPublicPreviewUrl(sharePath, { slug: shareSlug, token: shareToken })
    : "";

  const enableShare = async () => {
    if (!user || !plan.designId || busy) return;
    const slug = slugInput.trim().toLowerCase();
    if (slug && !/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug)) {
      setError("Link name can use lowercase letters, numbers and hyphens (max 40 characters).");
      return;
    }
    setBusy("enable");
    setError(null);
    setCopied(false);
    try {
      const token = await getIdTokenSafe(user);
      const res = await setDesignPreviewShare(token, plan.designId, {
        enabled: true,
        ...(slug ? { slug } : {}),
      });
      setEnabled(Boolean(res.enabled));
      setShareToken(res.token || "");
      setShareSlug(res.slug || "");
      setSharePath(res.path || "");
      if (!res.enabled) {
        setError("The preview link could not be enabled. Try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable the preview link.");
    } finally {
      setBusy(null);
    }
  };

  const disableShare = async () => {
    if (!user || !plan.designId || busy) return;
    setBusy("disable");
    setError(null);
    setCopied(false);
    try {
      const token = await getIdTokenSafe(user);
      await setDesignPreviewShare(token, plan.designId, { enabled: false });
      setEnabled(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disable the preview link.");
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    if (!previewUrl) return;
    const ok = await copyText(previewUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Could not copy automatically. Select the link and copy it manually.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#3b3123] bg-[#15110d] p-6 text-[#f4eee2] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
              <Share2 className="h-3.5 w-3.5" /> Share read-only preview
            </p>
            <h2 id="share-dialog-title" className="mt-2 font-display text-xl font-extrabold text-[#fbf5e8]">
              {plan.eventTitle || "Event plan"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9d917e]">
              Anyone with the link can view a sanitized, read-only 2D preview.
              They cannot sign in to edit, export or see your account details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!!busy}
            aria-label="Close share dialog"
            className="rounded-full p-2 text-[#a19078] transition hover:bg-[#241d15] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!enabled ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#322a20] bg-[#110e0b] p-4">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#d6b25e]" />
                <div className="text-xs leading-relaxed text-[#b7aa96]">
                  Preview is off. Enabling creates a secret link on the Studio host.
                  You can disable it at any time and the link stops working.
                </div>
              </div>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                Custom link name <span className="font-normal text-[#8f8069]">(optional)</span>
              </span>
              <input
                type="text"
                value={slugInput}
                onChange={(event) => setSlugInput(event.target.value)}
                placeholder="e.g. priya-rohit-wedding"
                maxLength={40}
                disabled={busy !== null}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50"
              />
            </label>
            {error && (
              <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                {error}
              </div>
            )}
            <button
              type="button"
              onClick={() => void enableShare()}
              disabled={busy !== null || !plan.designId}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === "enable" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Enabling preview…
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" /> Enable public preview link
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#2f4a39] bg-[#11241a] p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8fe3b3]">
                <Check className="h-3.5 w-3.5" /> Public preview is live
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#9fc7b3]">
                Read-only link — no login, no editing and no export controls.
              </p>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#c5b9a4]">Preview link</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={previewUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label="Public preview link"
                  className="min-w-0 flex-1 rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2.5 text-xs text-[#e8dcc8] outline-none focus:border-[#c9a24f]"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3 py-2 text-xs font-bold text-[#e6c37c] transition hover:border-[#c9a24f]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            {error && (
              <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                {error}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <a
                href={previewUrl || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2.5 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open preview
              </a>
              <button
                type="button"
                onClick={() => void disableShare()}
                disabled={busy !== null}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#5a2f35] bg-[#1d1113] px-3 py-2.5 text-xs font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-50"
              >
                {busy === "disable" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Disabling…
                  </>
                ) : (
                  "Disable preview link"
                )}
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-[#7d705e]">
              Changing your plan updates the preview automatically. Turn it off when you
              no longer want to share it.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
