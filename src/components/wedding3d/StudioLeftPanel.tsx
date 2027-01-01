"use client";

import {
  Armchair,
  Box,
  Building2,
  Flower2,
  GripVertical,
  Layers,
  Lightbulb,
  Package,
  Palette,
  Plus,
  Search,
  Sparkles,
  Utensils,
  Zap,
} from "lucide-react";
import type { DesignPlan, LibraryCategory, LibraryItem } from "./types";
import { LIBRARY_CATEGORIES } from "./library";
import { PALETTES, getPalette, type DesignPaletteId } from "./palettes";

interface StudioLeftPanelProps {
  plan: DesignPlan | null;
  designs: DesignPlan[];
  library: LibraryItem[];
  search: string;
  onSearchChange: (value: string) => void;
  category: string;
  onCategoryChange: (value: string) => void;
  onSelectDesign: (designId: string) => void;
  onNewPlan: () => void;
  onAddItem: (item: LibraryItem) => void;
  onDragStart: (event: React.DragEvent, item: LibraryItem) => void;
  onDragEnd: () => void;
  paletteId: string;
  onSelectPalette: (paletteId: DesignPaletteId) => void;
  saving: boolean;
}

const CATEGORY_ICON: Record<LibraryCategory, typeof Package> = {
  Structure: Building2,
  Staging: Layers,
  Seating: Armchair,
  Catering: Utensils,
  Production: Lightbulb,
  Power: Zap,
  Decor: Flower2,
  CC0: Box,
  Catalog: Package,
  Custom: Sparkles,
};

const CATEGORY_COLOR: Record<LibraryCategory, string> = {
  Structure: "text-[#e6bf75] bg-[#2b2115]",
  Staging: "text-[#a8d8ff] bg-[#13202e]",
  Seating: "text-[#f0b6b6] bg-[#2e1b1d]",
  Catering: "text-[#f3d28b] bg-[#2c2414]",
  Production: "text-[#b7c6f5] bg-[#1b2030]",
  Power: "text-[#ffb08a] bg-[#2e1c14]",
  Decor: "text-[#eaa7c0] bg-[#2c1b26]",
  CC0: "text-[#8fe3c0] bg-[#12261f]",
  Catalog: "text-[#a9d7b5] bg-[#17261d]",
  Custom: "text-[#e8c98a] bg-[#2a1f12]",
};

function formatDate(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function StudioLeftPanel({
  plan,
  designs,
  library,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  onSelectDesign,
  onNewPlan,
  onAddItem,
  onDragStart,
  onDragEnd,
  paletteId,
  onSelectPalette,
  saving,
}: StudioLeftPanelProps) {
  const counts = new Map<string, number>();
  for (const item of library) counts.set(item.category, (counts.get(item.category) || 0) + 1);
  const activePalette = getPalette(paletteId);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#120f0c]">
      {/* Plan switcher */}
      <div className="border-b border-[#2a231a] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9c8d77]">Current plan</span>
          <button
            type="button"
            onClick={onNewPlan}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg border border-[#4d3d22] bg-[#221a10] px-2 py-1 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-50"
          >
            <Plus className="h-3 w-3" /> New
          </button>
        </div>
        {plan ? (
          <>
            <p className="mt-2 truncate text-sm font-bold text-[#f8f1e4]" title={plan.eventTitle || "Event plan"}>
              {plan.eventTitle || "Event plan"}
            </p>
            <p className="mt-0.5 text-[11px] text-[#9f917c]">
              {plan.room.openSky ? "Open sky" : "Indoor"} · {plan.room.widthM}m × {plan.room.lengthM}m ·{" "}
              {plan.guestCount} guests
            </p>
          </>
        ) : (
          <p className="mt-2 text-xs text-[#9f917c]">No plan open yet.</p>
        )}
        {designs.length > 0 && (
          <div className="mt-2.5">
            <label htmlFor="saved-plan-select" className="sr-only">
              Switch saved plan
            </label>
            <select
              id="saved-plan-select"
              value={plan?.designId || ""}
              onChange={(event) => {
                if (event.target.value) onSelectDesign(event.target.value);
              }}
              disabled={saving}
              className="w-full rounded-lg border border-[#332a20] bg-[#19140f] px-2.5 py-2 text-xs text-[#e7dccb] outline-none focus:border-[#c9a24f] disabled:opacity-60"
            >
              {!plan && <option value="">Choose a saved plan…</option>}
              {designs.map((d) => (
                <option key={d.designId} value={d.designId} className="bg-[#19140f]">
                  {d.eventTitle || "Untitled"} · {formatDate(d.updatedAt)} · v{d.version}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Style palette (preview only) */}
      <div className="border-b border-[#2a231a] px-3.5 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#9c8d77]">
            <Palette className="h-3 w-3 text-[#d6b25e]" /> Style palette
          </span>
          <span className="truncate text-[10px] font-semibold text-[#c7b28e]" title={activePalette.label}>
            {activePalette.label}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="Style palette">
          {PALETTES.map((palette) => {
            const active = activePalette.id === palette.id;
            return (
              <button
                key={palette.id}
                type="button"
                disabled={!plan || saving}
                onClick={() => onSelectPalette(palette.id)}
                title={`${palette.label} — ${palette.description} (preview only; does not change layout or BOM)`}
                aria-label={`Use ${palette.label} palette`}
                aria-pressed={active}
                className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                    : "border-[#332a20] bg-[#19140f] text-[#a99b85] hover:border-[#6b5736] hover:text-[#e8dcc7]"
                }`}
              >
                <span className="flex shrink-0 -space-x-1">
                  {palette.swatch.map((hex, index) => (
                    <span
                      key={index}
                      className="h-3 w-3 rounded-full border border-black/30"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <span className="min-w-0 truncate text-[9px] font-semibold leading-tight">{palette.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[9.5px] leading-snug text-[#756957]">
          Preview only. Saved with the plan; never changes geometry or BOM.
        </p>
      </div>

      {/* Library header */}
      <div className="border-b border-[#2a231a] px-3.5 pb-3 pt-3.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#9c8d77]">
            <Sparkles className="h-3 w-3 text-[#d6b25e]" /> Component library
          </span>
          <span className="text-[10px] text-[#7d705e]">{library.length} items</span>
        </div>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7e705c]" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search tables, mandap, bar…"
            aria-label="Search component library"
            className="w-full rounded-xl border border-[#332a20] bg-[#19140f] py-2 pl-8.5 pr-3 text-xs text-[#f2e9db] placeholder:text-[#6e6252] outline-none focus:border-[#c9a24f]"
            style={{ paddingLeft: "2rem" }}
          />
        </div>
        <div className="mt-2.5 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {LIBRARY_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            const count = cat.id === "all" ? library.length : counts.get(cat.id) || 0;
            if ((cat.id === "Catalog" || cat.id === "Custom") && count === 0) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? "bg-[#d6b25e] text-[#1a1308]"
                    : "bg-[#1c1610] text-[#a99b85] hover:bg-[#261e15] hover:text-[#e8dcc7]"
                }`}
              >
                {cat.label}
                {count > 0 && cat.id !== "all" ? ` ${count}` : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* Library list */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {library.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#3b3124] p-5 text-center text-xs leading-relaxed text-[#8f816c]">
            No components match that search. Try “table”, “arch”, “bar” or clear the search.
          </div>
        ) : (
          <div className="space-y-1.5">
            {library.map((item) => {
              const Icon = CATEGORY_ICON[item.category] || Package;
              return (
                <div
                  key={item.id}
                  draggable={!saving}
                  onDragStart={(event) => onDragStart(event, item)}
                  onDragEnd={onDragEnd}
                  className="group flex cursor-grab items-start gap-2.5 rounded-xl border border-[#2b241b] bg-[#19140f] p-2.5 transition hover:border-[#6f5933] hover:bg-[#1e1812] active:cursor-grabbing"
                  title={`Drag ${item.name} into the 3D venue`}
                >
                  <span className="mt-0.5 text-[#6f6250] group-hover:text-[#c9a24f]">
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${CATEGORY_COLOR[item.category] || "bg-[#241d15] text-[#d6b25e]"}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-bold text-[#f3ebdd]">{item.name}</p>
                      <button
                        type="button"
                        onClick={() => onAddItem(item)}
                        disabled={saving}
                        aria-label={`Add ${item.name} to plan`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#4c3d23] bg-[#251c11] px-1.5 py-0.5 text-[10px] font-bold text-[#e6c27a] transition hover:border-[#d6b25e] hover:bg-[#302414] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#938671]">
                      {item.width}m × {item.depth}m × {item.height}m
                      {item.equipmentId
                        ? " · verified catalog"
                        : item.metadata?.catalogComponentId
                          ? " · 3D catalog"
                          : item.category === "CC0"
                            ? " · CC0 · planning only"
                            : item.metadata?.planningOnly
                              ? " · planning only"
                              : ""}
                    </p>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#776b5a]">{item.description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-3 px-1 pb-1 text-center text-[10px] leading-relaxed text-[#6d6150]">
          Drag a card onto the floor, or press Add. Red ghost = blocked by collision, aisle, exit or safe spacing.
        </p>
      </div>
    </div>
  );
}
