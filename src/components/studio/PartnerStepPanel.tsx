"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Building2,
  Check,
  IndianRupee,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Store,
  Users,
} from "lucide-react";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import {
  fetchPartnerSuggestions,
  formatInr,
  formatShortInr,
  listMyPartnerLeads,
  submitPartnerLead,
  type PartnerLead,
  type PartnerSuggestion,
} from "./studioApi";
import { useStudioSession } from "./StudioSession";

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

const VENUE_CATEGORIES = [
  "Marriage Lawn / Garden",
  "Banquet Hall",
  "Convention Centre",
  "Resort / Hotel",
  "Heritage Palace",
  "Auditorium",
  "Open Ground / Farm",
  "Rooftop / Terrace",
];

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";

interface PartnerStepPanelProps {
  city?: string;
  cityUnknown?: boolean;
  guestCount?: number;
  eventValue?: number;
  selectedIds: string[];
  selectedNames: string[];
  onToggle: (partner: { id: string; name: string }) => void;
  onContinue: () => void;
  onSkip: () => void;
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("approve") || s.includes("verified") || s.includes("convert")) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (s.includes("reject") || s.includes("declin")) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (s.includes("review") || s.includes("contact")) {
    return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  }
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

function statusLabel(status: string): string {
  return status
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function SuggestionCard({
  item,
  selected,
  onToggle,
}: {
  item: PartnerSuggestion;
  selected: boolean;
  onToggle: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
        selected
          ? "border-[#d6b25e] bg-[#241c12] shadow-[0_0_0_1px_rgba(214,178,94,0.35)]"
          : "border-[#2f281f] bg-[#120f0c] hover:border-[#6b5736]"
      }`}
    >
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#3a3024] bg-[#1a1510]">
        {item.image && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.image}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[#c9a24f]">
            {item.type === "venue" ? <Building2 className="h-5 w-5" /> : <Store className="h-5 w-5" />}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-xs font-bold text-[#f7f0e2]">{item.name}</p>
          <span
            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              selected
                ? "border-[#d6b25e] bg-[#d6b25e] text-[#1b1308]"
                : "border-[#4a3c2b] bg-transparent text-transparent"
            }`}
          >
            <Check className="h-2.5 w-2.5" />
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[#9c8e79]">
          {item.city && (
            <span className="inline-flex items-center gap-0.5">
              <MapPin className="h-2.5 w-2.5" /> {item.city}
            </span>
          )}
          {item.type === "venue" && item.capacity ? (
            <span className="inline-flex items-center gap-0.5">
              <Users className="h-2.5 w-2.5" /> up to {item.capacity}
            </span>
          ) : null}
          {item.priceFrom !== undefined ? (
            <span className="inline-flex items-center gap-0.5">
              <IndianRupee className="h-2.5 w-2.5" /> from {formatShortInr(item.priceFrom)}
            </span>
          ) : null}
          {item.verified && (
            <span className="inline-flex items-center gap-0.5 text-[#8fe3b3]">
              <BadgeCheck className="h-3 w-3" /> Verified
            </span>
          )}
        </div>
        {item.categoryIds.length > 0 && (
          <p className="mt-1 truncate text-[10px] text-[#7d705e]">
            {item.categoryIds.slice(0, 3).join(" · ")}
          </p>
        )}
      </div>
    </button>
  );
}

export default function PartnerStepPanel({
  city,
  cityUnknown,
  guestCount,
  eventValue,
  selectedIds,
  selectedNames,
  onToggle,
  onContinue,
  onSkip,
}: PartnerStepPanelProps) {
  const { user } = useStudioSession();
  const [venues, setVenues] = useState<PartnerSuggestion[]>([]);
  const [vendors, setVendors] = useState<PartnerSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [venueError, setVenueError] = useState<string | null>(null);
  const [vendorError, setVendorError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [leads, setLeads] = useState<PartnerLead[]>([]);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [leadsLoading, setLeadsLoading] = useState(false);

  const [leadType, setLeadType] = useState<"vendor" | "venue">("vendor");
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [leadCity, setLeadCity] = useState(city && !cityUnknown ? city : "");
  const [notes, setNotes] = useState("");
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (city && !cityUnknown) setLeadCity((prev) => (prev.trim() ? prev : city));
  }, [city, cityUnknown]);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    setVenueError(null);
    setVendorError(null);
    const effectiveCity = city && !cityUnknown ? city : undefined;
    const [venueRes, vendorRes] = await Promise.allSettled([
      fetchPartnerSuggestions({
        type: "venue",
        city: effectiveCity,
        minCapacity: guestCount,
        maxBudget: eventValue,
        limit: 20,
      }),
      fetchPartnerSuggestions({
        type: "vendor",
        city: effectiveCity,
        maxBudget: eventValue,
        limit: 20,
      }),
    ]);
    if (venueRes.status === "fulfilled") setVenues(venueRes.value);
    else {
      setVenues([]);
      setVenueError(
        venueRes.reason instanceof Error
          ? venueRes.reason.message
          : "Could not load verified venues right now."
      );
    }
    if (vendorRes.status === "fulfilled") setVendors(vendorRes.value);
    else {
      setVendors([]);
      setVendorError(
        vendorRes.reason instanceof Error
          ? vendorRes.reason.message
          : "Could not load verified vendors right now."
      );
    }
    setLoading(false);
  }, [city, cityUnknown, guestCount, eventValue]);

  useEffect(() => {
    void loadSuggestions();
  }, [loadSuggestions, reloadTick]);

  const loadLeads = useCallback(async () => {
    if (!user) return;
    setLeadsLoading(true);
    setLeadsError(null);
    try {
      const token = await getIdTokenSafe(user);
      const list = await listMyPartnerLeads(token);
      setLeads(list);
    } catch (error) {
      setLeadsError(
        error instanceof Error
          ? error.message
          : "Could not load your submitted contacts right now."
      );
    } finally {
      setLeadsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const categoryOptions = leadType === "vendor" ? VENDOR_CATEGORIES : VENUE_CATEGORIES;

  const switchLeadType = (next: "vendor" | "venue") => {
    setLeadType(next);
    setCategory("");
    setLeadError(null);
  };

  const submitLead = async (event: React.FormEvent) => {
    event.preventDefault();
    if (leadBusy) return;
    setLeadError(null);
    setLeadSuccess(null);
    if (!user) {
      setLeadError("Sign in again to submit a contact.");
      return;
    }
    if (businessName.trim().length < 2) {
      setLeadError("Add the business or venue name.");
      return;
    }
    if (!contactPerson.trim()) {
      setLeadError("Add a contact person's name.");
      return;
    }
    const digits = phone.replace(/[^\d]/g, "");
    if (digits.length < 10) {
      setLeadError("Enter a valid phone or WhatsApp number (at least 10 digits).");
      return;
    }
    if (!leadCity.trim()) {
      setLeadError("Add the city for this contact.");
      return;
    }
    setLeadBusy(true);
    try {
      const token = await getIdTokenSafe(user);
      const created = await submitPartnerLead(token, {
        type: leadType,
        businessName: businessName.trim(),
        category: category.trim() || "Other",
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        city: leadCity.trim(),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setLeads((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setLeadSuccess(`${created.businessName} added — you can add as many contacts as you like.`);
      setBusinessName("");
      setCategory("");
      setContactPerson("");
      setPhone("");
      setNotes("");
    } catch (error) {
      setLeadError(error instanceof Error ? error.message : "Could not submit this contact.");
    } finally {
      setLeadBusy(false);
    }
  };

  const renderSection = (
    title: string,
    subtitle: string,
    items: PartnerSuggestion[],
    error: string | null,
    icon: React.ReactNode
  ) => (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f1e4cc]">
            {icon} {title}
            <span className="rounded-full border border-[#3a3024] bg-[#15110d] px-1.5 text-[9.5px] font-semibold text-[#a99c88]">
              {items.length}
            </span>
          </p>
          <p className="mt-0.5 text-[10px] text-[#8f8069]">{subtitle}</p>
        </div>
      </div>
      {loading ? (
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-[#2f281f] bg-[#120f0c] px-3 py-4 text-[11px] text-[#a99c88]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" /> Checking verified partners…
        </div>
      ) : error ? (
        <div className="mt-2 rounded-2xl border border-[#3a3024] bg-[#120f0c] px-3 py-3 text-[11px] leading-relaxed text-[#b8aa93]">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-2 rounded-2xl border border-dashed border-[#3a3024] bg-[#0f0c09] px-3 py-3 text-[11px] leading-relaxed text-[#8f8069]">
          No verified {title.toLowerCase()} matched this brief yet. Add your own contact below — we
          only show admin-approved verified partners from Eventalogy.
        </div>
      ) : (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <SuggestionCard
              key={`${item.type}-${item.id}`}
              item={item}
              selected={selectedSet.has(item.id)}
              onToggle={() => onToggle({ id: item.id, name: item.name })}
            />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex justify-start">
      <div className="w-full rounded-2xl border border-[#3b3123] bg-[#110e0b] p-4 sm:ml-9">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
              Verified venues &amp; vendors
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#9c8e79]">
              Only admin-approved verified partners from Eventalogy are shown
              {city && !cityUnknown ? ` in ${city}` : ""}
              {guestCount ? ` · up to ${guestCount} guests` : ""}
              {eventValue ? ` · budget ${formatShortInr(eventValue)}` : ""}. Select as many as you
              like.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-[#3a3024] px-2.5 py-1.5 text-[10px] font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {renderSection(
            "Venues",
            "Verified lawns, halls and hotels matched to your city, guest count and budget.",
            venues,
            venueError,
            <Building2 className="h-3.5 w-3.5 text-[#d6b25e]" />
          )}
          {renderSection(
            "Vendors",
            "Verified decor, catering, lighting, sound and production crews.",
            vendors,
            vendorError,
            <Store className="h-3.5 w-3.5 text-[#d6b25e]" />
          )}
        </div>

        {/* Add your own contact */}
        <div className="mt-5 rounded-2xl border border-[#3b3123] bg-[#15110d] p-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f1e4cc]">
            <Plus className="h-3.5 w-3.5 text-[#d6b25e]" /> Add your own vendor / venue contact
          </p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-[#8f8069]">
            Know someone you want to work with? Add unlimited contacts — our team reviews each one.
            Your submitted contacts and their status appear below.
          </p>

          <div className="mt-3 flex gap-1.5">
            {(["vendor", "venue"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => switchLeadType(type)}
                className={`rounded-full border px-3 py-1.5 text-[10.5px] font-semibold capitalize transition ${
                  leadType === type
                    ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                    : "border-[#3a3024] bg-[#120f0c] text-[#b8aa93] hover:border-[#c9a24f]"
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <form onSubmit={submitLead} className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className={LABEL}>Business / venue name</span>
              <input
                type="text"
                value={businessName}
                onChange={(event) => setBusinessName(event.target.value)}
                maxLength={120}
                placeholder={leadType === "venue" ? "e.g. Shree Ram Lawn" : "e.g. Sharma Decorators"}
                className={FIELD}
                disabled={leadBusy}
              />
            </label>
            <label className="block">
              <span className={LABEL}>Category</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={FIELD}
                disabled={leadBusy}
              >
                <option value="" className="bg-[#15110d]">
                  Choose a category
                </option>
                {categoryOptions.map((option) => (
                  <option key={option} value={option} className="bg-[#15110d]">
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>Contact person</span>
              <input
                type="text"
                value={contactPerson}
                onChange={(event) => setContactPerson(event.target.value)}
                maxLength={80}
                placeholder="Name"
                className={FIELD}
                disabled={leadBusy}
              />
            </label>
            <label className="block">
              <span className={LABEL}>Phone / WhatsApp</span>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={20}
                placeholder="+91 98xxx xxxxx"
                className={FIELD}
                disabled={leadBusy}
              />
            </label>
            <label className="block">
              <span className={LABEL}>City</span>
              <input
                type="text"
                value={leadCity}
                onChange={(event) => setLeadCity(event.target.value)}
                maxLength={60}
                placeholder="City"
                className={FIELD}
                disabled={leadBusy}
              />
            </label>
            <label className="block">
              <span className={LABEL}>Notes (optional)</span>
              <input
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={240}
                placeholder="Why them, approximate price…"
                className={FIELD}
                disabled={leadBusy}
              />
            </label>
            {leadError && (
              <p className="sm:col-span-2 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[10.5px] text-[#ffb4bc]">
                {leadError}
              </p>
            )}
            {leadSuccess && (
              <p className="sm:col-span-2 rounded-xl border border-[#2b4a36] bg-[#12241a] px-3 py-2 text-[10.5px] text-[#8fe3b3]">
                {leadSuccess}
              </p>
            )}
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={leadBusy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3.5 py-2 text-[11px] font-bold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-50"
              >
                {leadBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Add contact
              </button>
            </div>
          </form>

          <div className="mt-4 border-t border-[#2a231a] pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                My submitted contacts
              </p>
              <button
                type="button"
                onClick={() => void loadLeads()}
                disabled={leadsLoading}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c9a24f] hover:text-[#f2d593] disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${leadsLoading ? "animate-spin" : ""}`} /> Refresh
              </button>
            </div>
            {leadsError ? (
              <p className="mt-2 rounded-xl border border-[#3a3024] bg-[#120f0c] px-3 py-2 text-[10.5px] leading-relaxed text-[#b8aa93]">
                {leadsError}
              </p>
            ) : leads.length === 0 ? (
              <p className="mt-2 text-[10.5px] text-[#7d705e]">
                {leadsLoading ? "Loading…" : "No contacts submitted yet."}
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {leads.map((lead) => (
                  <div
                    key={lead.id || `${lead.businessName}-${lead.phone}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-[#e8dcc8]">
                        {lead.businessName}
                        <span className="ml-1.5 rounded-full border border-[#3a3024] px-1.5 text-[9px] font-medium uppercase text-[#9c8e79]">
                          {lead.type}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-[#8f8069]">
                        {[lead.category, lead.contactPerson, lead.city, lead.phone]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusTone(lead.status)}`}
                    >
                      {statusLabel(lead.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#2c251c] bg-[#0f0c09] px-3 py-2 text-[10.5px] text-[#b8aa93]">
          {selectedIds.length > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3 w-3 text-[#d6b25e]" />
              {selectedIds.length} selected: {selectedNames.slice(0, 4).join(", ")}
              {selectedNames.length > 4 ? ` +${selectedNames.length - 4} more` : ""}
              {eventValue ? (
                <span className="ml-1 inline-flex items-center gap-0.5 text-[#8f8069]">
                  · budget {formatInr(eventValue)}
                </span>
              ) : null}
            </span>
          ) : (
            <span>No partners selected yet — optional, you can continue without picking any.</span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="rounded-xl border border-[#3a3024] px-3.5 py-2 text-[11px] font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2 text-xs font-bold text-[#1b1308] transition hover:brightness-105"
          >
            Continue <Check className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
