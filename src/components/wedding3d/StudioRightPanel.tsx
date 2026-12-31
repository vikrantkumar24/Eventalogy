"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Crosshair,
  ImagePlus,
  Lock,
  LockOpen,
  MessageSquare,
  RotateCcw,
  RotateCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import type { ChatMessage, DesignObject, DesignPlan } from "./types";
import { computeBudgetSummary, formatInrFromPaise, formatQuantity } from "./budget";

interface StudioRightPanelProps {
  tab: "chat" | "properties" | "budget";
  onTabChange: (tab: "chat" | "properties" | "budget") => void;
  plan: DesignPlan | null;
  selected: DesignObject | null;
  chatMessages: ChatMessage[];
  chatBusy: boolean;
  chatInput: string;
  onChatInputChange: (value: string) => void;
  onSendChat: (text?: string) => void;
  chatImages?: Array<{ id: string; name: string; previewUrl: string }>;
  onAddChatImages?: (files: File[]) => void;
  onRemoveChatImage?: (id: string) => void;
  saving: boolean;
  onPatchSelected: (
    patch: Partial<Pick<DesignObject, "x" | "y" | "width" | "depth" | "heightM" | "rotation" | "label">>
  ) => void;
  onRotateSelected: (delta: number) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onToggleLock: () => void;
  onFocusSelected: () => void;
}

function chatSuggestionsFor(plan: DesignPlan | null): string[] {
  const type = plan?.eventType || "wedding";
  if (type === "concert_festival") {
    return [
      "Add a line array speaker near the stage",
      "Add crowd barricades in front of the stage",
      "Add a lighting truss near the stage",
      "Add a food stall near the entrance",
      "Show guest flow",
      "Review my plan",
      "What's the budget?",
    ];
  }
  if (type === "campus_event") {
    return [
      "Add a registration desk near the entrance",
      "Add a festival banner near the stage",
      "Add a podium near the stage",
      "Add a food stall near the seating",
      "Open 2D drawings",
      "Review my plan",
      "What's the budget?",
    ];
  }
  if (type === "corporate_conference") {
    return [
      "Add a podium near the stage",
      "Decorate the stage with a LED wall and truss lights",
      "Add a lounge sofa on the left side",
      "Set up sound and show the sound map",
      "Open 2D drawings",
      "Review my plan",
      "What's the budget?",
    ];
  }
  if (type === "birthday") {
    return [
      "Decorate the stage with a balloon arch",
      "Add a cake table near the stage",
      "Add a DJ booth near the stage",
      "Show guest flow",
      "Open 2D drawings",
      "Review my plan",
      "What's the budget?",
    ];
  }
  return [
    "Add a mehendi swing on the left side",
    "Add a haldi backdrop near the stage",
    "Add 2 round tables near the entrance",
    "Set up sound and show the sound map",
    "Open 2D drawings",
    "Review my plan",
      "What's the budget?",
  ];
}

function InspectorField({
  label,
  value,
  unit,
  step = 0.25,
  min,
  max,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  const initialText = String(Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
  const [text, setText] = useState(initialText);
  const textRef = useRef(initialText);
  const lastCommittedRef = useRef(value);
  useEffect(() => {
    const next = String(Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
    textRef.current = next;
    lastCommittedRef.current = value;
    setText(next);
  }, [value]);
  const commit = () => {
    const parsed = Number(textRef.current);
    if (!Number.isFinite(parsed)) {
      const reset = String(lastCommittedRef.current);
      textRef.current = reset;
      setText(reset);
      return;
    }
    if (parsed === lastCommittedRef.current) return;
    lastCommittedRef.current = parsed;
    onCommit(parsed);
  };
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#a3947e]">
        {label}
        {unit && <span className="font-normal text-[#736756]">{unit}</span>}
      </span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        value={text}
        onChange={(event) => {
          textRef.current = event.target.value;
          setText(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit();
            (event.target as HTMLInputElement).blur();
          } else if (event.key === "Escape") {
            const reset = String(Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
            textRef.current = reset;
            setText(reset);
            (event.target as HTMLInputElement).blur();
          }
        }}
        className="w-full rounded-lg border border-[#3a3024] bg-[#0f0c09] px-2.5 py-2 text-xs text-[#f4eee2] outline-none focus:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-45"
      />
    </label>
  );
}

function BudgetTab({ plan }: { plan: DesignPlan | null }) {
  const summary = computeBudgetSummary(plan);
  if (!plan) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#17120e] p-4 text-xs leading-relaxed text-[#a99b85]">
          Open a plan to see its preliminary budget from the saved BOM and catalog prices.
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
      <div className="rounded-2xl border border-[#3a3024] bg-[#19140f] p-3.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a8b74]">Preliminary budget</p>
        <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-[#fbf3e3]">
          {summary.pricedCount > 0 ? formatInrFromPaise(summary.pricedTotalPaise) : "No priced items yet"}
        </p>
        <p className="mt-0.5 text-[11px] text-[#a99b85]">
          {summary.pricedCount} priced catalog line{summary.pricedCount === 1 ? "" : "s"} ·{" "}
          {summary.unpricedCount > 0 ? (
            <span className="font-semibold text-[#f0c47a]">
              {summary.unpricedCount} need{summary.unpricedCount === 1 ? "s" : ""} a confirmed quote
            </span>
          ) : (
            <span className="font-semibold text-[#8fe3b3]">all lines priced</span>
          )}
        </p>
      </div>

      {summary.lines.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-[#3a3024] bg-[#17120e] p-4 text-xs leading-relaxed text-[#a99b85]">
          No BOM lines yet. Verified catalog equipment added to the plan appears here with its real catalog price.
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {summary.lines.map((line) => (
            <div key={line.key} className="rounded-xl border border-[#2e261d] bg-[#19140f] px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#efe4d1]" title={line.label}>
                    {line.label}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#8e806b]">
                    {formatQuantity(line)}
                    {line.isPriced && line.unitPricePaise !== null
                      ? ` · ${formatInrFromPaise(line.unitPricePaise)} each`
                      : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  {line.isPriced ? (
                    <p className="text-xs font-bold text-[#f4dca4]">{formatInrFromPaise(line.lineTotalPaise)}</p>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#654d25] bg-[#261d11] px-2 py-0.5 text-[9.5px] font-bold text-[#f0c47a]">
                      {line.pricingStatus === "missing_catalog_price" ? "Quote needed" : "Planning estimate"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 rounded-2xl border border-[#3a3024] bg-[#15110d] p-3 text-[10px] leading-relaxed text-[#8f816c]">
        <p>
          Preliminary BOM from this saved plan and verified catalog prices only. Not a quotation. Unpriced
          lines are never counted as ₹0 — confirm them with the vendor or add a catalog price.
        </p>
        {summary.missingCatalogPriceCount > 0 && (
          <p className="mt-1">
            {summary.missingCatalogPriceCount} catalog line{summary.missingCatalogPriceCount === 1 ? "" : "s"}{" "}
            missing a price and {summary.solverEstimateCount} solver planning estimate
            {summary.solverEstimateCount === 1 ? "" : "s"}.
          </p>
        )}
      </div>
    </div>
  );
}

export default function StudioRightPanel({
  tab,
  onTabChange,
  plan,
  selected,
  chatMessages,
  chatBusy,
  chatInput,
  onChatInputChange,
  onSendChat,
  chatImages = [],
  onAddChatImages,
  onRemoveChatImage,
  saving,
  onPatchSelected,
  onRotateSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onToggleLock,
  onFocusSelected,
}: StudioRightPanelProps) {
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const [labelText, setLabelText] = useState("");

  useEffect(() => {
    if (tab === "chat") {
      chatEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [chatMessages, chatBusy, tab]);

  useEffect(() => {
    setLabelText(selected?.label || "");
  }, [selected?.id, selected?.label]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#120f0c]">
      <div className="flex shrink-0 border-b border-[#2a231a]">
        <button
          type="button"
          onClick={() => onTabChange("chat")}
          className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-3 text-xs font-bold transition ${
            tab === "chat"
              ? "border-b-2 border-[#d6b25e] text-[#f5ecdc]"
              : "border-b-2 border-transparent text-[#8d7f6b] hover:text-[#d8cbb8]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" /> Design Chat
        </button>
        <button
          type="button"
          onClick={() => onTabChange("properties")}
          className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-3 text-xs font-bold transition ${
            tab === "properties"
              ? "border-b-2 border-[#d6b25e] text-[#f5ecdc]"
              : "border-b-2 border-transparent text-[#8d7f6b] hover:text-[#d8cbb8]"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" /> Properties
          {selected && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-[#d6b25e]" />}
        </button>
        <button
          type="button"
          onClick={() => onTabChange("budget")}
          className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-3 text-xs font-bold transition ${
            tab === "budget"
              ? "border-b-2 border-[#d6b25e] text-[#f5ecdc]"
              : "border-b-2 border-transparent text-[#8d7f6b] hover:text-[#d8cbb8]"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" /> Budget
        </button>
      </div>

      {tab === "chat" ? (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
            {chatMessages.length === 0 && (
              <div className="rounded-2xl border border-[#2e261c] bg-[#19140f] p-3.5 text-xs leading-relaxed text-[#bfb19b]">
                <p className="flex items-center gap-1.5 font-bold text-[#edd8a7]">
                  <Bot className="h-4 w-4 text-[#d6b25e]" /> 3D planning assistant
                </p>
                <p className="mt-1.5">
                  Tell me what to add, move or remove in your own words. Quick commands run instantly and
                  free-form requests go to the AI assistant, which checks collisions, aisles, exits and
                  safe spacing before saving. For example: “add a mehendi swing near the stage”.
                  Attach 1–3 reference images below to create a new reusable custom component.
                </p>
              </div>
            )}
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "rounded-br-md bg-gradient-to-br from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
                      : "rounded-bl-md border border-[#2f271d] bg-[#1a1510] text-[#d9cebc]"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {chatBusy && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-[#2f271d] bg-[#1a1510] px-3 py-2 text-xs text-[#b5a68f]">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#d6b25e]" />
                  Working on the plan…
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="shrink-0 border-t border-[#2a231a] p-3">
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {chatSuggestionsFor(plan).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={chatBusy || saving || !plan}
                  onClick={() => onSendChat(suggestion)}
                  className="shrink-0 rounded-full border border-[#3a3024] bg-[#1a1510] px-2.5 py-1 text-[10px] font-medium text-[#c5b69f] transition hover:border-[#c9a24f] hover:text-[#f2e5cb] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            {chatImages.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#16120d] p-2">
                {chatImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative h-12 w-12 overflow-hidden rounded-lg border border-[#3a3024] bg-[#0f0c09]"
                    title={img.name}
                  >
                    <img src={img.previewUrl} alt={img.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => onRemoveChatImage?.(img.id)}
                      aria-label={`Remove ${img.name}`}
                      className="absolute right-0.5 top-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-[#ffd6d9] transition hover:bg-[#5c2a30]"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
                <span className="max-w-[150px] text-[9.5px] leading-snug text-[#b9a98f]">
                  Reference {chatImages.length === 1 ? "image" : "images"} · custom component mode
                </span>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-[#3a3024] bg-[#0f0c09] p-2 focus-within:border-[#c9a24f]">
              <input
                ref={chatImageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(event) => {
                  const files = Array.from(event.target.files || []);
                  if (files.length > 0) onAddChatImages?.(files);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => chatImageInputRef.current?.click()}
                disabled={!plan || chatBusy || saving || chatImages.length >= 3}
                aria-label="Attach reference images for custom component"
                title={
                  chatImages.length >= 3
                    ? "Up to 3 reference images per custom component request"
                    : "Attach 1–3 reference images to create a new custom component"
                }
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#3a3024] text-[#c9b992] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </button>
              <textarea
                rows={1}
                value={chatInput}
                onChange={(event) => onChatInputChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    onSendChat();
                  }
                }}
                placeholder={
                  !plan
                    ? "Create or open a plan first"
                    : chatImages.length > 0
                      ? "Describe the custom component to create from these images…"
                      : "Ask for a change… e.g. add 2 round tables"
                }
                disabled={!plan || chatBusy || saving}
                aria-label="Message the 3D planning assistant"
                className="max-h-24 min-h-[34px] flex-1 resize-none bg-transparent px-1.5 py-1.5 text-xs leading-relaxed text-[#f4eee2] placeholder:text-[#6c6050] outline-none disabled:cursor-not-allowed"
              />
              <button
                type="button"
                onClick={() => onSendChat()}
                disabled={!plan || chatBusy || saving || (!chatInput.trim() && chatImages.length === 0)}
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e0bb6c] to-[#c99a41] text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-2 text-[10px] leading-snug text-[#6d6150]">
              Changes save as plan revisions. Attach 1–3 reference images to create a custom component
              (saved to your Custom library; planning-only visual, no price). Lighting moods and style
              palettes change the 3D preview only.
            </p>
          </div>
        </>
      ) : tab === "budget" ? (
        <BudgetTab plan={plan} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
          {!selected ? (
            <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#17120e] p-4 text-xs leading-relaxed text-[#a99b85]">
              <p className="font-bold text-[#e8d7b4]">Select an item in 3D</p>
              <p className="mt-1.5">
                Click any table, stage, decor piece or counter to move it or edit its size, rotation and
                lock. Then open this tab for exact numbers.
              </p>
              <ul className="mt-3 space-y-1.5 text-[11px] text-[#8f816c]">
                <li>• Drag an item on the floor to move it (0.25m snap)</li>
                <li>• Press <kbd className="rounded bg-[#2a2218] px-1">R</kbd> to rotate 45° · <kbd className="rounded bg-[#2a2218] px-1">Shift+R</kbd> anticlockwise</li>
                <li>• Press <kbd className="rounded bg-[#2a2218] px-1">F</kbd> to focus · <kbd className="rounded bg-[#2a2218] px-1">Del</kbd> to remove</li>
              </ul>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[#3a3024] bg-[#19140f] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#f7f0e2]" title={selected.label}>
                      {selected.label}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[#9a8b74]">
                      {selected.layer} · {selected.type.replace(/_/g, " ")}
                      {selected.source === "user" ? " · freeform" : selected.source === "catalog" ? " · catalog" : ""}
                    </p>
                    {selected.type === "custom_component" && (
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#5c4a29] bg-[#211a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                        AI custom component · planning-only visual · no price
                      </p>
                    )}
                    {selected.metadata?.cc0 === true && (
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#2f5c4b] bg-[#12261f] px-2 py-0.5 text-[9.5px] font-semibold text-[#8fe3c0]">
                        CC0 public-domain planning visual · no price
                      </p>
                    )}
                    {selected.metadata?.planningOnly === true &&
                      selected.metadata?.cc0 !== true &&
                      selected.type !== "custom_component" && (
                        <p className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#5c4a29] bg-[#211a10] px-2 py-0.5 text-[9.5px] font-semibold text-[#e6c27a]">
                          Planning-only {selected.layer === "rigging" ? "rigging" : "staging"} visual · no price · not for fabrication
                        </p>
                      )}
                  </div>
                  {selected.locked && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#6f5730] bg-[#2a2012] px-2 py-0.5 text-[10px] font-bold text-[#e6c27a]">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  )}
                </div>
                <label className="mt-3 block">
                  <span className="mb-1 block text-[10px] font-semibold text-[#a3947e]">Label</span>
                  <input
                    type="text"
                    value={labelText}
                    disabled={!!selected.locked || saving}
                    onChange={(event) => setLabelText(event.target.value)}
                    onBlur={() => {
                      const next = labelText.trim();
                      if (next && next !== selected.label) onPatchSelected({ label: next });
                      else setLabelText(selected.label);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                    }}
                    className="w-full rounded-lg border border-[#3a3024] bg-[#0f0c09] px-2.5 py-2 text-xs text-[#f4eee2] outline-none focus:border-[#c9a24f] disabled:opacity-45"
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-[#3a3024] bg-[#19140f] p-3.5">
                <p className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a8b74]">Position &amp; size</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <InspectorField
                    label="X (left → right)"
                    unit="m"
                    value={selected.x}
                    min={0}
                    max={plan?.room.widthM ?? 100}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ x: value })}
                  />
                  <InspectorField
                    label="Y (stage → entrance)"
                    unit="m"
                    value={selected.y}
                    min={0}
                    max={plan?.room.lengthM ?? 100}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ y: value })}
                  />
                  <InspectorField
                    label="Width"
                    unit="m"
                    value={selected.width}
                    min={0.1}
                    max={(plan?.room.widthM ?? 100) * 1.5}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ width: value })}
                  />
                  <InspectorField
                    label="Depth"
                    unit="m"
                    value={selected.depth}
                    min={0.1}
                    max={(plan?.room.lengthM ?? 100) * 1.5}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ depth: value })}
                  />
                  <InspectorField
                    label="Height"
                    unit="m"
                    value={selected.heightM ?? 1}
                    min={0.05}
                    max={plan?.room.openSky ? 12 : Math.max(2, plan?.room.ceilingHeightM ?? 4.5)}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ heightM: value })}
                  />
                  <InspectorField
                    label="Rotation"
                    unit="deg"
                    step={15}
                    value={selected.rotation ?? 0}
                    min={0}
                    max={360}
                    disabled={!!selected.locked || saving}
                    onCommit={(value) => onPatchSelected({ rotation: ((value % 360) + 360) % 360 })}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!!selected.locked || saving}
                    onClick={() => onRotateSelected(-15)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> 15° left
                  </button>
                  <button
                    type="button"
                    disabled={!!selected.locked || saving}
                    onClick={() => onRotateSelected(15)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    15° right <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!!selected.locked || saving}
                    onClick={() => onRotateSelected(-45)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> 45° left
                  </button>
                  <button
                    type="button"
                    disabled={!!selected.locked || saving}
                    onClick={() => onRotateSelected(45)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    45° right <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onFocusSelected}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#1c1610] px-3 py-2.5 text-xs font-semibold text-[#dfd3c0] transition hover:border-[#c9a24f]"
                >
                  <Crosshair className="h-3.5 w-3.5 text-[#d6b25e]" /> Focus
                </button>
                <button
                  type="button"
                  onClick={onToggleLock}
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#1c1610] px-3 py-2.5 text-xs font-semibold text-[#dfd3c0] transition hover:border-[#c9a24f] disabled:opacity-50"
                >
                  {selected.locked ? (
                    <>
                      <Unlock className="h-3.5 w-3.5 text-[#d6b25e]" /> Unlock
                    </>
                  ) : (
                    <>
                      <LockOpen className="h-3.5 w-3.5 text-[#d6b25e]" /> Lock
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onDuplicateSelected}
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#1c1610] px-3 py-2.5 text-xs font-semibold text-[#dfd3c0] transition hover:border-[#c9a24f] disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5 text-[#d6b25e]" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={onDeleteSelected}
                  disabled={saving || !!selected.locked}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#5c2a30] bg-[#261416] px-3 py-2.5 text-xs font-semibold text-[#ffb2b9] transition hover:border-[#ff7c88] disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
              <p className="px-1 text-[10px] leading-relaxed text-[#746857]">
                Every move, rotation or resize is checked against room bounds, L-shape cut-outs, aisles,
                exit clearance, other objects and a 0.12m safe gap before saving.
              </p>
            </div>
          )}

          {plan && (
            <div className="mt-4 rounded-2xl border border-[#3a3024] bg-[#19140f] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a8b74]">Plan checks</p>
                {plan.validation?.passed ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#28553a] bg-[#13251a] px-2 py-0.5 text-[10px] font-bold text-[#86e6ae]">
                    <CheckCircle2 className="h-3 w-3" /> Clear
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#6b3a22] bg-[#2a1a12] px-2 py-0.5 text-[10px] font-bold text-[#ffbd8a]">
                    <AlertTriangle className="h-3 w-3" /> {plan.validation?.errorCount ?? 0} error{(plan.validation?.errorCount ?? 0) === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#93856f]">
                {plan.seatedCapacity} seats planned for {plan.guestCount} guests · v{plan.version} r{plan.revision}
              </p>
              {!plan.validation?.passed && plan.validation?.issues?.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {plan.validation.issues.slice(0, 6).map((issue, index) => (
                    <li
                      key={`${issue.code}-${index}`}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                        issue.severity === "error"
                          ? "border-[#5c2a30] bg-[#241315] text-[#f2b6bc]"
                          : "border-[#5a4526] bg-[#221b10] text-[#e7cd9b]"
                      }`}
                    >
                      {issue.message}
                    </li>
                  ))}
                </ul>
              )}
              {plan.validation?.issues?.length > 6 && (
                <p className="mt-1.5 text-[10px] text-[#7d705e]">+{plan.validation.issues.length - 6} more in the plan report.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
