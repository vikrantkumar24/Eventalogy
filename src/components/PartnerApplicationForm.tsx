"use client";

import { useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageCircle,
  Users,
} from "lucide-react";

const WHATSAPP_NUMBER = "918000093812";

const VENDOR_CATEGORIES = [
  "Audio & DJ",
  "Lighting & Truss",
  "Catering & F&B",
  "Decor & Mandap",
  "Photography & Video",
  "Mehendi Artist",
  "Makeup & Bridal",
  "Stage & Power (DG)",
  "Live Band / Anchor",
  "Other Event Service",
];

const VENUE_TYPES = [
  "Marriage Lawn / Garden",
  "Banquet Hall",
  "Convention Hall",
  "Resort / Hotel",
  "Heritage Palace",
  "Auditorium / Open Ground",
];

export default function PartnerApplicationForm() {
  const [partnerType, setPartnerType] = useState<"venue" | "vendor">("venue");
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState(VENUE_TYPES[0]);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [startingPrice, setStartingPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  const categoryOptions = partnerType === "venue" ? VENUE_TYPES : VENDOR_CATEGORIES;

  const handleTypeSwitch = (next: "venue" | "vendor") => {
    setPartnerType(next);
    setCategory(next === "venue" ? VENUE_TYPES[0] : VENDOR_CATEGORIES[0]);
    setSubmitted(false);
  };

  const summary = [
    `Eventalogy Partner Application`,
    `Type: ${partnerType === "venue" ? "Venue Partner" : "Vendor Partner"}`,
    `Business: ${businessName.trim()}`,
    `Contact Person: ${ownerName.trim()}`,
    `City: ${city.trim()}`,
    `Category: ${category}`,
    `Phone / WhatsApp: ${phone.trim()}`,
    email.trim() ? `Email: ${email.trim()}` : null,
    startingPrice.trim() ? `Starting Price / Capacity: ${startingPrice.trim()}` : null,
    notes.trim() ? `Notes: ${notes.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !ownerName.trim() || !city.trim() || !phone.trim()) {
      setError("Please fill business name, contact person, city, and phone/WhatsApp number.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setError("Please enter a valid 10-digit phone or WhatsApp number.");
      return;
    }
    setError("");
    setSubmitted(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(summary)}`;
  const mailHref = `mailto:contact@eventalogy.com?subject=${encodeURIComponent(
    `Partner Listing: ${businessName.trim() || "New Partner"} (${city.trim() || "India"})`
  )}&body=${encodeURIComponent(summary)}`;

  return (
    <div className="rounded-[1.8rem] border border-ink/10 bg-white p-6 shadow-card sm:p-8">
      <div className="flex flex-col justify-between gap-4 border-b border-borderLight pb-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
            Partner Listing Form
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
            List your business in 2 minutes
          </h2>
          <p className="mt-1 text-xs text-textSecondary">
            Fill your details below and send directly to our onboarding team via WhatsApp or email.
          </p>
        </div>

        <div className="inline-flex shrink-0 rounded-full border border-ink/10 bg-background p-1">
          <button
            type="button"
            onClick={() => handleTypeSwitch("venue")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
              partnerType === "venue"
                ? "bg-ink text-white shadow-sm"
                : "text-textSecondary hover:text-textPrimary"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Venue Partner
          </button>
          <button
            type="button"
            onClick={() => handleTypeSwitch("vendor")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
              partnerType === "vendor"
                ? "bg-ink text-white shadow-sm"
                : "text-textSecondary hover:text-textPrimary"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Vendor Partner
          </button>
        </div>
      </div>

      {!submitted ? (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                Business / Venue Name *
              </span>
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={partnerType === "venue" ? "e.g. Royal Garden Lawn" : "e.g. SoundCraft Pro AV"}
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                Your Name *
              </span>
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                City *
              </span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Raipur, Mumbai, Nagpur"
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                {partnerType === "venue" ? "Venue Type" : "Service Category"}
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary focus:border-accent focus:bg-white focus:outline-none"
              >
                {categoryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                Phone / WhatsApp *
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
                Email (optional)
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
              {partnerType === "venue"
                ? "Guest Capacity & Starting Tariff (optional)"
                : "Starting Price / Package Details (optional)"}
            </span>
            <input
              value={startingPrice}
              onChange={(e) => setStartingPrice(e.target.value)}
              placeholder={
                partnerType === "venue"
                  ? "e.g. 800 guests, ₹1.2L full-day lawn"
                  : "e.g. Wedding DJ setup from ₹25,000"
              }
              className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wide text-textMuted">
              Additional notes / photo link (optional)
            </span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Google Drive/Instagram link, landmark, or anything hosts should know."
              className="mt-1.5 w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-textMuted">
              No upfront listing fee. We confirm details directly before publishing.
            </p>
            <button
              type="submit"
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
            >
              <span>Prepare Partner Application</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-bold text-emerald-950">
                Application ready — choose how to send it
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                Send your pre-filled application directly to the Eventalogy onboarding team on
                WhatsApp or email so nothing gets lost.
              </p>
            </div>
          </div>

          <pre className="whitespace-pre-wrap rounded-2xl border border-borderLight bg-background p-4 font-mono text-xs leading-relaxed text-textPrimary">
            {summary}
          </pre>

          <div className="flex flex-wrap gap-3">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white shadow-sm"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Send on WhatsApp</span>
            </a>
            <a
              href={mailHref}
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition hover:border-accent"
            >
              <Mail className="h-4 w-4 text-accent-dark" />
              <span>Send via Email</span>
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition hover:border-accent"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? "Copied!" : "Copy details"}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="ml-auto text-xs font-semibold text-textSecondary underline underline-offset-2 hover:text-textPrimary"
            >
              Edit details
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
