"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Info,
  LayoutGrid,
  Loader2,
  MapPin,
  Puzzle,
  RefreshCw,
  Ruler,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  formatInr,
  formatShortInr,
  type AdvisorAction,
  type AdvisorAlternative,
  type AdvisorBudget,
  type AdvisorCheck,
  type AdvisorPriority,
  type AdvisorRoom,
  type AdvisorSeverity,
  type AdvisorSuggestion,
  type AdvisorSuggestionType,
  type PlanAdvisor,
} from "./studioApi";

export type ResolvedAdvisorAction =
  | { kind: "resize_room"; widthM: number; lengthM: number }
  | { kind: "change_layout"; layoutMode: string }
  | { kind: "reduce_guests"; guestCount: number };

/** Extract the safe, client-applicable part of a backend advisor action. */
export function resolveAdvisorAction(action?: AdvisorAction | null): ResolvedAdvisorAction | null {
  if (!action || !action.kind) return null;
  const params = action.params || {};
  const num = (value: unknown): number | undefined => {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : undefined;
  };
  const text = (value: unknown): string | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed || undefined;
  };
  if (action.kind === "resize_room") {
    const widthM = num(params.widthM ?? params.recommendedWidthM ?? params.width);
    const lengthM = num(params.lengthM ?? params.recommendedLengthM ?? params.length);
    if (widthM === undefined || lengthM === undefined || widthM <= 0 || lengthM <= 0) return null;
    return { kind: "resize_room", widthM, lengthM };
  }
  if (action.kind === "change_layout" || action.kind === "switch_layout") {
    const layoutMode = text(params.layoutMode ?? params.toLayout ?? params.toLayoutMode ?? params.layout);
    if (!layoutMode) return null;
    return { kind: "change_layout", layoutMode };
  }
  if (action.kind === "reduce_guests") {
    const guestCount = num(params.toGuests ?? params.guestCount ?? params.guests ?? params.recommendedGuests);
    if (guestCount === undefined || guestCount < 1) return null;
    return { kind: "reduce_guests", guestCount: Math.round(guestCount) };
  }
  return null;
}

export function advisorApplyLabel(resolved: ResolvedAdvisorAction): string {
  if (resolved.kind === "resize_room") return "Apply recommended room & regenerate options";
  if (resolved.kind === "change_layout") return "Apply layout & regenerate options";
  return "Apply guest count & regenerate options";
}

interface PlanAdvisorPanelProps {
  advisor: PlanAdvisor | null;
  loading?: boolean;
  error?: string | null;
  /** True when the server does not expose the advisor yet (404/501/offline). */
  unavailable?: boolean;
  onRefresh?: () => void;
  /** Compact spacing/fonts for sidebars and narrow cards. */
  compact?: boolean;
  className?: string;
  /** Called only on an explicit click on a safe suggestion action. */
  onApplySuggestion?: (suggestion: AdvisorSuggestion, resolved: ResolvedAdvisorAction) => void;
  /** Custom label for the default apply button. */
  applyLabel?: (resolved: ResolvedAdvisorAction) => string;
  /** Suggestion currently being applied (disables other apply buttons). */
  applyingId?: string | null;
  /** Replace the default apply button (e.g. with a link in Workspace). */
  renderApplyControl?: (resolved: ResolvedAdvisorAction, suggestion: AdvisorSuggestion) => ReactNode;
}

const CARD = "rounded-xl border border-[#2f281f] bg-[#110e0b]";

function formatMoney(value: number | undefined | null, currency?: string): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") return formatShortInr(value);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${code} ${Math.round(value).toLocaleString("en-IN")}`;
  }
}

function formatMoneyExact(value: number | undefined | null, currency?: string): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") return formatInr(value);
  return formatMoney(value, code);
}

function formatNumber(value: number | undefined | null, digits = 0): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

function formatParamValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(Math.round(value * 100) / 100);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.map(formatParamValue).filter(Boolean).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Human-readable text for a backend-suggested action (e.g. resize_room → "Resize room · 160 × 130 m"). */
export function describeAdvisorAction(action?: AdvisorAction | null): string | null {
  if (!action || !action.kind) return null;
  const params = action.params || {};
  const labelMap: Record<string, string> = {
    resize_room: "Resize room",
    change_layout: "Change layout",
    switch_layout: "Change layout",
    add_component: "Add pieces",
    add_components: "Add pieces",
    remove_component: "Remove pieces",
    adjust_budget: "Adjust budget",
    change_budget: "Adjust budget",
    add_upgrade: "Add 3D upgrade",
    enable_3d: "Enable 3D view",
  };
  const label = labelMap[action.kind] || titleCase(action.kind);

  const width = params.widthM ?? params.recommendedWidthM ?? params.width;
  const length = params.lengthM ?? params.recommendedLengthM ?? params.length;
  const layout = params.layoutMode ?? params.layout;
  const parts: string[] = [];

  if (action.kind === "resize_room" || (width !== undefined && length !== undefined)) {
    if (width !== undefined && length !== undefined) {
      parts.push(`${formatParamValue(width)} × ${formatParamValue(length)} m`);
    }
  }
  if (layout !== undefined) parts.push(titleCase(String(layout)));

  const handled = new Set([
    "width",
    "length",
    "widthM",
    "lengthM",
    "recommendedWidthM",
    "recommendedLengthM",
    "layout",
    "layoutMode",
  ]);
  for (const [key, value] of Object.entries(params)) {
    if (handled.has(key)) continue;
    const formatted = formatParamValue(value);
    if (!formatted) continue;
    const name = /guests/i.test(key)
      ? "guests"
      : /budget|value/i.test(key)
        ? key.toLowerCase().includes("value")
          ? "event value"
          : "budget"
        : key.replace(/([A-Z])/g, " $1").toLowerCase();
    parts.push(`${name} ${formatted}`);
  }
  return parts.length > 0 ? `${label} · ${parts.join(" · ")}` : label;
}

const SEVERITY_STYLE: Record<
  AdvisorSeverity,
  { label: string; wrap: string; chip: string; icon: ReactNode }
> = {
  error: {
    label: "Errors",
    wrap: "border-[#5a2f35] bg-[#1d1113]",
    chip: "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]",
    icon: <XCircle className="h-3.5 w-3.5 text-[#ff8f9b]" />,
  },
  warning: {
    label: "Warnings",
    wrap: "border-[#4d3d22] bg-[#19140d]",
    chip: "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]",
    icon: <AlertTriangle className="h-3.5 w-3.5 text-[#e6c27a]" />,
  },
  info: {
    label: "Notes",
    wrap: "border-[#2a2a33] bg-[#101014]",
    chip: "border-[#333345] bg-[#17171f] text-[#b9c2d6]",
    icon: <Info className="h-3.5 w-3.5 text-[#9fb3d9]" />,
  },
};

const PRIORITY_STYLE: Record<AdvisorPriority, { label: string; chip: string; order: number }> = {
  high: {
    label: "High priority",
    chip: "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]",
    order: 0,
  },
  medium: {
    label: "Medium priority",
    chip: "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]",
    order: 1,
  },
  low: {
    label: "Low priority",
    chip: "border-[#332b20] bg-[#17120e] text-[#a99b85]",
    order: 2,
  },
};

const TYPE_META: Record<
  AdvisorSuggestionType,
  { label: string; icon: ReactNode }
> = {
  room: { label: "Room size", icon: <Ruler className="h-3.5 w-3.5" /> },
  layout: { label: "Layout", icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  budget: { label: "Budget", icon: <Wallet className="h-3.5 w-3.5" /> },
  venue: { label: "Venue", icon: <MapPin className="h-3.5 w-3.5" /> },
  components: { label: "Components", icon: <Puzzle className="h-3.5 w-3.5" /> },
  upgrade: { label: "Upgrade / 3D", icon: <Sparkles className="h-3.5 w-3.5" /> },
};

function capacityTone(status?: string): string {
  const value = (status || "").toLowerCase();
  if (/(short|tight|insufficient|over|small|fail|exceed|cramp)/.test(value)) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (/(ok|good|fit|adequate|comfort|sufficient|pass)/.test(value)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
}

function RoomSummary({ room }: { room: AdvisorRoom }) {
  const hasRecommendedWidth =
    room.recommendedWidthM !== undefined && room.recommendedLengthM !== undefined;
  return (
    <div className="space-y-1.5">
      {hasRecommendedWidth && (
        <p className="text-[12px] font-semibold text-[#f7f0e2]">
          Recommended room:{" "}
          <span className="text-[#f2d593]">
            {formatNumber(room.recommendedWidthM, 1)} × {formatNumber(room.recommendedLengthM, 1)} m
          </span>
        </p>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-[#b8aa93]">
        {room.requiredAreaM2 !== undefined && (
          <span>
            Required area:{" "}
            <span className="font-semibold text-[#e8dcc8]">
              {formatNumber(room.requiredAreaM2)} m²
            </span>
          </span>
        )}
        {room.areaM2 !== undefined && (
          <span>
            Current room:{" "}
            <span className="font-semibold text-[#e8dcc8]">{formatNumber(room.areaM2)} m²</span>
          </span>
        )}
      </div>
      {room.capacityStatus && (
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${capacityTone(
            room.capacityStatus
          )}`}
        >
          Capacity: {titleCase(room.capacityStatus)}
        </span>
      )}
    </div>
  );
}

function BudgetSummary({ budget }: { budget: AdvisorBudget }) {
  const hasRange = budget.estimatedMin !== undefined || budget.estimatedMax !== undefined;
  const status = (budget.status || "").toLowerCase();
  const over = /(over|exceed|high|short|tight|risk)/.test(status);
  const ok = /(ok|within|fit|balanced|good|on track)/.test(status);
  const notes =
    budget.notes ||
    (over
      ? "Estimated cost is above your event value. Trim scope or raise the budget."
      : ok
        ? "Estimated cost fits within your event value."
        : undefined);
  return (
    <div className="space-y-1.5">
      {hasRange && (
        <p className="text-[12px] font-semibold text-[#f7f0e2]">
          Estimated cost:{" "}
          <span className="text-[#f2d593]">
            {formatMoney(budget.estimatedMin, budget.currency)} –{" "}
            {formatMoney(budget.estimatedMax, budget.currency)}
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#b8aa93]">
        {budget.eventValue !== undefined && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            Event value {formatMoney(budget.eventValue, budget.currency)}
          </span>
        )}
        {budget.status && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${
              over
                ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
                : ok
                  ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                  : capacityTone()
            }`}
          >
            Budget: {titleCase(budget.status)}
          </span>
        )}
        {budget.planningFee !== undefined && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            Planning fee {formatMoneyExact(budget.planningFee, budget.currency)}
            {budget.tier ? ` · ${titleCase(budget.tier)}` : ""}
          </span>
        )}
        {budget.threeDMode && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            3D:{" "}
            {budget.threeDMode === "included"
              ? "Included"
              : budget.threeDMode === "optional"
                ? "Optional add-on"
                : "2D only"}
          </span>
        )}
      </div>
      {notes && <p className="text-[10.5px] leading-relaxed text-[#a99b85]">{notes}</p>}
    </div>
  );
}

function CheckGroup({
  severity,
  checks,
  compact,
}: {
  severity: AdvisorSeverity;
  checks: AdvisorCheck[];
  compact?: boolean;
}) {
  if (checks.length === 0) return null;
  const style = SEVERITY_STYLE[severity];
  return (
    <div className={`rounded-xl border px-2.5 ${compact ? "py-2" : "py-2.5"} ${style.wrap}`}>
      <div className="flex items-center gap-1.5">
        {style.icon}
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d8cab4]">
          {style.label}
        </p>
        <span
          className={`ml-auto rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${style.chip}`}
        >
          {checks.length}
        </span>
      </div>
      <ul className={`${compact ? "mt-1.5 space-y-1.5" : "mt-2 space-y-2"}`}>
        {checks.map((check) => (
          <li key={check.id} className="text-[11px] leading-snug">
            <p className="font-semibold text-[#f2e7d3]">{check.title}</p>
            {check.message && check.message !== check.title && (
              <p className="mt-0.5 text-[#b5a690]">{check.message}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SuggestionCard({
  suggestion,
  compact,
  applyControl,
}: {
  suggestion: AdvisorSuggestion;
  compact?: boolean;
  applyControl?: ReactNode;
}) {
  const type = TYPE_META[suggestion.type] || TYPE_META.layout;
  const priority = PRIORITY_STYLE[suggestion.priority] || PRIORITY_STYLE.medium;
  const actionText = describeAdvisorAction(suggestion.action);
  return (
    <div
      className={`rounded-xl border border-[#2f281f] bg-[#110e0b] ${
        compact ? "p-2.5" : "p-3"
      } ${suggestion.priority === "high" ? "border-l-2 border-l-[#c96a78]" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-[#3b3123] bg-[#1a1510] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#e4c37c]">
          {type.icon}
          {type.label}
        </span>
        <span
          className={`ml-auto rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${priority.chip}`}
        >
          {priority.label}
        </span>
      </div>
      <p className={`${compact ? "mt-1.5 text-[11.5px]" : "mt-2 text-[12px]"} font-bold text-[#f7f0e2]`}>
        {suggestion.title}
      </p>
      {suggestion.message && suggestion.message !== suggestion.title && (
        <p className="mt-1 text-[11px] leading-relaxed text-[#b5a690]">{suggestion.message}</p>
      )}
      {actionText && (
        <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg border border-[#3f3424] bg-[#18130e] px-2 py-1 text-[10px] font-semibold text-[#f0d698]">
          <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" />
          <span>Suggested change: {actionText}</span>
        </p>
      )}
      {applyControl && <div className="mt-2">{applyControl}</div>}
    </div>
  );
}

function AlternativeCard({ alternative }: { alternative: AdvisorAlternative }) {
  const budget = alternative.estimatedBudget;
  let budgetText: string | null = null;
  if (typeof budget === "number") {
    budgetText = formatMoney(budget);
  } else if (budget && (budget.min !== undefined || budget.max !== undefined)) {
    budgetText = `${formatMoney(budget.min)} – ${formatMoney(budget.max)}`;
  }
  const room = alternative.room;
  return (
    <div className="rounded-xl border border-[#2f281f] bg-[#110e0b] p-2.5">
      <p className="text-[11.5px] font-bold text-[#f7f0e2]">{alternative.title}</p>
      {alternative.summary && (
        <p className="mt-1 text-[10.5px] leading-relaxed text-[#b5a690]">{alternative.summary}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5 text-[9.5px] text-[#cfc0a7]">
        {alternative.layoutMode && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            Layout: {titleCase(alternative.layoutMode)}
          </span>
        )}
        {room?.recommendedWidthM !== undefined && room?.recommendedLengthM !== undefined && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            Room: {formatNumber(room.recommendedWidthM, 1)} × {formatNumber(room.recommendedLengthM, 1)} m
          </span>
        )}
        {budgetText && (
          <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
            Est. {budgetText}
          </span>
        )}
      </div>
      {alternative.rationale && (
        <p className="mt-2 text-[10px] leading-relaxed text-[#9c8e79]">{alternative.rationale}</p>
      )}
    </div>
  );
}

export default function PlanAdvisorPanel({
  advisor,
  loading = false,
  error = null,
  unavailable = false,
  onRefresh,
  compact = false,
  className = "",
  onApplySuggestion,
  applyLabel,
  applyingId = null,
  renderApplyControl,
}: PlanAdvisorPanelProps) {
  if (unavailable) return null;

  const pad = compact ? "p-3" : "p-3.5 sm:p-4";
  const header = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#4b3c23] bg-[#1c160e] text-[#e4bf72]">
        <Sparkles className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-bold text-[#f8f1e4]">Plan Advisor</p>
        <p className="text-[10px] text-[#9c8e79]">
          Automatic review of room size, budget, layout and pieces
        </p>
      </div>
      {advisor && (
        <div className="ml-auto flex items-center gap-1.5">
          <span
            className="inline-flex items-baseline gap-1 rounded-xl border border-[#4b3c23] bg-[#1c160e] px-2.5 py-1 text-[#f2d593]"
            title="Advisor score out of 100"
          >
            <span className="text-sm font-black leading-none">{advisor.score}</span>
            <span className="text-[9.5px] font-semibold text-[#a99b85]">/100</span>
          </span>
          <span className="inline-flex items-center rounded-xl border border-[#d6b25e] bg-[#2a2012] px-2 py-1 text-[11px] font-black text-[#f2d593]">
            {advisor.grade}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold ${
              advisor.feasible
                ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                : "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
            }`}
          >
            {advisor.feasible ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <AlertTriangle className="h-3 w-3" />
            )}
            {advisor.feasible ? "Feasible" : "Needs changes"}
          </span>
        </div>
      )}
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Refresh plan review"
          aria-label="Refresh plan review"
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50 ${
            advisor ? "" : "ml-auto"
          }`}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 text-[#d6b25e]" />
          )}
          {loading ? "Reviewing…" : "Refresh"}
        </button>
      )}
    </div>
  );

  if (loading && !advisor) {
    return (
      <section
        className={`rounded-2xl border border-[#3a3024] bg-[#14100c] ${pad} ${className}`}
        aria-label="Plan Advisor"
        aria-busy="true"
      >
        {header}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#2f281f] bg-[#110e0b] px-3 py-3 text-[11px] text-[#a99b85]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" />
          Reviewing this plan against your guest count, room and budget…
        </div>
      </section>
    );
  }

  if (!advisor) {
    if (!error && !onRefresh) return null;
    return (
      <section
        className={`rounded-2xl border border-[#3a3024] bg-[#14100c] ${pad} ${className}`}
        aria-label="Plan Advisor"
      >
        {header}
        {error && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
            <span>{error}</span>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="rounded-lg border border-[#6b2d34] bg-[#1d1113] px-2.5 py-1 text-[10px] font-bold text-[#ffd0d5] hover:border-[#a14a54]"
              >
                Try again
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const errors = advisor.checks.filter((check) => check.severity === "error");
  const warnings = advisor.checks.filter((check) => check.severity === "warning");
  const infos = advisor.checks.filter((check) => check.severity === "info");
  const suggestions = [...advisor.suggestions].sort(
    (a, b) =>
      (PRIORITY_STYLE[a.priority]?.order ?? 1) - (PRIORITY_STYLE[b.priority]?.order ?? 1)
  );
  const composition = advisor.composition;
  const counts = composition ? Object.entries(composition.countsByType) : [];
  const ratios = composition?.ratios ? Object.entries(composition.ratios) : [];
  const hasRoomCard = Boolean(advisor.room);
  const hasBudgetCard = Boolean(advisor.budget);

  return (
    <section
      className={`rounded-2xl border border-[#3a3024] bg-[#14100c] ${pad} ${className}`}
      aria-label="Plan Advisor"
    >
      {header}

      {error && (
        <p className="mt-2 rounded-lg border border-[#5a2f35] bg-[#1d1113] px-2.5 py-1.5 text-[10.5px] text-[#ffb4bc]">
          Could not refresh the latest review — showing the last result. {error}
        </p>
      )}

      {advisor.summary && (
        <p className={`${compact ? "mt-2 text-[11px]" : "mt-3 text-[11.5px]"} leading-relaxed text-[#d8cab4]`}>
          {advisor.summary}
        </p>
      )}

      {(hasRoomCard || hasBudgetCard) && (
        <div className={`mt-3 grid gap-2.5 ${compact ? "" : "md:grid-cols-2"}`}>
          {advisor.room && (
            <div className={`${CARD} ${compact ? "p-2.5" : "p-3"}`}>
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                <Ruler className="h-3.5 w-3.5" /> Room recommendation
              </p>
              <div className="mt-2">
                <RoomSummary room={advisor.room} />
              </div>
            </div>
          )}
          {advisor.budget && (
            <div className={`${CARD} ${compact ? "p-2.5" : "p-3"}`}>
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                <Wallet className="h-3.5 w-3.5" /> Budget guidance
              </p>
              <div className="mt-2">
                <BudgetSummary budget={advisor.budget} />
              </div>
            </div>
          )}
        </div>
      )}

      {(errors.length > 0 || warnings.length > 0 || infos.length > 0) && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
            Checks ({advisor.checks.length})
          </p>
          <div className={`mt-2 grid gap-2 ${compact ? "" : "md:grid-cols-2"}`}>
            <CheckGroup severity="error" checks={errors} compact={compact} />
            <CheckGroup severity="warning" checks={warnings} compact={compact} />
            <CheckGroup severity="info" checks={infos} compact={compact} />
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
            Suggestions ({suggestions.length})
          </p>
          <div className={`mt-2 grid gap-2 ${compact ? "" : "md:grid-cols-2"}`}>
            {suggestions.map((suggestion) => {
              const resolved = resolveAdvisorAction(suggestion.action);
              let applyControl: ReactNode = null;
              if (resolved) {
                if (renderApplyControl) {
                  applyControl = renderApplyControl(resolved, suggestion);
                } else if (onApplySuggestion) {
                  const busy = applyingId === suggestion.id;
                  const disabled = Boolean(applyingId);
                  const label = applyLabel ? applyLabel(resolved) : advisorApplyLabel(resolved);
                  applyControl = (
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(suggestion, resolved)}
                      disabled={disabled}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#4b3c23] bg-[#221a10] px-2.5 py-1.5 text-left text-[10px] font-bold leading-snug text-[#f2d593] transition hover:border-[#d6b25e] hover:bg-[#2a2012] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {busy ? (
                        <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3 shrink-0" />
                      )}
                      <span>{busy ? "Applying & regenerating…" : label}</span>
                    </button>
                  );
                }
              }
              return (
                <SuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  compact={compact}
                  applyControl={applyControl}
                />
              );
            })}
          </div>
        </div>
      )}

      {composition &&
        (counts.length > 0 || composition.missingEssentials.length > 0 || ratios.length > 0) && (
          <div className="mt-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
              Pieces & essentials
            </p>
            <div className={`${CARD} mt-2 ${compact ? "p-2.5" : "p-3"}`}>
              {counts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[10px] text-[#d8cab4]">
                  {counts.map(([type, count]) => (
                    <span
                      key={type}
                      className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5"
                    >
                      {titleCase(type)}: <span className="font-bold text-[#f2d593]">{count}</span>
                    </span>
                  ))}
                </div>
              )}
              {ratios.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-[#b8aa93]">
                  {ratios.map(([key, value]) => (
                    <span
                      key={key}
                      className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5"
                    >
                      {titleCase(key)}: <span className="font-semibold text-[#e8dcc8]">{formatNumber(value, 2)}</span>
                    </span>
                  ))}
                </div>
              )}
              {composition.missingEssentials.length > 0 && (
                <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#e6c27a]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Missing essentials:</span>
                  {composition.missingEssentials.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[9.5px] font-semibold"
                    >
                      {titleCase(item)}
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>
        )}

      {advisor.alternatives && advisor.alternatives.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
            Alternative plans
          </p>
          <div className={`mt-2 grid gap-2 ${compact ? "" : "md:grid-cols-2"}`}>
            {advisor.alternatives.map((alternative, index) => (
              <AlternativeCard key={`${alternative.title}-${index}`} alternative={alternative} />
            ))}
          </div>
        </div>
      )}

      {advisor.checks.length === 0 &&
        suggestions.length === 0 &&
        !advisor.room &&
        !advisor.budget &&
        !advisor.composition &&
        !advisor.summary && (
          <p className="mt-3 text-[11px] text-[#9c8e79]">
            No problems found in this review. You're ready to refine in the workspace.
          </p>
        )}
    </section>
  );
}
