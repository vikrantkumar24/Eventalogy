"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Gem,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCw,
  Trash2,
  Users,
} from "lucide-react";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import { BUILTIN_LIBRARY, libraryItemToAddObject } from "@/components/wedding3d/library";
import type { DesignObject, DesignPlan, LibraryItem, RevisionOp } from "@/components/wedding3d/types";
import { findFreeSpots, libraryTemplate, validatePlacement } from "@/components/wedding3d/validation";
import { listDesigns } from "@/components/wedding3d/api";
import PlanCanvas from "./PlanCanvas";
import { useStudioSession } from "./StudioSession";
import {
  completePartyRoom,
  createPartyRoom,
  finalizeParty,
  getPartyDesign,
  getPartyRoom,
  joinPartyRoom,
  listMyPartyRooms,
  revisePartyDesign,
  setPartyLocked,
  updatePartyMember,
  type PartyRoom,
} from "./studioApi";
import { joinStudioPath, studioHref, useStudioBase } from "./studioPaths";
import { copyText } from "./previewUrl";

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";

function errText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function memberName(member: { uid: string; name?: string; email?: string }): string {
  return member.name || member.email || `Member ${member.uid.slice(0, 6)}`;
}

function roleTone(role: string): string {
  if (role === "owner") return "border-[#5a4826] bg-[#221a10] text-[#f2d593]";
  if (role === "editor") return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export default function PartyRoom() {
  const { user } = useStudioSession();
  const base = useStudioBase();
  const [token, setToken] = useState<string | null>(null);

  const [rooms, setRooms] = useState<PartyRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [activeRoom, setActiveRoom] = useState<PartyRoom | null>(null);
  const [activeDesign, setActiveDesign] = useState<DesignPlan | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [designLoading, setDesignLoading] = useState(false);
  const [designError, setDesignError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [addLibraryId, setAddLibraryId] = useState(BUILTIN_LIBRARY[0]?.id || "");
  const [confirmFinalize, setConfirmFinalize] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [myDesigns, setMyDesigns] = useState<DesignPlan[]>([]);
  const [createName, setCreateName] = useState("");
  const [createDesignId, setCreateDesignId] = useState("");
  const [createEventId, setCreateEventId] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const bootRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    getIdTokenSafe(user)
      .then(setToken)
      .catch(() => setToken(null));
  }, [user]);

  useEffect(() => {
    if (!token || bootRef.current) return;
    bootRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (code) setJoinCode(code.trim().toUpperCase());
    const designId = params.get("designId");
    if (designId) setCreateDesignId(designId);
  }, [token]);

  const loadRooms = useCallback(async () => {
    if (!token) return;
    setRoomsLoading(true);
    setRoomsError(null);
    try {
      const list = await listMyPartyRooms(token);
      setRooms(list);
    } catch (error) {
      setRoomsError(errText(error, "Could not load your Party rooms."));
    } finally {
      setRoomsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms, reloadTick]);

  useEffect(() => {
    if (!token) return;
    listDesigns(token)
      .then((list) => setMyDesigns(Array.isArray(list) ? list : []))
      .catch(() => setMyDesigns([]));
  }, [token]);

  const loadDesignForRoom = useCallback(
    async (roomId: string) => {
      if (!token) return;
      setDesignLoading(true);
      setDesignError(null);
      try {
        const design = await getPartyDesign(token, roomId);
        setActiveDesign(design);
        if (!design) setDesignError(null);
      } catch (error) {
        setActiveDesign(null);
        setDesignError(errText(error, "Could not load the shared design for this room."));
      } finally {
        setDesignLoading(false);
      }
    },
    [token]
  );

  const openRoomById = useCallback(
    async (roomId: string, fallback?: PartyRoom | null) => {
      if (!token) return;
      setActionError(null);
      setSelectedObjectId(null);
      setConfirmFinalize(false);
      if (fallback) setActiveRoom(fallback);
      setRoomLoading(true);
      setActiveDesign(null);
      setDesignError(null);
      try {
        const room = await getPartyRoom(token, roomId);
        setActiveRoom(room);
        await loadDesignForRoom(room.id || roomId);
      } catch (error) {
        if (fallback) {
          setActiveRoom(fallback);
          await loadDesignForRoom(fallback.id);
        } else {
          setActionError(errText(error, "Could not open this room."));
        }
      } finally {
        setRoomLoading(false);
      }
    },
    [token, loadDesignForRoom]
  );

  const refreshActiveRoom = useCallback(async () => {
    if (!token || !activeRoom) return;
    setActionError(null);
    await openRoomById(activeRoom.id, activeRoom);
  }, [token, activeRoom, openRoomById]);

  const createRoom = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || createBusy) return;
    const name = createName.trim();
    if (name.length < 2) {
      setCreateError("Give this room a name, like “Priya’s Wedding Planning”.");
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    try {
      const room = await createPartyRoom(token, {
        name,
        ...(createDesignId ? { designId: createDesignId } : {}),
        ...(createEventId.trim() ? { eventId: createEventId.trim() } : {}),
      });
      setCreateName("");
      setCreateEventId("");
      setActiveRoom(room);
      setSelectedObjectId(null);
      setConfirmFinalize(false);
      setReloadTick((n) => n + 1);
      if (room.id) {
        setRoomLoading(true);
        try {
          const fresh = await getPartyRoom(token, room.id);
          setActiveRoom(fresh);
          await loadDesignForRoom(fresh.id);
        } catch {
          if (room.designId) await loadDesignForRoom(room.id);
        } finally {
          setRoomLoading(false);
        }
      }
    } catch (error) {
      setCreateError(errText(error, "Could not create this Party room."));
    } finally {
      setCreateBusy(false);
    }
  };

  const joinRoom = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || joinBusy) return;
    const code = joinCode.trim();
    if (code.length < 4) {
      setJoinError("Enter the room code shared by the owner.");
      return;
    }
    setJoinBusy(true);
    setJoinError(null);
    try {
      const joined = await joinPartyRoom(token, code);
      setReloadTick((n) => n + 1);
      let targetId = joined.id;
      if (!targetId) {
        const list = await listMyPartyRooms(token);
        const match = list.find((room) => room.code && room.code.toUpperCase() === code.toUpperCase());
        targetId = match?.id || "";
      }
      if (!targetId) {
        setJoinError("Joined, but the room id was not returned. Open it from “My rooms” below.");
        return;
      }
      await openRoomById(targetId, joined.id ? joined : null);
      setJoinCode("");
    } catch (error) {
      setJoinError(errText(error, "Could not join this room. Check the code and try again."));
    } finally {
      setJoinBusy(false);
    }
  };

  const myUid = user?.uid || "";
  const myRole = useMemo(() => {
    if (!activeRoom) return "viewer";
    if (activeRoom.ownerId && activeRoom.ownerId === myUid) return "owner";
    const member = activeRoom.members.find((m) => m.uid === myUid);
    return member?.role || "viewer";
  }, [activeRoom, myUid]);
  const isOwner = myRole === "owner";
  const isCompleted = Boolean(activeRoom?.completed) || activeRoom?.status === "completed";
  const isLocked = Boolean(activeRoom?.locked) || activeRoom?.status === "locked";
  const isFinalized =
    Boolean(activeRoom?.finalized) ||
    activeRoom?.status === "finalized" ||
    activeRoom?.status === "locked" ||
    isCompleted;
  const canEdit = (isOwner || myRole === "editor") && !isLocked && !isFinalized && !isCompleted;
  const maxMembers = activeRoom?.maxMembers || 6;

  const inviteLink = activeRoom
    ? `${typeof window !== "undefined" ? window.location.origin : "https://studio.eventalogy.com"}${joinStudioPath(
        `/party?code=${encodeURIComponent(activeRoom.code || "")}`,
        base
      )}`
    : "";

  const copyInvite = async () => {
    if (!inviteLink) return;
    const ok = await copyText(inviteLink);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setActionError("Could not copy automatically — select the link and copy it manually.");
    }
  };

  const changeMemberRole = async (uid: string, role: string) => {
    if (!token || !activeRoom || !isOwner) return;
    setActionError(null);
    setActionBusy(`role:${uid}`);
    try {
      const updated = await updatePartyMember(token, activeRoom.id, uid, { role });
      if (updated) setActiveRoom(updated);
      else {
        setActiveRoom({
          ...activeRoom,
          members: activeRoom.members.map((m) => (m.uid === uid ? { ...m, role } : m)),
        });
      }
    } catch (error) {
      setActionError(errText(error, "Could not update this member's role."));
    } finally {
      setActionBusy(null);
    }
  };

  const removeMember = async (uid: string) => {
    if (!token || !activeRoom || !isOwner) return;
    setActionError(null);
    setActionBusy(`remove:${uid}`);
    try {
      let updated: PartyRoom | null = null;
      try {
        updated = await updatePartyMember(token, activeRoom.id, uid, { remove: true });
      } catch {
        updated = await updatePartyMember(token, activeRoom.id, uid, { role: "remove" });
      }
      if (updated) setActiveRoom(updated);
      else setActiveRoom({ ...activeRoom, members: activeRoom.members.filter((m) => m.uid !== uid) });
    } catch (error) {
      setActionError(errText(error, "Could not remove this member."));
    } finally {
      setActionBusy(null);
    }
  };

  const lockRoom = async () => {
    if (!token || !activeRoom || !isOwner || isLocked) return;
    setActionError(null);
    setActionBusy("lock");
    try {
      const updated = await setPartyLocked(token, activeRoom.id, true);
      if (updated) setActiveRoom(updated);
      else setActiveRoom({ ...activeRoom, locked: true, status: "locked" });
    } catch (error) {
      setActionError(errText(error, "Could not lock this room."));
    } finally {
      setActionBusy(null);
    }
  };

  const finalizeRoom = async () => {
    if (!token || !activeRoom || !isOwner) return;
    if (!confirmFinalize) {
      setConfirmFinalize(true);
      return;
    }
    setActionError(null);
    setActionBusy("finalize");
    try {
      const updated = await finalizeParty(token, activeRoom.id);
      if (updated) setActiveRoom(updated);
      else setActiveRoom({ ...activeRoom, finalized: true, status: "finalized" });
      setConfirmFinalize(false);
    } catch (error) {
      setActionError(errText(error, "Could not finalize this room."));
    } finally {
      setActionBusy(null);
    }
  };

  const completeRoom = async () => {
    if (!token || !activeRoom || !isOwner || isCompleted) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Mark this event as completed? The party room becomes read-only for everyone."
      )
    ) {
      return;
    }
    setActionError(null);
    setActionBusy("complete");
    try {
      const updated = await completePartyRoom(token, activeRoom.id);
      if (updated) setActiveRoom(updated);
      else setActiveRoom({ ...activeRoom, completed: true, status: "completed", locked: true });
    } catch (error) {
      setActionError(errText(error, "Could not mark this event completed."));
    } finally {
      setActionBusy(null);
    }
  };

  const applyDesignRevision = useCallback(
    async (operations: RevisionOp[], label: string): Promise<boolean> => {
      if (!token || !activeRoom || !activeDesign) return false;
      setActionError(null);
      setActionBusy("design");
      try {
        const updated = await revisePartyDesign(
          token,
          activeRoom.id,
          operations,
          activeDesign.version,
          label
        );
        if (updated) setActiveDesign(updated);
        else {
          const fresh = await getPartyDesign(token, activeRoom.id);
          setActiveDesign(fresh);
        }
        return true;
      } catch (error) {
        setActionError(errText(error, "Could not save that change to the shared design."));
        return false;
      } finally {
        setActionBusy(null);
      }
    },
    [token, activeRoom, activeDesign]
  );

  const handleCommitMove = useCallback(
    (objectId: string, x: number, y: number) => {
      if (!canEdit || !activeDesign) return;
      const obj = activeDesign.objects.find((o) => o.id === objectId);
      if (!obj) return;
      if (Math.abs(obj.x - x) < 0.001 && Math.abs(obj.y - y) < 0.001) return;
      void applyDesignRevision([{ op: "move", objectId, x, y }], `Move ${obj.label}`);
    },
    [canEdit, activeDesign, applyDesignRevision]
  );

  const selectedObject: DesignObject | null = useMemo(
    () => activeDesign?.objects.find((o) => o.id === selectedObjectId) || null,
    [activeDesign, selectedObjectId]
  );

  const rotateSelected = () => {
    if (!canEdit || !activeDesign || !selectedObject) return;
    const rotation = (((selectedObject.rotation || 0) + 90) % 360 + 360) % 360;
    void applyDesignRevision(
      [{ op: "update", objectId: selectedObject.id, patch: { rotation } }],
      `Rotate ${selectedObject.label}`
    );
  };

  const removeSelected = () => {
    if (!canEdit || !activeDesign || !selectedObject || selectedObject.locked) return;
    void applyDesignRevision([{ op: "remove", objectId: selectedObject.id }], `Remove ${selectedObject.label}`).then(
      (ok) => {
        if (ok) setSelectedObjectId(null);
      }
    );
  };

  const addLibraryItem = () => {
    if (!canEdit || !activeDesign) return;
    const item: LibraryItem | undefined = BUILTIN_LIBRARY.find((entry) => entry.id === addLibraryId);
    if (!item) return;
    const spots = findFreeSpots(activeDesign, libraryTemplate(item), 1, { zone: "any" });
    if (spots.length === 0) {
      setActionError(`No safe floor space for "${item.name}" (${item.width}m × ${item.depth}m).`);
      return;
    }
    const sameType = activeDesign.objects.filter((o) => o.type === item.type).length;
    const label = sameType === 0 ? item.name : `${item.name} #${sameType + 1}`;
    const check = validatePlacement(
      activeDesign,
      { ...libraryTemplate(item), x: spots[0].x, y: spots[0].y },
      {}
    );
    if (!check.ok) {
      setActionError(check.message);
      return;
    }
    void applyDesignRevision(
      [{ op: "add", object: { ...libraryItemToAddObject(item, spots[0].x, spots[0].y), label } }],
      `Add ${item.name}`
    );
  };

  /* ---------------------------- Render ---------------------------- */

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
      <div className="flex items-center gap-3">
        <a
          href={joinStudioPath("/", base)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] transition hover:border-[#c9a24f]"
          title="Studio home"
          aria-label="Back to Studio home"
        >
          <ArrowLeft className="h-4 w-4" />
        </a>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
          <Users className="h-4 w-4 text-[#e4bf72]" />
        </span>
        <div className="leading-tight">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY STUDIO</p>
          <p className="text-sm font-bold text-[#f8f1e4]">Party · plan together</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {user?.email && (
          <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
            {user.email}
          </span>
        )}
        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          disabled={roomsLoading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${roomsLoading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
    </header>
  );

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.12), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.08), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        {header}

        <main className="flex-1 py-6">
          {!activeRoom ? (
            <div className="space-y-6">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                  <Users className="h-3.5 w-3.5" /> Family co-planning
                </p>
                <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-4xl">
                  Plan together in a shared Party room
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#a99c88]">
                  One paid event plan includes up to <strong className="text-[#f2d593]">6 people</strong>{" "}
                  in the same Party room — shared plan, Stud AI context and history stay together
                  until the event is completed. Owners and editors can move, rotate, add or remove
                  pieces; viewers can watch live. The owner can lock edits, finalize the plan or mark
                  the event completed when it is over.
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Join by code */}
                <form
                  onSubmit={joinRoom}
                  className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5 sm:p-6"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                    Join with a code
                  </p>
                  <h2 className="mt-1 text-base font-bold text-[#f7f0e2]">Have an invite code?</h2>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8f8069]">
                    Enter the room code the owner shared with you. You will join as an editor with
                    access to the shared plan; the owner can change your role to viewer at any time.
                  </p>
                  <label className="mt-4 block">
                    <span className={LABEL}>Room code</span>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                      placeholder="e.g. PARTY-7K2M"
                      maxLength={24}
                      className={`${FIELD} font-mono tracking-[0.18em]`}
                      disabled={joinBusy}
                    />
                  </label>
                  {joinError && (
                    <p className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
                      {joinError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={joinBusy || !token}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-55"
                  >
                    {joinBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                    Join Party room
                  </button>
                </form>

                {/* Create room */}
                <form
                  onSubmit={createRoom}
                  className="rounded-3xl border border-[#4a3c24] bg-gradient-to-br from-[#1b150f] to-[#120f0c] p-5 sm:p-6"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                    Create a room (you are the owner)
                  </p>
                  <h2 className="mt-1 text-base font-bold text-[#f7f0e2]">Start a new Party room</h2>
                  <div className="mt-4 grid gap-3">
                    <label className="block">
                      <span className={LABEL}>Room name</span>
                      <input
                        type="text"
                        value={createName}
                        onChange={(event) => setCreateName(event.target.value)}
                        placeholder="e.g. Priya & Arjun Wedding Plan"
                        maxLength={80}
                        className={FIELD}
                        disabled={createBusy}
                      />
                    </label>
                    <label className="block">
                      <span className={LABEL}>Link an existing plan (optional)</span>
                      <select
                        value={createDesignId}
                        onChange={(event) => setCreateDesignId(event.target.value)}
                        className={FIELD}
                        disabled={createBusy}
                      >
                        <option value="" className="bg-[#15110d]">
                          No linked plan — start from scratch
                        </option>
                        {myDesigns.map((design) => (
                          <option
                            key={design.designId}
                            value={design.designId}
                            className="bg-[#15110d]"
                          >
                            {design.eventTitle || "Untitled plan"} · v{design.version}
                          </option>
                        ))}
                        {createDesignId && !myDesigns.some((d) => d.designId === createDesignId) && (
                          <option value={createDesignId} className="bg-[#15110d]">
                            Linked plan ({createDesignId.slice(0, 8)}…)
                          </option>
                        )}
                      </select>
                    </label>
                    <label className="block">
                      <span className={LABEL}>Event ID (optional)</span>
                      <input
                        type="text"
                        value={createEventId}
                        onChange={(event) => setCreateEventId(event.target.value)}
                        placeholder="Use if this room belongs to a booked event"
                        className={FIELD}
                        disabled={createBusy}
                      />
                    </label>
                  </div>
                  {createError && (
                    <p className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
                      {createError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={createBusy || !token}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-55"
                  >
                    {createBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Create room &amp; get code
                  </button>
                </form>
              </div>

              {/* My rooms */}
              <section>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                      My rooms
                    </p>
                    <h2 className="mt-1 text-base font-bold text-[#f7f0e2]">Rooms you own or joined</h2>
                  </div>
                </div>
                {roomsLoading ? (
                  <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#2f281f] bg-[#120f0c] px-4 py-4 text-xs text-[#b8aa93]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Loading your rooms…
                  </div>
                ) : roomsError ? (
                  <div className="mt-4 rounded-2xl border border-[#3a3024] bg-[#120f0c] px-4 py-4 text-xs leading-relaxed text-[#b8aa93]">
                    {roomsError}
                    <button
                      type="button"
                      onClick={() => setReloadTick((n) => n + 1)}
                      className="ml-2 font-semibold text-[#c9a24f] underline underline-offset-2"
                    >
                      Try again
                    </button>
                  </div>
                ) : rooms.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-[#3a3024] bg-[#0f0c09] px-4 py-5 text-xs text-[#8f8069]">
                    No Party rooms yet. Create one above, or join with a code.
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {rooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => void openRoomById(room.id, room)}
                        className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4 text-left transition hover:border-[#c9a24f] hover:bg-[#17130e]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-full border border-[#3a3024] bg-[#1a1510] px-2.5 py-0.5 text-[10px] font-semibold text-[#d6b25e]">
                            {room.code || "No code"}
                          </span>
                          <span className="text-[10px] text-[#8a7c68]">
                            {room.members.length} member{room.members.length === 1 ? "" : "s"}
                          </span>
                        </div>
                        <h3 className="mt-3 line-clamp-2 text-sm font-bold text-[#f7f0e2]">{room.name}</h3>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[9.5px]">
                          {room.finalized && (
                            <span className="rounded-full border border-[#2b4a36] bg-[#12241a] px-2 py-0.5 font-semibold text-[#8fe3b3]">
                              Finalized
                            </span>
                          )}
                          {room.locked && !room.finalized && (
                            <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 font-semibold text-[#e6c27a]">
                              Locked
                            </span>
                          )}
                          {!room.locked && !room.finalized && (
                            <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2 py-0.5 font-semibold text-[#c9bca6]">
                              Open
                            </span>
                          )}
                          {room.designId && (
                            <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2 py-0.5 font-semibold text-[#c9bca6]">
                              Shared plan
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    setActiveDesign(null);
                    setActionError(null);
                    setReloadTick((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> All rooms
                </button>
                <button
                  type="button"
                  onClick={() => void refreshActiveRoom()}
                  disabled={roomLoading || designLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${roomLoading || designLoading ? "animate-spin" : ""}`} />
                  Refresh room
                </button>
              </div>

              {actionError && (
                <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                  {actionError}
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                {/* Design panel */}
                <section className="min-w-0 rounded-3xl border border-[#3b3123] bg-[#110e0b] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                        Shared 2D plan
                      </p>
                      <h1 className="mt-1 font-display text-2xl font-extrabold text-[#fbf5e8]">
                        {activeRoom.name}
                      </h1>
                      <p className="mt-1 text-[11px] text-[#9c8e79]">
                        {activeDesign
                          ? `${activeDesign.eventTitle || "Linked plan"} · v${activeDesign.version} r${activeDesign.revision} · ${activeDesign.objects.length} items`
                          : activeRoom.designId
                            ? "Loading linked design…"
                            : "No design linked to this room yet."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${roleTone(myRole)}`}
                      >
                        <Crown className="h-3 w-3" /> You: {myRole}
                      </span>
                      {isFinalized ? (
                        <span className="rounded-full border border-[#2b4a36] bg-[#12241a] px-2.5 py-1 font-semibold text-[#8fe3b3]">
                          Finalized
                        </span>
                      ) : isLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#5d4a27] bg-[#221a10] px-2.5 py-1 font-semibold text-[#e6c27a]">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1 font-semibold text-[#c9bca6]">
                          Open for edits
                        </span>
                      )}
                    </div>
                  </div>

                  {!canEdit && (
                    <div className="mt-3 rounded-xl border border-[#3a3024] bg-[#15110d] px-3 py-2 text-[11px] text-[#b8aa93]">
                      {isFinalized
                        ? "This room is finalized — the shared plan is read-only."
                        : isLocked
                          ? "This room is locked by the owner — editing is paused."
                          : "You are a viewer in this room. You can watch the shared plan but not edit it."}
                    </div>
                  )}

                  {canEdit && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#2c251c] bg-[#15110d] p-2.5">
                      <select
                        value={addLibraryId}
                        onChange={(event) => setAddLibraryId(event.target.value)}
                        aria-label="Library item to add"
                        className="max-w-[220px] flex-1 rounded-lg border border-[#3d3325] bg-[#0f0c09] px-2.5 py-1.5 text-[11px] text-[#e8dcc8] outline-none focus:border-[#c9a24f]"
                      >
                        {BUILTIN_LIBRARY.map((item) => (
                          <option key={item.id} value={item.id} className="bg-[#15110d]">
                            {item.name} · {item.width}×{item.depth}m
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={addLibraryItem}
                        disabled={actionBusy !== null}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#4d3d22] bg-[#221a10] px-2.5 py-1.5 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                      {selectedObject && (
                        <>
                          <button
                            type="button"
                            onClick={rotateSelected}
                            disabled={actionBusy !== null || selectedObject.locked}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#3a3024] px-2.5 py-1.5 text-[11px] font-semibold text-[#d0c2aa] transition hover:border-[#c9a24f] disabled:opacity-45"
                          >
                            <RotateCw className="h-3.5 w-3.5" /> Rotate 90°
                          </button>
                          <button
                            type="button"
                            onClick={removeSelected}
                            disabled={actionBusy !== null || selectedObject.locked}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#5a2f35] bg-[#1d1113] px-2.5 py-1.5 text-[11px] font-semibold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {selectedObject && (
                    <p className="mt-2 text-[10.5px] text-[#8f8069]">
                      Selected: <span className="font-semibold text-[#e8dcc8]">{selectedObject.label}</span> ·{" "}
                      {Math.round(selectedObject.x * 10) / 10}m, {Math.round(selectedObject.y * 10) / 10}m ·{" "}
                      {selectedObject.width}m × {selectedObject.depth}m
                      {selectedObject.locked ? " · locked" : ""}
                    </p>
                  )}

                  <div className="mt-3 h-[440px] overflow-hidden rounded-2xl border border-[#2f281f] bg-[#0d0b09] sm:h-[520px]">
                    {roomLoading || designLoading ? (
                      <div className="flex h-full items-center justify-center gap-2 text-xs text-[#b8aa93]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Loading shared plan…
                      </div>
                    ) : activeDesign ? (
                      <PlanCanvas
                        plan={activeDesign}
                        interactive={canEdit}
                        selectedId={selectedObjectId}
                        onSelectObject={setSelectedObjectId}
                        onCommitMove={handleCommitMove}
                        className="h-full w-full"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-xs text-[#8f8069]">
                        {designError || "No design is linked to this room yet."}
                        {isOwner && (
                          <a
                            href={joinStudioPath("/workspace", base)}
                            className="mt-1 rounded-lg border border-[#3a3024] px-3 py-1.5 text-[11px] font-semibold text-[#e6c37c] hover:border-[#c9a24f]"
                          >
                            Open 2D workspace
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  {canEdit && activeDesign && (
                    <p className="mt-2 text-[10px] leading-relaxed text-[#7d705e]">
                      Drag any unlocked piece to move it — changes save straight to the shared plan.
                      Select a piece to rotate or remove it. {actionBusy === "design" ? "Saving…" : ""}
                    </p>
                  )}
                </section>

                {/* Sidebar: invite, members, owner controls */}
                <aside className="space-y-4">
                  <div className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                      Invite family &amp; friends
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="rounded-lg border border-[#4b3c23] bg-[#1c160e] px-3 py-1.5 font-mono text-sm font-bold tracking-[0.18em] text-[#f2d593]">
                        {activeRoom.code || "—"}
                      </span>
                      <span className="text-[10px] text-[#8f8069]">Share this room code</span>
                    </div>
                    <div className="mt-3">
                      <p className={LABEL}>Invite link (requires sign-in)</p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={inviteLink}
                          onFocus={(event) => event.currentTarget.select()}
                          aria-label="Party invite link"
                          className="min-w-0 flex-1 rounded-lg border border-[#3d3325] bg-[#0f0c09] px-2.5 py-1.5 text-[10.5px] text-[#e8dcc8] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void copyInvite()}
                          disabled={!activeRoom.code}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#4d3d22] bg-[#221a10] px-2.5 py-1.5 text-[10.5px] font-bold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-45"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                        Members ({activeRoom.members.length}/{maxMembers})
                      </p>
                      {isOwner && <span className="text-[9.5px] text-[#8f8069]">Owner controls</span>}
                    </div>
                    {activeRoom.members.length >= maxMembers && (
                      <p className="mt-1 text-[10px] text-[#e6c27a]">
                        Party is full — {maxMembers} people are included in this paid event plan.
                      </p>
                    )}
                    <div className="mt-3 space-y-2">
                      {activeRoom.members.length === 0 && (
                        <p className="text-[11px] text-[#8f8069]">No members listed yet.</p>
                      )}
                      {activeRoom.members.map((member) => {
                        const memberIsOwner =
                          member.role === "owner" || (activeRoom.ownerId && member.uid === activeRoom.ownerId);
                        return (
                          <div
                            key={member.uid}
                            className="rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-[11.5px] font-semibold text-[#e8dcc8]">
                                  {memberName(member)}
                                  {member.uid === myUid ? " (you)" : ""}
                                </p>
                                {member.email && member.name && (
                                  <p className="truncate text-[10px] text-[#8f8069]">{member.email}</p>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold capitalize ${roleTone(member.role)}`}
                              >
                                {member.role}
                              </span>
                            </div>
                            {isOwner && !memberIsOwner && (
                              <div className="mt-2 flex items-center gap-2">
                                <select
                                  value={member.role === "editor" ? "editor" : "viewer"}
                                  onChange={(event) => void changeMemberRole(member.uid, event.target.value)}
                                  disabled={actionBusy !== null}
                                  aria-label={`Role for ${memberName(member)}`}
                                  className="flex-1 rounded-lg border border-[#3d3325] bg-[#0f0c09] px-2 py-1 text-[10.5px] text-[#e8dcc8] outline-none focus:border-[#c9a24f]"
                                >
                                  <option value="editor" className="bg-[#15110d]">
                                    Editor — can edit plan
                                  </option>
                                  <option value="viewer" className="bg-[#15110d]">
                                    Viewer — read only
                                  </option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void removeMember(member.uid)}
                                  disabled={actionBusy !== null}
                                  className="rounded-lg border border-[#5a2f35] bg-[#1d1113] px-2 py-1 text-[10px] font-semibold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-45"
                                >
                                  {actionBusy === `remove:${member.uid}` ? "…" : "Remove"}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                      Owner controls
                    </p>
                    {isOwner ? (
                      <>
                        <p className="mt-1.5 text-[10.5px] leading-relaxed text-[#8f8069]">
                          Locking pauses edits from everyone. Finalizing closes
                          the room permanently as the agreed shared plan.
                        </p>
                        <div className="mt-3 flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => void lockRoom()}
                            disabled={actionBusy !== null || isFinalized || isLocked}
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-3.5 py-2.5 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e] disabled:opacity-45"
                          >
                            {actionBusy === "lock" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            {isLocked ? "Room locked" : "Lock room (pause edits)"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void finalizeRoom()}
                            disabled={actionBusy !== null || isFinalized}
                            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition disabled:opacity-45 ${
                              confirmFinalize
                                ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308]"
                                : "border border-[#2b4a36] bg-[#12241a] text-[#8fe3b3] hover:border-[#4a7a5c]"
                            }`}
                          >
                            {actionBusy === "finalize" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {isFinalized
                              ? "Room finalized"
                              : confirmFinalize
                                ? "Tap again to confirm finalize"
                                : "Finalize room"}
                          </button>
                          {confirmFinalize && !isFinalized && (
                            <button
                              type="button"
                              onClick={() => setConfirmFinalize(false)}
                              className="text-[10.5px] font-semibold text-[#c9bca6] underline underline-offset-2"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void completeRoom()}
                            disabled={actionBusy !== null || isCompleted}
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#3a3024] bg-[#17120e] px-3.5 py-2.5 text-xs font-bold text-[#c9bca6] transition hover:border-[#6b5736] disabled:opacity-45"
                          >
                            {actionBusy === "complete" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {isCompleted ? "Event completed" : "Mark event completed"}
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#8f8069]">
                        Only the room owner can change roles, lock, finalize or complete this room. Up to {maxMembers} people are included on one paid event plan.
                      </p>
                    )}
                    {activeRoom.designId && (
                      <a
                        href={studioHref(`/workspace?designId=${encodeURIComponent(activeRoom.designId)}`)}
                        className="mt-3 inline-block text-[10.5px] font-semibold text-[#c9a24f] underline underline-offset-2 hover:text-[#f2d593]"
                      >
                        Open plan in 2D workspace
                      </a>
                    )}
                  </div>
                </aside>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
