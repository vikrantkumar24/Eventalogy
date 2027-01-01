"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Loader2,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Save,
  Search,
  X,
} from "lucide-react";
import {
  ADMIN_COMPONENT_CATEGORIES,
  ADMIN_COMPONENT_GEOMETRY_KINDS,
  ADMIN_COMPONENT_LAYERS,
  AdminApiError,
  COMPONENT_DEFAULT_LAYER_BY_CATEGORY,
  createAdminComponent,
  listAdminComponents,
  setAdminComponentActive,
  updateAdminComponent,
  type AdminComponent,
  type AdminComponentPayload,
} from "@/components/admin/adminApi";
import {
  ADMIN_BTN_DANGER,
  ADMIN_BTN_GHOST,
  ADMIN_BTN_PRIMARY,
  ADMIN_BTN_SECONDARY,
  ADMIN_CARD,
  ADMIN_FIELD,
  ADMIN_H2,
  ADMIN_LABEL,
  ADMIN_SUBTITLE,
  EmptyState,
  ErrorBanner,
  LoadingRow,
  NoticeBanner,
  SectionTitle,
  StatusPill,
  formatDateTime,
  humanize,
} from "@/components/admin/AdminUi";

interface ComponentFormState {
  componentId: string;
  name: string;
  category: string;
  layer: string;
  geometryKind: string;
  paramsText: string;
  widthM: string;
  depthM: string;
  heightM: string;
  materialColor: string;
  metalness: string;
  roughness: string;
  opacity: string;
  tagsText: string;
  symbol: string;
  has3D: boolean;
  has2D: boolean;
}

function emptyForm(): ComponentFormState {
  return {
    componentId: "",
    name: "",
    category: "other",
    layer: COMPONENT_DEFAULT_LAYER_BY_CATEGORY.other || "decor",
    geometryKind: "box",
    paramsText: "{}",
    widthM: "1",
    depthM: "1",
    heightM: "1",
    materialColor: "#c9c2b6",
    metalness: "0",
    roughness: "0.7",
    opacity: "1",
    tagsText: "",
    symbol: "",
    has3D: true,
    has2D: true,
  };
}

function formFromComponent(component: AdminComponent): ComponentFormState {
  let paramsText = "{}";
  try {
    paramsText = JSON.stringify(component.geometryParams ?? {}, null, 2);
  } catch {
    paramsText = "{}";
  }
  return {
    componentId: component.componentId,
    name: component.name,
    category: component.category,
    layer: component.layer,
    geometryKind: component.geometryKind,
    paramsText,
    widthM: String(component.widthM),
    depthM: String(component.depthM),
    heightM: String(component.heightM),
    materialColor: component.material.color,
    metalness: String(component.material.metalness),
    roughness: String(component.material.roughness),
    opacity: String(component.material.opacity),
    tagsText: component.tags.join(", "),
    symbol: component.symbol,
    has3D: component.has3D,
    has2D: component.has2D,
  };
}

function numberOrRaw(value: string): number | string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : trimmed;
}

function buildPayload(
  form: ComponentFormState,
  isEdit: boolean
):
  | { ok: true; payload: AdminComponentPayload }
  | { ok: false; fieldErrors: Record<string, string>; error: string } {
  const fieldErrors: Record<string, string> = {};
  let params: Record<string, any> = {};
  const paramsRaw = form.paramsText.trim();
  if (paramsRaw) {
    try {
      const parsed = JSON.parse(paramsRaw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        fieldErrors["geometry.params"] = "geometry.params must be a JSON object (e.g. {\"seats\": 10}).";
      } else {
        params = parsed as Record<string, any>;
      }
    } catch {
      fieldErrors["geometry.params"] = "geometry.params is not valid JSON.";
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors, error: "Fix the highlighted fields and try again." };
  }
  const tags = form.tagsText
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  const payload: AdminComponentPayload = {
    name: form.name.trim(),
    category: form.category,
    layer: form.layer,
    widthM: numberOrRaw(form.widthM),
    depthM: numberOrRaw(form.depthM),
    heightM: numberOrRaw(form.heightM),
    geometry: { kind: form.geometryKind, params },
    material: {
      color: form.materialColor.trim(),
      metalness: numberOrRaw(form.metalness),
      roughness: numberOrRaw(form.roughness),
      opacity: numberOrRaw(form.opacity),
    },
    tags,
    has3D: form.has3D,
    has2D: form.has2D,
  };
  if (!isEdit) payload.componentId = form.componentId.trim();
  if (form.symbol.trim()) payload.symbol = form.symbol.trim();
  return { ok: true, payload };
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] leading-snug text-[#ffb4bc]">{message}</p>;
}

export default function AdminComponentsPage() {
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const [components, setComponents] = useState<AdminComponent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingComponent, setEditingComponent] = useState<AdminComponent | null>(null);
  const [form, setForm] = useState<ComponentFormState>(emptyForm());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(qInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [qInput]);

  const loadComponents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listAdminComponents({
        q: q || undefined,
        category: categoryFilter === "all" ? undefined : categoryFilter,
        includeInactive: true,
        limit: 500,
      });
      setComponents(result.components);
      setTotal(result.total);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load 3D components.");
      setComponents([]);
      setTotal(0);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [q, categoryFilter]);

  useEffect(() => {
    void loadComponents();
  }, [loadComponents, tick]);

  const displayed = useMemo(
    () =>
      components.filter((component) => {
        if (statusFilter === "active") return component.active;
        if (statusFilter === "inactive") return !component.active;
        return true;
      }),
    [components, statusFilter]
  );

  const activeCount = useMemo(() => components.filter((c) => c.active).length, [components]);
  const inactiveCount = components.length - activeCount;

  const updateField = <K extends keyof ComponentFormState>(
    key: K,
    value: ComponentFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const clearFormMessages = () => {
    setFieldErrors({});
    setFormError(null);
    setFormNotice(null);
  };

  const startCreate = () => {
    setFormOpen(true);
    setEditingId(null);
    setEditingComponent(null);
    setForm(emptyForm());
    setDeactivateReason("");
    clearFormMessages();
  };

  const startEdit = (component: AdminComponent) => {
    setFormOpen(true);
    setEditingId(component.componentId);
    setEditingComponent(component);
    setForm(formFromComponent(component));
    setDeactivateReason("");
    clearFormMessages();
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setEditingComponent(null);
    setDeactivateReason("");
    clearFormMessages();
  };

  const onCategoryChange = (nextCategory: string) => {
    setForm((prev) => {
      const previousDefault = COMPONENT_DEFAULT_LAYER_BY_CATEGORY[prev.category] || "decor";
      const nextDefault = COMPONENT_DEFAULT_LAYER_BY_CATEGORY[nextCategory] || "decor";
      return {
        ...prev,
        category: nextCategory,
        layer: !editingId || prev.layer === previousDefault ? nextDefault : prev.layer,
      };
    });
  };

  const onSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    clearFormMessages();
    const isEdit = editingId !== null;
    const built = buildPayload(form, isEdit);
    if (!built.ok) {
      setFieldErrors(built.fieldErrors);
      setFormError(built.error);
      return;
    }
    setSaving(true);
    try {
      const saved = isEdit && editingId
        ? await updateAdminComponent(editingId, built.payload)
        : await createAdminComponent(built.payload);
      setEditingId(saved.componentId);
      setEditingComponent(saved);
      setForm(formFromComponent(saved));
      setFormNotice(
        isEdit
          ? `Saved changes to ${saved.componentId}.`
          : `Created component ${saved.componentId}.`
      );
      setTick((value) => value + 1);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setFormError(err.message);
        const mapped: Record<string, string> = {};
        for (const fieldError of err.fieldErrors || []) {
          if (!fieldError.field) continue;
          mapped[fieldError.field] = mapped[fieldError.field]
            ? `${mapped[fieldError.field]} ${fieldError.message}`
            : fieldError.message;
        }
        setFieldErrors(mapped);
      } else {
        setFormError(err instanceof Error ? err.message : "Could not save this component.");
      }
    } finally {
      setSaving(false);
    }
  };

  const onDeactivate = async () => {
    if (!editingComponent || toggling) return;
    clearFormMessages();
    setToggling(true);
    try {
      const updated = await setAdminComponentActive(
        editingComponent.componentId,
        false,
        deactivateReason.trim() || undefined
      );
      setEditingComponent(updated);
      setForm(formFromComponent(updated));
      setDeactivateReason("");
      setFormNotice(`Deactivated ${updated.componentId}. It stays out of the public catalog.`);
      setTick((value) => value + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not deactivate this component.");
    } finally {
      setToggling(false);
    }
  };

  const onActivate = async () => {
    if (!editingComponent || toggling) return;
    clearFormMessages();
    setToggling(true);
    try {
      const updated = await setAdminComponentActive(editingComponent.componentId, true);
      setEditingComponent(updated);
      setForm(formFromComponent(updated));
      setFormNotice(`Activated ${updated.componentId}. It is visible in the public catalog again.`);
      setTick((value) => value + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not activate this component.");
    } finally {
      setToggling(false);
    }
  };

  const errorFor = (field: string): string | undefined => fieldErrors[field];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            3D component catalog
          </p>
          <h1 className={`mt-1 ${ADMIN_H2}`}>3D components</h1>
          <p className={ADMIN_SUBTITLE}>
            Browse and edit the backend 3D/2D component catalog (<code>design_components</code>).
            Create custom components, adjust dimensions, geometry, material, tags and symbol, or
            soft deactivate components without deleting them.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((value) => value + 1)}
          disabled={loading}
          className={ADMIN_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Catalog list */}
        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle>Catalog</SectionTitle>
            <span className="text-[11px] text-[#8f8069]">
              {loading && !loaded
                ? "Loading…"
                : `${displayed.length} shown · ${total} matching · ${components.length} loaded`}
            </span>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_130px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7d705e]" />
              <input
                type="search"
                value={qInput}
                onChange={(event) => setQInput(event.target.value)}
                placeholder="Search name, id, kind, tag…"
                aria-label="Search components"
                className={`${ADMIN_FIELD} pl-9`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by category"
              className={ADMIN_FIELD}
            >
              <option value="all">All categories</option>
              {ADMIN_COMPONENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {humanize(category)}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "all" | "active" | "inactive")
              }
              aria-label="Filter by status"
              className={ADMIN_FIELD}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#8f8069]">
            <span>
              Active: <span className="font-semibold text-[#8fe3b3]">{activeCount}</span>
            </span>
            <span>
              Inactive: <span className="font-semibold text-[#ffb4bc]">{inactiveCount}</span>
            </span>
            <button
              type="button"
              onClick={startCreate}
              className={`${ADMIN_BTN_GHOST} ml-auto`}
            >
              <Plus className="h-3.5 w-3.5" /> New component
            </button>
          </div>

          {loadError && (
            <div className="mt-3 space-y-2">
              <ErrorBanner message={loadError} />
              <button
                type="button"
                onClick={() => setTick((value) => value + 1)}
                className={ADMIN_BTN_GHOST}
              >
                Try again
              </button>
            </div>
          )}

          {loading && components.length === 0 && !loadError ? (
            <LoadingRow label="Loading 3D components…" />
          ) : !loadError && displayed.length === 0 ? (
            <div className="mt-3">
              <EmptyState>
                {loaded
                  ? "No components match these filters."
                  : "No components loaded yet."}
              </EmptyState>
            </div>
          ) : !loadError ? (
            <div className="mt-3 space-y-2">
              {displayed.map((component) => {
                const selected = editingId === component.componentId;
                return (
                  <button
                    key={component.componentId}
                    type="button"
                    onClick={() => startEdit(component)}
                    aria-pressed={selected}
                    className={`w-full rounded-2xl border p-3 text-left transition ${
                      selected
                        ? "border-[#c9a24f] bg-[#1c160e]"
                        : "border-[#2c251c] bg-[#120f0c] hover:border-[#6b5736]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-[#f7f0e2]">
                          {component.name}
                        </p>
                        <p className="mt-0.5 break-all font-mono text-[10.5px] text-[#8f8069]">
                          {component.componentId}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {component.source === "custom" && (
                          <span className="rounded-full border border-[#4b3c23] bg-[#1c160e] px-2 py-0.5 text-[9.5px] font-semibold text-[#e4bf72]">
                            Custom
                          </span>
                        )}
                        <StatusPill status={component.active ? "active" : "inactive"} />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 font-semibold text-[#d0c2aa]">
                        {humanize(component.category)}
                      </span>
                      <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[#a99c88]">
                        layer {humanize(component.layer)}
                      </span>
                      <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[#a99c88]">
                        {component.geometryKind}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-[#3a3024] bg-[#14100c] px-2 py-0.5 text-[#a99c88]"
                        title={`Material colour ${component.material.color}`}
                      >
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
                          style={{ backgroundColor: component.material.color }}
                        />
                        {component.material.color}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#7d705e]">
                      <span>
                        {component.widthM} × {component.depthM} × {component.heightM} m · footprint{" "}
                        {component.footprintM2} m²
                      </span>
                      <span>
                        v{component.version}
                        {component.symbol ? ` · ${component.symbol}` : ""}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* Create / edit panel */}
        <section className={`${ADMIN_CARD} p-4 sm:p-5`}>
          {!formOpen ? (
            <div className="space-y-4">
              <SectionTitle>Component editor</SectionTitle>
              <EmptyState>
                Select a component from the catalog to edit or deactivate it, or create a new custom
                component.
              </EmptyState>
              <button type="button" onClick={startCreate} className={ADMIN_BTN_PRIMARY}>
                <Plus className="h-4 w-4" /> New component
              </button>
            </div>
          ) : (
            <form onSubmit={onSave} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <SectionTitle>{editingId ? "Edit component" : "New component"}</SectionTitle>
                  <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-extrabold text-[#fbf5e8]">
                    <Boxes className="h-4 w-4 text-[#e4bf72]" />
                    {editingId ? form.componentId || editingId : "Custom component"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeForm}
                  className={ADMIN_BTN_GHOST}
                  aria-label="Close editor"
                >
                  <X className="h-3.5 w-3.5" /> Close
                </button>
              </div>

              {editingComponent && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2 text-[10.5px] text-[#a99c88]">
                  <StatusPill status={editingComponent.active ? "active" : "inactive"} />
                  <span>v{editingComponent.version}</span>
                  <span>· source {humanize(editingComponent.source)}</span>
                  <span>· footprint {editingComponent.footprintM2} m²</span>
                  <span>· updated {formatDateTime(editingComponent.updatedAt)}</span>
                  {!editingComponent.active && editingComponent.deactivationReason && (
                    <span className="w-full text-[#ffb4bc]">
                      Deactivation reason: {editingComponent.deactivationReason}
                    </span>
                  )}
                </div>
              )}

              {formError && <ErrorBanner message={formError} />}
              {formNotice && <NoticeBanner message={formNotice} />}

              {Object.keys(fieldErrors).length > 0 && (
                <div className="rounded-2xl border border-[#6b2d34] bg-[#2a1317] px-4 py-3 text-[11px] text-[#ffb4bc]">
                  <p className="font-semibold">Server validation failed:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {Object.entries(fieldErrors).map(([field, message]) => (
                      <li key={field}>
                        <span className="font-mono">{field}</span>: {message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-id">
                    Component ID {editingId ? "(read-only)" : ""}
                  </label>
                  <input
                    id="component-id"
                    value={form.componentId}
                    onChange={(event) => updateField("componentId", event.target.value)}
                    readOnly={editingId !== null}
                    disabled={editingId !== null}
                    placeholder="e.g. table.custom.round_60"
                    className={`${ADMIN_FIELD} font-mono text-xs ${editingId ? "cursor-not-allowed opacity-70" : ""}`}
                  />
                  <FieldError message={errorFor("componentId")} />
                  <p className="mt-1 text-[10px] text-[#8f8069]">
                    3–64 chars: lowercase letters, numbers, dots, dashes, underscores.
                  </p>
                </div>
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-name">
                    Name
                  </label>
                  <input
                    id="component-name"
                    value={form.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    placeholder="e.g. Round Cocktail Table (60 in)"
                    className={ADMIN_FIELD}
                  />
                  <FieldError message={errorFor("name")} />
                </div>

                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-category">
                    Category
                  </label>
                  <select
                    id="component-category"
                    value={form.category}
                    onChange={(event) => onCategoryChange(event.target.value)}
                    className={ADMIN_FIELD}
                  >
                    {ADMIN_COMPONENT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {humanize(category)}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errorFor("category")} />
                </div>
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-layer">
                    Layer
                  </label>
                  <select
                    id="component-layer"
                    value={form.layer}
                    onChange={(event) => updateField("layer", event.target.value)}
                    className={ADMIN_FIELD}
                  >
                    {ADMIN_COMPONENT_LAYERS.map((layer) => (
                      <option key={layer} value={layer}>
                        {humanize(layer)}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errorFor("layer")} />
                </div>

                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-kind">
                    Shape / geometry kind
                  </label>
                  <select
                    id="component-kind"
                    value={form.geometryKind}
                    onChange={(event) => updateField("geometryKind", event.target.value)}
                    className={ADMIN_FIELD}
                  >
                    {ADMIN_COMPONENT_GEOMETRY_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kind}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errorFor("geometry.kind")} />
                </div>
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-symbol">
                    Symbol (2D icon key)
                  </label>
                  <input
                    id="component-symbol"
                    value={form.symbol}
                    onChange={(event) => updateField("symbol", event.target.value)}
                    placeholder="Auto from shape kind, e.g. SYM-TABLE-R"
                    className={`${ADMIN_FIELD} font-mono text-xs`}
                  />
                  <FieldError message={errorFor("symbol")} />
                </div>
              </div>

              <div>
                <label className={ADMIN_LABEL} htmlFor="component-params">
                  Geometry params (JSON object)
                </label>
                <textarea
                  id="component-params"
                  value={form.paramsText}
                  onChange={(event) => updateField("paramsText", event.target.value)}
                  rows={4}
                  spellCheck={false}
                  placeholder='{"diameterM": 1.52, "seats": 8}'
                  className={`${ADMIN_FIELD} font-mono text-xs`}
                />
                <FieldError message={errorFor("geometry.params")} />
                <p className="mt-1 text-[10px] text-[#8f8069]">
                  Optional geometry hints as a JSON object (max 4 levels deep, 4000 chars).
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-width">
                    Width (m)
                  </label>
                  <input
                    id="component-width"
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={form.widthM}
                    onChange={(event) => updateField("widthM", event.target.value)}
                    className={ADMIN_FIELD}
                  />
                  <FieldError message={errorFor("widthM")} />
                </div>
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-depth">
                    Depth (m)
                  </label>
                  <input
                    id="component-depth"
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={form.depthM}
                    onChange={(event) => updateField("depthM", event.target.value)}
                    className={ADMIN_FIELD}
                  />
                  <FieldError message={errorFor("depthM")} />
                </div>
                <div>
                  <label className={ADMIN_LABEL} htmlFor="component-height">
                    Height (m)
                  </label>
                  <input
                    id="component-height"
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={form.heightM}
                    onChange={(event) => updateField("heightM", event.target.value)}
                    className={ADMIN_FIELD}
                  />
                  <FieldError message={errorFor("heightM")} />
                </div>
              </div>

              <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
                <p className={ADMIN_LABEL}>Material</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className={ADMIN_LABEL} htmlFor="component-color">
                      Colour (hex)
                    </label>
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-9 w-9 shrink-0 rounded-xl border border-[#3d3325]"
                        style={{
                          backgroundColor: /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.test(
                            form.materialColor.trim()
                          )
                            ? form.materialColor.trim()
                            : "#0f0c09",
                        }}
                      />
                      <input
                        id="component-color"
                        value={form.materialColor}
                        onChange={(event) => updateField("materialColor", event.target.value)}
                        placeholder="#c9c2b6"
                        className={`${ADMIN_FIELD} font-mono text-xs`}
                      />
                    </div>
                    <FieldError message={errorFor("material.color")} />
                  </div>
                  <div>
                    <label className={ADMIN_LABEL} htmlFor="component-metalness">
                      Metalness (0–1)
                    </label>
                    <input
                      id="component-metalness"
                      type="number"
                      min={0}
                      max={1}
                      step="0.01"
                      inputMode="decimal"
                      value={form.metalness}
                      onChange={(event) => updateField("metalness", event.target.value)}
                      className={ADMIN_FIELD}
                    />
                    <FieldError message={errorFor("material.metalness")} />
                  </div>
                  <div>
                    <label className={ADMIN_LABEL} htmlFor="component-roughness">
                      Roughness (0–1)
                    </label>
                    <input
                      id="component-roughness"
                      type="number"
                      min={0}
                      max={1}
                      step="0.01"
                      inputMode="decimal"
                      value={form.roughness}
                      onChange={(event) => updateField("roughness", event.target.value)}
                      className={ADMIN_FIELD}
                    />
                    <FieldError message={errorFor("material.roughness")} />
                  </div>
                  <div>
                    <label className={ADMIN_LABEL} htmlFor="component-opacity">
                      Opacity (0–1)
                    </label>
                    <input
                      id="component-opacity"
                      type="number"
                      min={0}
                      max={1}
                      step="0.01"
                      inputMode="decimal"
                      value={form.opacity}
                      onChange={(event) => updateField("opacity", event.target.value)}
                      className={ADMIN_FIELD}
                    />
                    <FieldError message={errorFor("material.opacity")} />
                  </div>
                </div>
              </div>

              <div>
                <label className={ADMIN_LABEL} htmlFor="component-tags">
                  Tags (comma separated)
                </label>
                <input
                  id="component-tags"
                  value={form.tagsText}
                  onChange={(event) => updateField("tagsText", event.target.value)}
                  placeholder="table, round, banquet, 60in, 8-seat"
                  className={ADMIN_FIELD}
                />
                <FieldError message={errorFor("tags")} />
                <p className="mt-1 text-[10px] text-[#8f8069]">
                  Tags are lowercased and de-duplicated by the server (max 20).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#d0c2aa]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.has3D}
                    onChange={(event) => updateField("has3D", event.target.checked)}
                    className="h-4 w-4 accent-[#c9a24f]"
                  />
                  Has 3D view
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.has2D}
                    onChange={(event) => updateField("has2D", event.target.checked)}
                    className="h-4 w-4 accent-[#c9a24f]"
                  />
                  Has 2D symbol
                </label>
                <FieldError message={errorFor("has3D") || errorFor("has2D")} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" disabled={saving} className={ADMIN_BTN_PRIMARY}>
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : editingId ? (
                    <Save className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {editingId ? "Save changes" : "Create component"}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving || toggling}
                  className={ADMIN_BTN_SECONDARY}
                >
                  Cancel
                </button>
              </div>

              {editingComponent && (
                <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-3">
                  <SectionTitle>Active status</SectionTitle>
                  {editingComponent.active ? (
                    <div className="mt-2 space-y-2">
                      <p className="text-[11px] leading-relaxed text-[#a99c88]">
                        Deactivating keeps the record (never hard-deleted) so existing designs and
                        BOMs keep resolving. It disappears from the public catalog.
                      </p>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[180px] flex-1">
                          <label className={ADMIN_LABEL} htmlFor="component-deactivate-reason">
                            Deactivation reason (optional)
                          </label>
                          <input
                            id="component-deactivate-reason"
                            value={deactivateReason}
                            onChange={(event) => setDeactivateReason(event.target.value)}
                            placeholder="e.g. duplicate or retired item"
                            className={ADMIN_FIELD}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeactivate()}
                          disabled={toggling || saving}
                          className={ADMIN_BTN_DANGER}
                        >
                          {toggling ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <PowerOff className="h-4 w-4" />
                          )}
                          Deactivate
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] leading-relaxed text-[#a99c88]">
                        This component is inactive and hidden from the public catalog.
                      </p>
                      <button
                        type="button"
                        onClick={() => void onActivate()}
                        disabled={toggling || saving}
                        className={ADMIN_BTN_SECONDARY}
                      >
                        {toggling ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                        Activate component
                      </button>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
