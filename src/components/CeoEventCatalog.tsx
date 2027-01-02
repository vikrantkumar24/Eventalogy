"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Cake,
  Heart,
  Search,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";

interface CeoCategory {
  id: string;
  label: string;
  shortLabel: string;
  note: string;
  icon: typeof Briefcase;
  accentBg: string;
  accentText: string;
  items: string[];
}

export const CEO_EVENT_CATEGORIES: CeoCategory[] = [
  {
    id: "corporate",
    label: "Corporate Events",
    shortLabel: "Corporate",
    note: "Launches, summits, retreats, meetings and business gatherings.",
    icon: Briefcase,
    accentBg: "bg-amber-50",
    accentText: "text-amber-700",
    items: [
      "Product Launch Event",
      "Store Launch Event",
      "Annual General Meeting",
      "Award Ceremony",
      "Corporate Retreat",
      "Dealer Meet",
      "Corporate Training",
      "Team Building Event",
      "Business Conference",
      "Networking Event",
    ],
  },
  {
    id: "weddings",
    label: "Weddings",
    shortLabel: "Weddings",
    note: "From intimate budget weddings to luxury destination celebrations.",
    icon: Heart,
    accentBg: "bg-rose-50",
    accentText: "text-rose-700",
    items: [
      "Destination Wedding",
      "Luxury Wedding",
      "Budget Wedding",
      "Theme Wedding",
      "Traditional Wedding",
      "Beach Wedding",
      "Hill Station Wedding",
    ],
  },
  {
    id: "sports",
    label: "Sports Event",
    shortLabel: "Sports",
    note: "Ground operations and production for indoor, outdoor and esports.",
    icon: Trophy,
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    items: ["Indoor Sports", "Outdoor Sports", "Esport"],
  },
  {
    id: "birthdays",
    label: "Birthday Parties",
    shortLabel: "Birthdays",
    note: "Kids, milestone, themed and surprise birthday celebrations.",
    icon: Cake,
    accentBg: "bg-sky-50",
    accentText: "text-sky-700",
    items: [
      "Birthday Party - Kids",
      "Birthday Party - Adults",
      "Birthday Party - Milestone",
      "Themed Birthday Party",
      "Surprise Party",
    ],
  },
  {
    id: "other",
    label: "Other Event Areas we focus on",
    shortLabel: "Other Areas",
    note: "Govt & civic events, traditional rituals, festivals, expos and live shows.",
    icon: Sparkles,
    accentBg: "bg-violet-50",
    accentText: "text-violet-700",
    items: [
      "Award/Recognition Ceremony",
      "Public Awareness Campaign",
      "Official Inauguration",
      "Election Campaign Event",
      "Government Festival Event",
      "Havan Ceremony",
      "Satsang/Kirtan Arrangements",
      "Chautha/Tehravin/Shraddh Ceremony Arrangement",
      "Religious Yatra Service",
      "Funeral Service",
      "Memorial Meet",
      "Baby Shower/Mundan Ceremony",
      "Naming Ceremony",
      "Annaprashan",
      "Puja Event",
      "Holi Celebration",
      "Diwali Celebration",
      "Christmas Events",
      "New Year Parties",
      "Navratri & Dandiya",
      "Eid & Ramadan Events",
      "Cultural Exhibition",
      "Trade Expo",
      "Property Expo",
      "Art & Craft Expo",
      "Live Concerts",
      "Stand-up Comedy",
      "Talent Shows",
      "Celebrity Meet & Greet",
      "DJ Nights",
      "Theatre & Plays",
    ],
  },
];

const TOTAL_ITEMS = CEO_EVENT_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0);
const QUICK_SEARCH_CHIPS = ["Destination Wedding", "Product Launch", "Esport", "Puja", "Live Concerts"];

export default function CeoEventCatalog() {
  const [activeTab, setActiveTab] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CEO_EVENT_CATEGORIES.filter((cat) => activeTab === "all" || cat.id === activeTab)
      .map((cat) => ({
        ...cat,
        items: q ? cat.items.filter((item) => item.toLowerCase().includes(q)) : cat.items,
      }))
      .filter((cat) => cat.items.length > 0);
  }, [activeTab, query]);

  const matchCount = filteredGroups.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <>
      {/* ── Google-Style Centered Product Hero + Instant Omnibox ──────────── */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-surface pb-12 pt-14 sm:pb-16 sm:pt-20 lg:pb-20 lg:pt-24">
        <div className="pointer-events-none absolute inset-0 tech-grid-light" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 420px at 50% 0%, rgba(212,175,55,0.16) 0%, transparent 68%)",
          }}
        />
        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p className="font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
            Our Services · {TOTAL_ITEMS} Event Types · 18 Execution Services
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-textPrimary sm:text-5xl lg:text-[3.6rem]">
            A complete suite of{" "}
            <span className="gradient-text">event services.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl font-outfit text-sm leading-relaxed text-textSecondary sm:text-base">
            Your mind is a beautiful canvas, and we help your creative vision take shape — from
            intimate rituals and milestone birthdays to summits, sports leagues and live concerts.
          </p>

          {/* Centered Google-style Search Omnibox */}
          <div className="mx-auto mt-8 max-w-2xl">
            <div className="relative flex items-center rounded-full border border-ink/15 bg-white p-1.5 shadow-[0_12px_36px_-18px_rgba(20,21,24,0.28)] transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
              <Search className="ml-4 h-5 w-5 shrink-0 text-textMuted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (activeTab !== "all" && e.target.value.trim()) setActiveTab("all");
                }}
                aria-label="Search all 56 event types"
                placeholder="What are you planning? Search 56 event types..."
                className="w-full bg-transparent px-3.5 py-2.5 font-outfit text-sm text-textPrimary placeholder:text-textMuted focus:outline-none sm:text-base"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="mr-1 rounded-full p-2 text-textMuted hover:bg-background hover:text-textPrimary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <a
                href="#event-categories"
                className="gradient-cta shrink-0 rounded-full px-5 py-2.5 text-xs font-bold text-white transition sm:text-sm"
              >
                Explore
              </a>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="font-outfit text-[11px] font-semibold text-textMuted">Popular:</span>
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setQuery(chip);
                    setActiveTab("all");
                    document
                      .getElementById("event-categories")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="rounded-full border border-ink/12 bg-background px-3 py-1 font-outfit text-[11px] font-semibold text-textSecondary transition hover:border-accent hover:bg-white hover:text-textPrimary"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* 5 Google Workspace–style Category Selector Tiles */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CEO_EVENT_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(isSelected ? "all" : cat.id);
                    setQuery("");
                    document
                      .getElementById("event-categories")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`group flex flex-col items-start gap-2.5 rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-accent bg-[#FFF8E7] shadow-sm"
                      : "border-ink/10 bg-white hover:border-accent/50 hover:shadow-soft"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${cat.accentBg} ${cat.accentText}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-textPrimary">
                      {cat.shortLabel}
                    </p>
                    <p className="font-outfit text-[11px] text-textMuted">
                      {cat.items.length} event types
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Google Material-Clean Directory Results ─────────────────────────── */}
      <section
        id="event-categories"
        className="scroll-mt-20 border-b border-ink/10 bg-background py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Underline Tabs */}
          <div className="flex flex-col justify-between gap-4 border-b border-ink/10 sm:flex-row sm:items-end">
            <div
              role="tablist"
              aria-label="Filter event categories"
              className="flex flex-nowrap items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "all"}
                onClick={() => setActiveTab("all")}
                className={`shrink-0 whitespace-nowrap border-b-2 pb-3 font-outfit text-xs font-bold transition sm:text-sm ${
                  activeTab === "all"
                    ? "border-accent-dark text-textPrimary"
                    : "border-transparent text-textMuted hover:text-textPrimary"
                }`}
              >
                All <span className="ml-1 font-mono text-[11px] opacity-70">{TOTAL_ITEMS}</span>
              </button>
              {CEO_EVENT_CATEGORIES.map((cat) => {
                const selected = activeTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(cat.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 pb-3 font-outfit text-xs font-bold transition sm:text-sm ${
                      selected
                        ? "border-accent-dark text-textPrimary"
                        : "border-transparent text-textMuted hover:text-textPrimary"
                    }`}
                  >
                    {cat.shortLabel}
                    <span className="ml-1 font-mono text-[11px] opacity-70">
                      {cat.items.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {query && (
              <p className="pb-2.5 font-outfit text-xs font-medium text-textMuted">
                {matchCount} match{matchCount === 1 ? "" : "es"} for &ldquo;{query}&rdquo;
              </p>
            )}
          </div>

          {filteredGroups.length === 0 ? (
            <div className="py-14 text-center">
              <p className="font-display text-lg font-bold text-textPrimary">
                No exact match for &ldquo;{query}&rdquo;
              </p>
              <p className="mt-1 font-outfit text-sm text-textSecondary">
                Plan it directly with Stud AI in under a minute.
              </p>
              <Link
                href={`/?brief=${encodeURIComponent(query.trim())}#quick-brief`}
                className="gradient-cta mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold text-white"
              >
                <span>Plan &ldquo;{query.trim()}&rdquo;</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-ink/10 pt-2">
              {filteredGroups.map((category) => {
                const Icon = category.icon;
                return (
                  <div key={category.id} className="py-8">
                    <div className="mb-4 flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${category.accentBg} ${category.accentText}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-extrabold tracking-tight text-textPrimary">
                          {category.label}
                        </h2>
                        <p className="font-outfit text-xs text-textSecondary">{category.note}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                      {category.items.map((item) => (
                        <Link
                          key={item}
                          href={`/?brief=${encodeURIComponent(item)}#quick-brief`}
                          className="group flex items-center justify-between gap-2 border-b border-ink/[0.08] py-3 font-outfit text-[13.5px] font-medium text-textPrimary transition-colors hover:border-accent hover:text-accent-dark"
                        >
                          <span className="truncate">{item}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-textMuted opacity-60 transition group-hover:translate-x-0.5 group-hover:text-accent-dark group-hover:opacity-100" />
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
