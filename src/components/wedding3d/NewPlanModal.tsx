"use client";

import { useEffect, useState } from "react";
import { Briefcase, Building2, Cake, GraduationCap, Loader2, Music, Sparkles, Trees, X } from "lucide-react";
import {
  EVENT_PRESETS,
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "./presets";
import type { CreatePlanInput } from "./types";

function eventTypeIcon(id: EventTypeId) {
  if (id === "wedding") return Trees;
  if (id === "corporate_conference") return Briefcase;
  if (id === "birthday") return Cake;
  if (id === "concert_festival") return Music;
  return GraduationCap;
}

interface NewPlanModalProps {
  open: boolean;
  canClose: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (input: CreatePlanInput) => void;
}

const DEFAULT_INPUT: CreatePlanInput = {
  title: "Our Wedding",
  guestCount: 180,
  widthM: 28,
  lengthM: 18,
  ceilingHeightM: 7.5,
  openSky: false,
  layoutMode: "banquet",
  eventType: "wedding",
};

export default function NewPlanModal({ open, canClose, busy, error, onClose, onCreate }: NewPlanModalProps) {
  const [form, setForm] = useState<CreatePlanInput>(DEFAULT_INPUT);
  const [presetId, setPresetId] = useState<string>("palace");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(DEFAULT_INPUT);
    setPresetId("palace");
    setLocalError(null);
  }, [open]);

  if (!open) return null;

  const update = <K extends keyof CreatePlanInput>(key: K, value: CreatePlanInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setPresetId("");
    setLocalError(null);
  };

  const activeType: EventTypeId = EVENT_TYPE_OPTIONS.some((o) => o.id === form.eventType)
    ? (form.eventType as EventTypeId)
    : "wedding";
  const presetsForType = EVENT_PRESETS.filter((p) => p.eventType === activeType);

  const applyPreset = (id: string) => {
    const preset = EVENT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setForm({ ...preset.input });
    setPresetId(id);
    setLocalError(null);
  };

  const selectEventType = (type: EventTypeId) => {
    if (type === activeType) return;
    const firstPreset = EVENT_PRESETS.find((p) => p.eventType === type);
    if (firstPreset) {
      setForm({ ...firstPreset.input });
      setPresetId(firstPreset.id);
    } else {
      setForm((prev) => ({ ...prev, eventType: type }));
      setPresetId("");
    }
    setLocalError(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const title = form.title.trim() || "Event Plan";
    const guests = Math.round(Number(form.guestCount));
    const width = Number(form.widthM);
    const length = Number(form.lengthM);
    const ceiling = Number(form.ceilingHeightM);
    if (!title) return setLocalError("Give this plan a short title.");
    if (!Number.isFinite(guests) || guests < 1 || guests > 100000) return setLocalError("Guests must be between 1 and 100,000.");
    if (!Number.isFinite(width) || width < 3 || width > 500) return setLocalError("Room width must be between 3m and 500m.");
    if (!Number.isFinite(length) || length < 3 || length > 500) return setLocalError("Room depth must be between 3m and 500m.");
    if (!form.openSky && (!Number.isFinite(ceiling) || ceiling <= 0 || ceiling > 100)) {
      return setLocalError("Enter a ceiling height above 0m (up to 100m), or tick Open ground.");
    }
    setLocalError(null);
    onCreate({
      ...form,
      title,
      guestCount: guests,
      widthM: width,
      lengthM: length,
      ceilingHeightM: form.openSky ? 4.6 : ceiling,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-plan-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canClose && !busy) onClose();
      }}
    >
      <div className="relative my-6 w-full max-w-2xl rounded-3xl border border-[#3b3123] bg-[#15110d] p-6 text-[#f4eee2] shadow-2xl sm:p-7">
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="absolute right-4 top-4 rounded-full p-2 text-[#a19078] transition hover:bg-[#241d15] hover:text-white disabled:opacity-40"
            aria-label="Close new plan dialog"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="pr-8">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
            <Sparkles className="h-3.5 w-3.5" /> New event plan
          </p>
          <h2 id="new-plan-title" className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">
            Choose a starting point
          </h2>
          <p className="mt-1.5 text-sm text-[#a99c88]">
            Weddings, corporate summits, birthdays, concerts and campus programmes: we generate a safe
            layout first. Then drag pieces around, edit in 3D, or ask the AI assistant for changes.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5">
          {EVENT_TYPE_OPTIONS.map((option) => {
            const active = activeType === option.id;
            const TypeIcon = eventTypeIcon(option.id);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => selectEventType(option.id)}
                disabled={busy}
                title={option.hint}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#d6b25e] text-[#1a1308]"
                    : "border border-[#3a3024] bg-[#1a1510] text-[#cfc0a7] hover:border-[#c9a24f]"
                }`}
              >
                <TypeIcon className="h-3.5 w-3.5" /> {option.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {presetsForType.map((preset) => {
            const active = presetId === preset.id;
            const Icon = preset.input.openSky
              ? Trees
              : preset.eventType === "corporate_conference"
                ? Briefcase
                : preset.eventType === "birthday"
                  ? Cake
                  : preset.eventType === "concert_festival"
                    ? Music
                    : preset.eventType === "campus_event"
                      ? GraduationCap
                      : Building2;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                disabled={busy}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? "border-[#d6b25e] bg-[#251d13] shadow-[0_0_0_1px_rgba(214,178,94,0.35)]"
                    : "border-[#332b20] bg-[#1a1510] hover:border-[#6b5736]"
                }`}
              >
                <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${active ? "bg-[#d6b25e] text-[#1a1308]" : "bg-[#2a2218] text-[#d6b25e]"}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="mt-2.5 block text-sm font-bold text-[#f7f0e2]">{preset.name}</span>
                <span className="mt-1 block text-[11px] leading-snug text-[#a99c88]">{preset.blurb}</span>
                <span className="mt-2 block text-[10px] font-semibold uppercase tracking-wider text-[#c7a85f]">{preset.badge}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Plan title</span>
              <input
                type="text"
                value={form.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={120}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Guests</span>
              <input
                type="number"
                min={1}
                max={100000}
                value={form.guestCount}
                onChange={(event) => update("guestCount", Number(event.target.value))}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Seating style</span>
              <select
                value={form.layoutMode}
                onChange={(event) => update("layoutMode", event.target.value)}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
              >
                {LAYOUT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#15110d]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Room width (m) — left to right</span>
              <input
                type="number"
                min={3}
                max={500}
                step={0.5}
                value={form.widthM}
                onChange={(event) => update("widthM", Number(event.target.value))}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Room depth (m) — stage to entrance</span>
              <input
                type="number"
                min={3}
                max={500}
                step={0.5}
                value={form.lengthM}
                onChange={(event) => update("lengthM", Number(event.target.value))}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
              />
            </label>
            <label className={`block ${form.openSky ? "opacity-50" : ""}`}>
              <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Ceiling height (m)</span>
              <input
                type="number"
                min={2.2}
                max={100}
                step={0.1}
                disabled={form.openSky}
                value={form.ceilingHeightM}
                onChange={(event) => update("ceilingHeightM", Number(event.target.value))}
                className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f] disabled:cursor-not-allowed"
              />
            </label>
            <label className="flex items-center gap-2.5 self-end rounded-xl border border-[#332b20] bg-[#1a1510] px-3.5 py-2.5 text-sm text-[#d9cfbd]">
              <input
                type="checkbox"
                checked={form.openSky}
                onChange={(event) => update("openSky", event.target.checked)}
                className="h-4 w-4 accent-[#d6b25e]"
              />
              Open ground / open-sky venue
            </label>
          </div>

          {(localError || error) && (
            <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs leading-relaxed text-[#ffb4bc]">
              {localError || error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#2d261d] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-snug text-[#8e816e]">
              {activeType === "wedding"
                ? "Wedding stage uses a mandap. Exits, aisles and safe spacing are generated automatically and checked on every edit."
                : activeType === "corporate_conference"
                  ? "Corporate layouts use an LED stage with truss lighting. Exits, aisles and safe spacing are checked on every edit."
                  : activeType === "concert_festival"
                    ? "Concert layouts use a wide LED stage with line arrays and standing floors. Exits, aisles and safe spacing are checked on every edit."
                    : activeType === "campus_event"
                      ? "Campus layouts use a formal stage with lectern or expo booths. Exits, aisles and safe spacing are checked on every edit."
                      : "Birthday layouts use a balloon stage with a cake pedestal. Exits, aisles and safe spacing are checked on every edit."}
            </p>
            <div className="flex items-center justify-end gap-2">
              {canClose && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="rounded-xl border border-[#3d3325] px-4 py-2.5 text-sm font-semibold text-[#d6c9b4] transition hover:border-[#6b5736] disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {busy ? "Building 3D venue…" : "Create 3D event plan"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
