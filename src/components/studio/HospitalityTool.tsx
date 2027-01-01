"use client";

import { useCallback, useEffect, useState } from "react";
import { BedDouble, Loader2, Plus, RefreshCw, Trash2, Users } from "lucide-react";
import { StudioApiError } from "@/components/wedding3d/api";
import {
  createEventHospitality,
  errMessage,
  getEventHospitality,
  updateEventHospitality,
  type ArtistEntry,
  type GuestGroup,
  type HospitalityChecklistItem,
  type HospitalityRecord,
  type HospitalitySummary,
} from "./eventToolsApi";
import {
  ET_BTN_GHOST,
  ET_BTN_PRIMARY,
  ET_BTN_SMALL,
  ET_FIELD,
  ET_LABEL,
  EtBadge,
  EtEmpty,
  EtLoading,
  EtNotice,
  ToolCard,
  humanize,
} from "./EventToolsUi";

type GuestDraft = {
  groupId?: string;
  name: string;
  group: string;
  count: string;
  room: string;
  pickup: string;
  notes: string;
};

type ArtistDraft = {
  artistId?: string;
  name: string;
  role: string;
  rider: string;
  riderStatus: string;
  travel: string;
  travelStatus: string;
  stay: string;
  stayStatus: string;
  room: string;
  checkInStatus: string;
  notes: string;
};

const RIDER_STATUSES = ["pending", "confirmed", "not_required"];
const TRAVEL_STATUSES = ["pending", "booked", "arrived", "not_required"];
const STAY_STATUSES = ["pending", "booked", "checked_in", "checked_out", "not_required"];
const CHECKIN_STATUSES = ["pending", "checked_in", "checked_out", "not_required"];
const CHECKLIST_STATUSES = ["pending", "in_progress", "completed", "waived"];

function toGuestDrafts(groups: GuestGroup[] | undefined): GuestDraft[] {
  return (groups || []).map((g) => ({
    groupId: g.groupId,
    name: g.name || "",
    group: g.group || "",
    count: g.count === null || g.count === undefined ? "" : String(g.count),
    room: g.room || "",
    pickup: g.pickup || "",
    notes: g.notes || "",
  }));
}

function toArtistDrafts(artists: ArtistEntry[] | undefined): ArtistDraft[] {
  return (artists || []).map((a) => ({
    artistId: a.artistId,
    name: a.name || "",
    role: a.role || "",
    rider: a.rider || "",
    riderStatus: a.riderStatus || "pending",
    travel: a.travel || "",
    travelStatus: a.travelStatus || "pending",
    stay: a.stay || "",
    stayStatus: a.stayStatus || "pending",
    room: a.room || "",
    checkInStatus: a.checkInStatus || "pending",
    notes: a.notes || "",
  }));
}

function guestPayload(rows: GuestDraft[]): GuestGroup[] {
  return rows.map((row) => ({
    ...(row.groupId ? { groupId: row.groupId } : {}),
    name: row.name.trim(),
    group: row.group.trim(),
    count: row.count.trim() === "" ? null : Number(row.count),
    room: row.room.trim(),
    pickup: row.pickup.trim(),
    notes: row.notes.trim(),
  }));
}

function artistPayload(rows: ArtistDraft[]): ArtistEntry[] {
  return rows.map((row) => ({
    ...(row.artistId ? { artistId: row.artistId } : {}),
    name: row.name.trim(),
    role: row.role.trim(),
    rider: row.rider.trim(),
    riderStatus: row.riderStatus,
    travel: row.travel.trim(),
    travelStatus: row.travelStatus,
    stay: row.stay.trim(),
    stayStatus: row.stayStatus,
    room: row.room.trim(),
    checkInStatus: row.checkInStatus,
    notes: row.notes.trim(),
  }));
}

function statusLine(counts?: Record<string, number>): string {
  if (!counts) return "—";
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${humanize(k)} ${n}`);
  return parts.length > 0 ? parts.join(" · ") : "none";
}

export default function HospitalityTool({
  token,
  eventId,
  designId,
}: {
  token: string | null;
  eventId: string;
  designId: string;
}) {
  const [record, setRecord] = useState<HospitalityRecord | null>(null);
  const [summary, setSummary] = useState<HospitalitySummary>({});
  const [disclaimer, setDisclaimer] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [guests, setGuests] = useState<GuestDraft[]>([]);
  const [artists, setArtists] = useState<ArtistDraft[]>([]);
  const [notes, setNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);

  const [statusDraft, setStatusDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [waiveDraft, setWaiveDraft] = useState<Record<string, string>>({});

  const applyRecord = (
    next: HospitalityRecord,
    nextSummary: HospitalitySummary,
    nextDisclaimer?: string
  ) => {
    setRecord(next);
    setSummary(nextSummary || {});
    if (nextDisclaimer) setDisclaimer(nextDisclaimer);
    setGuests(toGuestDrafts(next.guestGroups));
    setArtists(toArtistDrafts(next.artists));
    setNotes(next.notes || "");
    setNotesDirty(false);
    setStatusDraft({});
    setNoteDraft({});
    setWaiveDraft({});
  };

  const load = useCallback(
    async (silent = false) => {
      if (!token || !eventId.trim()) return;
      if (!silent) setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const result = await getEventHospitality(token, eventId.trim());
        applyRecord(result.hospitality, result.summary, result.disclaimer);
      } catch (err) {
        if (
          err instanceof StudioApiError &&
          (err.code === "HOSPITALITY_NOT_FOUND" || err.status === 404)
        ) {
          setRecord(null);
          setSummary({});
          setNotFound(true);
        } else {
          setRecord(null);
          setSummary({});
          setError(errMessage(err, "Could not load event hospitality."));
        }
      } finally {
        setLoading(false);
      }
    },
    [token, eventId]
  );

  useEffect(() => {
    setActionError(null);
    setNotice(null);
    setRecord(null);
    setSummary({});
    setNotFound(false);
    if (token && eventId.trim()) {
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, eventId]);

  const createRecord = async () => {
    if (!token || busy) return;
    setBusy("create");
    setActionError(null);
    setNotice(null);
    try {
      const result = await createEventHospitality(token, eventId.trim(), {
        ...(designId.trim() ? { designId: designId.trim() } : {}),
      });
      applyRecord(result.hospitality, result.summary, result.disclaimer);
      setNotFound(false);
      setNotice(
        result.created === false
          ? "A hospitality plan already existed — loaded it."
          : "Hospitality plan created with the 6-item checklist."
      );
    } catch (err) {
      setActionError(errMessage(err, "Could not create event hospitality."));
    } finally {
      setBusy(null);
    }
  };

  const patch = async (key: string, body: Record<string, unknown>, successMessage: string) => {
    if (!token || busy) return false;
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      const result = await updateEventHospitality(token, eventId.trim(), body);
      applyRecord(result.hospitality, result.summary, result.disclaimer);
      setNotice(successMessage);
      return true;
    } catch (err) {
      setActionError(errMessage(err, "Could not update event hospitality."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveGuests = () => {
    for (const row of guests) {
      if (row.count.trim() !== "") {
        const n = Number(row.count);
        if (!Number.isInteger(n) || n < 1 || n > 100000) {
          setActionError("Guest count must be a positive whole number up to 100000.");
          return;
        }
      }
    }
    void patch("guests", { guestGroups: guestPayload(guests) }, "Guest groups saved.");
  };

  const saveArtists = () => {
    if (artists.some((row) => !row.name.trim())) {
      setActionError("Every artist needs a name.");
      return;
    }
    void patch("artists", { artists: artistPayload(artists) }, "Artists saved.");
  };

  const saveChecklistItem = (item: HospitalityChecklistItem) => {
    const status = statusDraft[item.key] ?? item.status;
    const note = noteDraft[item.key] ?? item.note ?? "";
    const waiveReason = waiveDraft[item.key] ?? item.waiveReason ?? "";
    if (status === "waived" && !waiveReason.trim()) {
      setActionError("A waive reason is required to waive a checklist item.");
      return;
    }
    void patch(
      `checklist:${item.key}`,
      {
        checklist: [
          {
            key: item.key,
            status,
            ...(note.trim() ? { note: note.trim() } : {}),
            ...(status === "waived" ? { waiveReason: waiveReason.trim() } : {}),
          },
        ],
      },
      `Updated "${item.title}" to ${humanize(status)}.`
    );
  };

  const saveNotes = () => {
    void patch("notes", { notes }, "Hospitality notes saved.");
  };

  const checklist = record?.checklist || [];
  const rooms = summary.roomAllocation?.rooms || [];

  return (
    <ToolCard
      icon={<Users className="h-4 w-4" />}
      title="Hospitality, guests & artists"
      subtitle="Rooming lists, guest groups, artist riders, travel/stay status and the 6-item hospitality checklist with room allocation summary. No RSVP/invite sending; planning aid only."
      right={
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={!eventId.trim() || loading}
          className={ET_BTN_GHOST}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      }
    >
      {!eventId.trim() ? (
        <EtEmpty>Set an Event ID in the context bar above to open its hospitality plan.</EtEmpty>
      ) : loading && !record ? (
        <EtLoading label="Loading event hospitality…" />
      ) : error ? (
        <div className="space-y-2">
          <EtNotice tone="error">{error}</EtNotice>
          <button type="button" onClick={() => void load()} className={ET_BTN_GHOST}>
            Try again
          </button>
        </div>
      ) : notFound || !record ? (
        <div className="space-y-3">
          <EtEmpty>
            No hospitality plan exists for event{" "}
            <span className="font-semibold text-[#d8c9b2]">{eventId}</span> yet.
          </EtEmpty>
          <button
            type="button"
            onClick={() => void createRecord()}
            disabled={busy !== null}
            className={ET_BTN_PRIMARY}
          >
            {busy === "create" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Create hospitality plan
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {actionError && <EtNotice tone="error">{actionError}</EtNotice>}
          {notice && <EtNotice tone="success">{notice}</EtNotice>}
          <EtNotice tone="warning">
            Privacy: do not enter Aadhaar, passport, PAN, visa or any government/sensitive ID
            numbers anywhere below. The server rejects sensitive ID fields (400
            HOSPITALITY_SENSITIVE_ID_REJECTED) and never stores them.
          </EtNotice>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <EtBadge
                tone={
                  summary.checklist?.ready
                    ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                    : "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                }
              >
                Checklist {summary.checklist?.ready ? "ready" : "in progress"}
              </EtBadge>
              <span className="text-[11px] text-[#b8aa93]">
                Checklist: {summary.checklist?.completed ?? 0} completed ·{" "}
                {summary.checklist?.waived ?? 0} waived · {summary.checklist?.inProgress ?? 0} in
                progress · {summary.checklist?.pending ?? 0} pending
              </span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Guest groups</p>
                <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                  {summary.guests?.groupCount ?? 0} · {summary.guests?.totalGuests ?? 0} guests
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Artists</p>
                <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                  {summary.artists?.total ?? 0} total · {summary.artists?.withRoom ?? 0} with room
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Rooms used</p>
                <p className="mt-0.5 text-sm font-bold text-[#f2d593]">
                  {summary.roomAllocation?.roomCount ?? 0} rooms ·{" "}
                  {summary.roomAllocation?.unassignedGroups ?? 0} groups unassigned
                </p>
              </div>
              <div className="rounded-xl border border-[#241e17] bg-[#0f0c09] px-3 py-2">
                <p className="text-[9px] uppercase tracking-wide text-[#8f8069]">Artist status</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-[#cdbfa9]">
                  Rider: {statusLine(summary.artists?.rider)}
                  <br />
                  Travel: {statusLine(summary.artists?.travel)}
                  <br />
                  Stay: {statusLine(summary.artists?.stay)}
                  <br />
                  Check-in: {statusLine(summary.artists?.checkIn)}
                </p>
              </div>
            </div>
            {rooms.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[11px] text-[#cdbfa9]">
                  <thead className="text-[9.5px] uppercase tracking-wide text-[#8f8069]">
                    <tr>
                      <th className="py-1.5 pr-3">Room</th>
                      <th className="py-1.5 pr-3">Guest groups</th>
                      <th className="py-1.5 pr-3">Guests</th>
                      <th className="py-1.5 pr-3">Artists</th>
                      <th className="py-1.5">Total occupants</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((room) => (
                      <tr key={room.room} className="border-t border-[#241e17]">
                        <td className="py-1.5 pr-3 font-semibold text-[#f1e4cc]">{room.room}</td>
                        <td className="py-1.5 pr-3">{room.guestGroups}</td>
                        <td className="py-1.5 pr-3">{room.guestCount}</td>
                        <td className="py-1.5 pr-3">
                          {room.artists}
                          {room.artistNames?.length ? ` (${room.artistNames.join(", ")})` : ""}
                        </td>
                        <td className="py-1.5 font-semibold text-[#f2d593]">{room.totalOccupants}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Hospitality checklist (6 items)
            </p>
            <div className="mt-2 space-y-2">
              {checklist.map((item) => {
                const draftStatus = statusDraft[item.key] ?? item.status;
                const draftNote = noteDraft[item.key] ?? item.note ?? "";
                const draftWaive = waiveDraft[item.key] ?? item.waiveReason ?? "";
                const itemBusy = busy === `checklist:${item.key}`;
                return (
                  <div key={item.key} className="rounded-xl border border-[#241e17] bg-[#0f0c09] p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-[#f1e4cc]">{item.title}</p>
                      <EtBadge status={item.status} />
                      {item.completedAt && item.status === "completed" && (
                        <span className="text-[10px] text-[#8f8069]">
                          completed {new Date(item.completedAt).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-[10.5px] leading-relaxed text-[#9c8e79]">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-2 grid gap-2 sm:grid-cols-12">
                      <label className="block sm:col-span-3">
                        <span className={ET_LABEL}>Status</span>
                        <select
                          value={draftStatus}
                          onChange={(e) =>
                            setStatusDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className={ET_FIELD}
                          disabled={itemBusy}
                        >
                          {CHECKLIST_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              {humanize(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {draftStatus === "waived" && (
                        <label className="block sm:col-span-4">
                          <span className={ET_LABEL}>Waive reason</span>
                          <input
                            value={draftWaive}
                            onChange={(e) =>
                              setWaiveDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                            }
                            className={ET_FIELD}
                            disabled={itemBusy}
                            placeholder="Required to waive"
                          />
                        </label>
                      )}
                      <label className={`block ${draftStatus === "waived" ? "sm:col-span-3" : "sm:col-span-7"}`}>
                        <span className={ET_LABEL}>Note (optional)</span>
                        <input
                          value={draftNote}
                          onChange={(e) =>
                            setNoteDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          className={ET_FIELD}
                          disabled={itemBusy}
                        />
                      </label>
                      <div className="flex items-end sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => saveChecklistItem(item)}
                          disabled={itemBusy || busy !== null}
                          className={`${ET_BTN_SMALL} w-full`}
                        >
                          {itemBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Guest groups ({guests.length})
              </p>
              <button
                type="button"
                onClick={() =>
                  setGuests((prev) => [
                    ...prev,
                    { name: "", group: "", count: "", room: "", pickup: "", notes: "" },
                  ])
                }
                disabled={busy !== null}
                className={ET_BTN_SMALL}
              >
                <Plus className="h-3 w-3" /> Add guest group
              </button>
            </div>
            {guests.length === 0 ? (
              <p className="mt-2 text-[10.5px] text-[#8f8069]">
                No guest groups yet. Add a group with headcount, room and pickup point.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {guests.map((row, index) => (
                  <div key={row.groupId || `guest-${index}`} className="rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                    <div className="grid gap-2 sm:grid-cols-6">
                      <input
                        value={row.name}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, name: e.target.value } : r))
                          )
                        }
                        placeholder="Group name"
                        className={`${ET_FIELD} sm:col-span-2`}
                        disabled={busy !== null}
                      />
                      <input
                        value={row.group}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, group: e.target.value } : r))
                          )
                        }
                        placeholder="Type (family / VIP)"
                        className={ET_FIELD}
                        disabled={busy !== null}
                      />
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={row.count}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, count: e.target.value } : r))
                          )
                        }
                        placeholder="Count"
                        className={ET_FIELD}
                        disabled={busy !== null}
                      />
                      <input
                        value={row.room}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, room: e.target.value } : r))
                          )
                        }
                        placeholder="Room"
                        className={ET_FIELD}
                        disabled={busy !== null}
                      />
                      <input
                        value={row.pickup}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, pickup: e.target.value } : r))
                          )
                        }
                        placeholder="Pickup point"
                        className={ET_FIELD}
                        disabled={busy !== null}
                      />
                      <input
                        value={row.notes}
                        onChange={(e) =>
                          setGuests((prev) =>
                            prev.map((r, i) => (i === index ? { ...r, notes: e.target.value } : r))
                          )
                        }
                        placeholder="Notes"
                        className={`${ET_FIELD} sm:col-span-5`}
                        disabled={busy !== null}
                      />
                      <button
                        type="button"
                        onClick={() => setGuests((prev) => prev.filter((_, i) => i !== index))}
                        disabled={busy !== null}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#5a2f35] bg-[#1d1113] px-2 py-2 text-[10px] font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={saveGuests}
                disabled={busy !== null}
                className={ET_BTN_PRIMARY}
              >
                {busy === "guests" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save guest groups
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                Artists ({artists.length})
              </p>
              <button
                type="button"
                onClick={() =>
                  setArtists((prev) => [
                    ...prev,
                    {
                      name: "",
                      role: "",
                      rider: "",
                      riderStatus: "pending",
                      travel: "",
                      travelStatus: "pending",
                      stay: "",
                      stayStatus: "pending",
                      room: "",
                      checkInStatus: "pending",
                      notes: "",
                    },
                  ])
                }
                disabled={busy !== null}
                className={ET_BTN_SMALL}
              >
                <Plus className="h-3 w-3" /> Add artist
              </button>
            </div>
            {artists.length === 0 ? (
              <p className="mt-2 text-[10.5px] text-[#8f8069]">
                No artists yet. Add name, role, rider, travel/stay status and room.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {artists.map((row, index) => {
                  const upd = (patchRow: Partial<ArtistDraft>) =>
                    setArtists((prev) =>
                      prev.map((r, i) => (i === index ? { ...r, ...patchRow } : r))
                    );
                  return (
                    <div key={row.artistId || `artist-${index}`} className="rounded-xl border border-[#241e17] bg-[#0f0c09] p-2.5">
                      <div className="grid gap-2 sm:grid-cols-6">
                        <input
                          value={row.name}
                          onChange={(e) => upd({ name: e.target.value })}
                          placeholder="Artist name (required)"
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        />
                        <input
                          value={row.role}
                          onChange={(e) => upd({ role: e.target.value })}
                          placeholder="Role (singer / DJ)"
                          className={ET_FIELD}
                          disabled={busy !== null}
                        />
                        <input
                          value={row.room}
                          onChange={(e) => upd({ room: e.target.value })}
                          placeholder="Room"
                          className={ET_FIELD}
                          disabled={busy !== null}
                        />
                        <select
                          value={row.checkInStatus}
                          onChange={(e) => upd({ checkInStatus: e.target.value })}
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        >
                          {CHECKIN_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              Check-in: {humanize(s)}
                            </option>
                          ))}
                        </select>
                        <input
                          value={row.rider}
                          onChange={(e) => upd({ rider: e.target.value })}
                          placeholder="Rider notes"
                          className={`${ET_FIELD} sm:col-span-3`}
                          disabled={busy !== null}
                        />
                        <select
                          value={row.riderStatus}
                          onChange={(e) => upd({ riderStatus: e.target.value })}
                          className={ET_FIELD}
                          disabled={busy !== null}
                        >
                          {RIDER_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              Rider: {humanize(s)}
                            </option>
                          ))}
                        </select>
                        <input
                          value={row.travel}
                          onChange={(e) => upd({ travel: e.target.value })}
                          placeholder="Travel notes"
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        />
                        <select
                          value={row.travelStatus}
                          onChange={(e) => upd({ travelStatus: e.target.value })}
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        >
                          {TRAVEL_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              Travel: {humanize(s)}
                            </option>
                          ))}
                        </select>
                        <select
                          value={row.stayStatus}
                          onChange={(e) => upd({ stayStatus: e.target.value })}
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        >
                          {STAY_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-[#15110d]">
                              Stay: {humanize(s)}
                            </option>
                          ))}
                        </select>
                        <input
                          value={row.stay}
                          onChange={(e) => upd({ stay: e.target.value })}
                          placeholder="Stay notes"
                          className={`${ET_FIELD} sm:col-span-2`}
                          disabled={busy !== null}
                        />
                        <input
                          value={row.notes}
                          onChange={(e) => upd({ notes: e.target.value })}
                          placeholder="Notes"
                          className={`${ET_FIELD} sm:col-span-4`}
                          disabled={busy !== null}
                        />
                        <button
                          type="button"
                          onClick={() => setArtists((prev) => prev.filter((_, i) => i !== index))}
                          disabled={busy !== null}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#5a2f35] bg-[#1d1113] px-2 py-2 text-[10px] font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={saveArtists}
                disabled={busy !== null}
                className={ET_BTN_PRIMARY}
              >
                {busy === "artists" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save artists
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2c251c] bg-[#120f0c] p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
              Notes
            </p>
            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesDirty(true);
              }}
              rows={2}
              className={`${ET_FIELD} mt-2`}
              disabled={busy !== null}
              placeholder="Rooming notes, pickup plan, VIP requirements…"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={saveNotes}
                disabled={!notesDirty || busy !== null}
                className={ET_BTN_SMALL}
              >
                {busy === "notes" ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                Save notes
              </button>
            </div>
          </div>

          {summary.discipline?.note && (
            <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-[#8f8069]">
              <BedDouble className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c9a24f]" />
              {summary.discipline.note}
            </p>
          )}
          {disclaimer && <EtNotice>{disclaimer}</EtNotice>}
        </div>
      )}
    </ToolCard>
  );
}
