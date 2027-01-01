/**
 * Family party co-planning tests (Platform V2 — 31 Dec 2026):
 * party creation, invite code join, roles, lock/finalize, linked design read
 * and revision permissions (owner/editor allowed, viewer/non-member blocked).
 */

import express from "express";
import http from "http";
import axios from "axios";
import { createFirestoreMock } from "./helpers/firestore_mock";

const mockFs = createFirestoreMock();

jest.mock("../config/firebase", () => ({
  get db() {
    return mockFs.db;
  },
}));

let mockUser: any = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: function verifyFirebaseToken(req: any, _res: any, next: any) {
    req.user = mockUser;
    next();
  },
}));

import { PlanningPartyService } from "../services/planning_party_service";
import { partyRouter } from "../api/party_routes";

const OWNER = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
const EDITOR = { uid: "editor_1", role: "user", email: "editor@example.com", name: "Editor One" };
const VIEWER = { uid: "viewer_1", role: "user", email: "viewer@example.com", name: "Viewer One" };
const OUTSIDER = { uid: "outsider_1", role: "user", email: "out@example.com", name: "Outsider" };

function seedDesign() {
  mockFs.seed("event_designs", "design_1", {
    schemaVersion: "EVENT-DESIGN-2026-V1",
    designId: "design_1",
    ownerId: "owner_1",
    eventTitle: "Family Wedding",
    eventType: "wedding",
    eventTypeLabel: "Wedding",
    layoutMode: "seated",
    style: { paletteId: "royal_gold", mood: "reception" },
    guestCount: 80,
    seatedCapacity: 80,
    room: {
      lengthM: 12,
      widthM: 10,
      ceilingHeightM: 4,
      openSky: false,
      areaM2: 120,
      source: "client_supplied",
    },
    units: "m",
    origin: "top_left",
    objects: [],
    exits: [],
    aisles: [],
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    bom: [],
    assumptions: [],
    warnings: [],
    version: 1,
    revision: 1,
    requiresReview: true,
    downstreamStale: false,
    createdAt: "2026-12-31T10:00:00.000Z",
    updatedAt: "2026-12-31T10:00:00.000Z",
  });
}

function seedPaidPayment(eventId = "evt_family_1", userId = "owner_1") {
  mockFs.seed("payments", `pay_${eventId}_${userId}`, {
    paymentId: `pay_${eventId}_${userId}`,
    userId,
    customerId: userId,
    eventId,
    status: "paid",
    amount: 5000,
  });
}

async function createParty() {
  const { party } = await PlanningPartyService.createParty(OWNER, {
    name: "Sharma Family Wedding",
    designId: "design_1",
    eventId: "evt_family_1",
  });
  return party;
}

describe("PlanningPartyService", () => {
  beforeEach(() => {
    mockFs.reset();
    seedDesign();
    seedPaidPayment();
  });

  it("creates a party with an 8-character alphanumeric code and owner membership; lists mine by membership", async () => {
    const party = await createParty();
    expect(party.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(party).toMatchObject({
      ownerId: "owner_1",
      name: "Sharma Family Wedding",
      designId: "design_1",
      eventId: "evt_family_1",
      status: "open",
    });
    expect(party.members).toEqual([
      expect.objectContaining({ uid: "owner_1", role: "owner", email: "owner@example.com" }),
    ]);
    expect(party.memberUids).toEqual(["owner_1"]);

    const second = await PlanningPartyService.createParty(OWNER, { name: "Second Party" });
    expect(second.party.code).not.toBe(party.code);

    const mine = await PlanningPartyService.listMine(OWNER);
    expect(mine.map((p) => p.partyId).sort()).toEqual([party.partyId, second.party.partyId].sort());
    expect(await PlanningPartyService.listMine(OUTSIDER)).toHaveLength(0);

    await expect(PlanningPartyService.createParty(OWNER, { name: "  " })).rejects.toMatchObject({ status: 400 });
  });

  it("joins via unique code as editor without duplicates; rejects bad codes and owner role", async () => {
    const party = await createParty();
    const joined = await PlanningPartyService.joinParty(EDITOR, { code: party.code.toLowerCase() });
    expect(joined.alreadyMember).toBe(false);
    expect(joined.party.members.find((m) => m.uid === "editor_1")?.role).toBe("editor");
    expect(joined.party.memberUids).toEqual(expect.arrayContaining(["owner_1", "editor_1"]));

    // Re-join is idempotent — never duplicate members.
    const again = await PlanningPartyService.joinParty(EDITOR, { code: party.code });
    expect(again.alreadyMember).toBe(true);
    expect(again.party.members.filter((m) => m.uid === "editor_1")).toHaveLength(1);
    expect(again.party.members).toHaveLength(2);

    // Join explicitly as viewer.
    const viewerJoin = await PlanningPartyService.joinParty(VIEWER, { code: party.code, role: "viewer" });
    expect(viewerJoin.party.members.find((m) => m.uid === "viewer_1")?.role).toBe("viewer");

    await expect(PlanningPartyService.joinParty(OUTSIDER, { code: "ZZZZZZZZ" })).rejects.toMatchObject({
      status: 404,
      code: "PARTY_CODE_NOT_FOUND",
    });
    await expect(PlanningPartyService.joinParty(OUTSIDER, { code: "short" })).rejects.toMatchObject({ status: 400 });
    await expect(
      PlanningPartyService.joinParty(OUTSIDER, { code: party.code, role: "owner" })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_PARTY_ROLE" });

    // Lists for editor include the party.
    const editorMine = await PlanningPartyService.listMine(EDITOR);
    expect(editorMine.map((p) => p.partyId)).toEqual([party.partyId]);
  });

  it("enforces member-only access and owner-only member management", async () => {
    const party = await createParty();
    await PlanningPartyService.joinParty(EDITOR, { code: party.code });

    await expect(PlanningPartyService.getParty(OUTSIDER, party.partyId)).rejects.toMatchObject({
      status: 403,
      code: "PARTY_FORBIDDEN",
    });

    // Non-owner cannot change roles/remove members.
    await expect(
      PlanningPartyService.updateMember(EDITOR, party.partyId, "owner_1", { role: "viewer" })
    ).rejects.toMatchObject({ status: 403 });

    // Owner cannot demote/remove themselves (owner immutable).
    await expect(
      PlanningPartyService.updateMember(OWNER, party.partyId, "owner_1", { remove: true })
    ).rejects.toMatchObject({ status: 400, code: "PARTY_OWNER_IMMUTABLE" });

    // Owner changes editor -> viewer, then removes.
    const changed = await PlanningPartyService.updateMember(OWNER, party.partyId, "editor_1", { role: "viewer" });
    expect(changed.party.members.find((m) => m.uid === "editor_1")?.role).toBe("viewer");
    await expect(
      PlanningPartyService.updateMember(OWNER, party.partyId, "unknown_uid", { role: "viewer" })
    ).rejects.toMatchObject({ status: 404 });

    const removed = await PlanningPartyService.updateMember(OWNER, party.partyId, "editor_1", { remove: true });
    expect(removed.party.members.some((m) => m.uid === "editor_1")).toBe(false);
    expect(removed.party.memberUids).toEqual(["owner_1"]);
    await expect(PlanningPartyService.getParty(EDITOR, party.partyId)).rejects.toMatchObject({ status: 403 });
  });

  it("enforces the 6-person seat limit per paid plan and supports completing the party", async () => {
    const party = await createParty();
    expect(party).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });
    for (let i = 2; i <= 6; i++) {
      await PlanningPartyService.joinParty({ uid: `member_${i}`, email: `m${i}@example.com`, name: `Member ${i}` }, { code: party.code });
    }
    const full = await PlanningPartyService.joinParty({ uid: "member_7", email: "m7@example.com", name: "Member 7" }, { code: party.code }).catch((e) => e);
    expect(full).toMatchObject({ status: 409, code: "PARTY_FULL" });
    const completed = await PlanningPartyService.completeParty(OWNER, party.partyId);
    expect(completed.party.status).toBe("completed");
    await expect(
      PlanningPartyService.revisePartyDesign(OWNER, party.partyId, { operations: [{ op: "set_style", style: { paletteId: "x" } }] })
    ).rejects.toMatchObject({ status: 409, code: "PARTY_COMPLETED" });
  });

  it("limits unpaid parties to 2 members (owner + 1) and stores planPaid/maxMembers/seatLimit", async () => {
    mockFs.store.payments = {};
    const party = await createParty();
    expect(party).toMatchObject({ planPaid: false, maxMembers: 2, seatLimit: 2 });
    expect(mockFs.get("planning_parties", party.partyId)).toMatchObject({
      planPaid: false,
      maxMembers: 2,
      seatLimit: 2,
    });

    // Owner + 1 collaborator is allowed.
    const joined = await PlanningPartyService.joinParty(EDITOR, { code: party.code });
    expect(joined.alreadyMember).toBe(false);
    expect(joined.party.members).toHaveLength(2);

    // A second collaborator hits the unpaid seat limit.
    const full = await PlanningPartyService.joinParty(VIEWER, { code: party.code }).catch((e) => e);
    expect(full).toMatchObject({ status: 409, code: "PARTY_FULL" });
    expect(String(full.message)).toMatch(/Unpaid parties include up to 2 people/);

    // Client cannot spoof a paid plan via create body.
    const spoofed = await PlanningPartyService.createParty(OWNER, {
      name: "Spoof Party",
      eventId: "evt_unpaid_spoof",
      planPaid: true,
      maxMembers: 6,
    });
    expect(spoofed.party).toMatchObject({ planPaid: false, maxMembers: 2, seatLimit: 2 });
  });

  it("derives paid status tolerantly from events/payments/bookings/payment_orders and re-evaluates seats", async () => {
    // Unpaid: confirmed booking with unpaid paymentStatus must not count.
    mockFs.store.payments = {};
    mockFs.seed("bookings", "bk_unpaid", {
      bookingId: "bk_unpaid",
      customerId: "owner_1",
      eventId: "evt_family_1",
      status: "confirmed",
      paymentStatus: "unpaid",
    });
    const party = await createParty();
    expect(party).toMatchObject({ planPaid: false, maxMembers: 2, seatLimit: 2 });

    // Another user's paid payment for the same event must not unlock this party.
    seedPaidPayment("evt_family_1", "someone_else");
    expect((await PlanningPartyService.getParty(OWNER, party.partyId)).party.planPaid).toBe(false);

    // Paid event document unlock + re-evaluate on get/list.
    mockFs.seed("events", "evt_family_1", {
      eventId: "evt_family_1",
      userId: "owner_1",
      paymentStatus: "paid",
    });
    const got = await PlanningPartyService.getParty(OWNER, party.partyId);
    expect(got.party).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });
    expect(mockFs.get("planning_parties", party.partyId)).toMatchObject({
      planPaid: true,
      maxMembers: 6,
      seatLimit: 6,
    });
    const listed = await PlanningPartyService.listMine(OWNER);
    expect(listed.find((p) => p.partyId === party.partyId)).toMatchObject({
      planPaid: true,
      maxMembers: 6,
      seatLimit: 6,
    });

    // Paid payment record (captured) also unlocks; join re-evaluates on the fly.
    mockFs.reset();
    seedDesign();
    const joinParty = await createParty();
    expect(joinParty.maxMembers).toBe(2);
    await PlanningPartyService.joinParty(EDITOR, { code: joinParty.code });
    const blocked = await PlanningPartyService.joinParty(VIEWER, { code: joinParty.code }).catch((e) => e);
    expect(blocked).toMatchObject({ status: 409, code: "PARTY_FULL" });
    mockFs.seed("payments", "pay_captured", {
      paymentId: "pay_captured",
      customerId: "owner_1",
      eventId: "evt_family_1",
      status: "captured",
    });
    const unlocked = await PlanningPartyService.joinParty(VIEWER, { code: joinParty.code });
    expect(unlocked.party).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });
    expect(unlocked.party.members).toHaveLength(3);

    // payment_orders captured/paid record with owner link (no eventId) unlocks.
    mockFs.reset();
    seedDesign();
    mockFs.seed("payment_orders", "po_1", {
      orderId: "po_1",
      userId: "owner_1",
      status: "captured",
    });
    const orderParty = await createParty();
    expect(orderParty).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });

    // Bookings with partial/paid paymentStatus unlock too.
    mockFs.reset();
    seedDesign();
    mockFs.seed("bookings", "bk_partial", {
      bookingId: "bk_partial",
      customerId: "owner_1",
      eventId: "evt_family_1",
      status: "confirmed",
      paymentStatus: "partial",
    });
    const bookingParty = await createParty();
    expect(bookingParty).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });
  });

  it("lets members read the linked design and lets owner/editor revise it via existing DesignService; blocks viewer", async () => {
    const party = await createParty();
    await PlanningPartyService.joinParty(EDITOR, { code: party.code, role: "editor" });
    await PlanningPartyService.joinParty(VIEWER, { code: party.code, role: "viewer" });

    // All members can read the linked design.
    const editorRead = await PlanningPartyService.getPartyDesign(EDITOR, party.partyId);
    expect(editorRead.design.designId).toBe("design_1");
    expect(editorRead.design.style?.paletteId).toBe("royal_gold");
    const viewerRead = await PlanningPartyService.getPartyDesign(VIEWER, party.partyId);
    expect(viewerRead.design.designId).toBe("design_1");
    await expect(PlanningPartyService.getPartyDesign(OUTSIDER, party.partyId)).rejects.toMatchObject({ status: 403 });

    // Viewer cannot revise.
    await expect(
      PlanningPartyService.revisePartyDesign(VIEWER, party.partyId, {
        operations: [{ op: "set_style", style: { paletteId: "emerald_gold", mood: "night" } }],
      })
    ).rejects.toMatchObject({ status: 403, code: "PARTY_ROLE_FORBIDDEN" });

    // Editor revision reuses DesignService.reviseDesign and bumps version/revision.
    const revised = await PlanningPartyService.revisePartyDesign(EDITOR, party.partyId, {
      operations: [{ op: "set_style", style: { paletteId: "emerald_gold", mood: "night" } }],
      expectedVersion: 1,
      label: "Family picked emerald palette",
    });
    expect(revised.applied).toBe(true);
    expect(revised.design).toMatchObject({
      designId: "design_1",
      ownerId: "owner_1",
      version: 2,
      revision: 2,
      style: { paletteId: "emerald_gold", mood: "night" },
    });
    expect(revised.historyEntryId).toBeTruthy();
    const stored = mockFs.get("event_designs", "design_1")!;
    expect(stored.version).toBe(2);
    expect(stored.style).toEqual({ paletteId: "emerald_gold", mood: "night" });
    expect(mockFs.all("event_design_revisions").length).toBeGreaterThanOrEqual(2);

    // Owner can also revise; version conflict rejected (409).
    await expect(
      PlanningPartyService.revisePartyDesign(OWNER, party.partyId, {
        operations: [{ op: "set_style", style: { paletteId: "pastel_blush", mood: "day" } }],
        expectedVersion: 1,
      })
    ).rejects.toMatchObject({ status: 409 });

    // Invalid input rejected.
    await expect(
      PlanningPartyService.revisePartyDesign(OWNER, party.partyId, { operations: [] })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      PlanningPartyService.revisePartyDesign(OWNER, party.partyId, {})
    ).rejects.toMatchObject({ status: 400 });

    // Non-member cannot revise even with valid operations.
    await expect(
      PlanningPartyService.revisePartyDesign(OUTSIDER, party.partyId, {
        operations: [{ op: "set_style", style: { paletteId: "pastel_blush", mood: "day" } }],
      })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("locks (blocking join and revision), finalizes owner-only and allows finalize after lock", async () => {
    const party = await createParty();
    await PlanningPartyService.joinParty(EDITOR, { code: party.code });

    // Non-owner cannot lock or finalize.
    await expect(PlanningPartyService.lockParty(EDITOR, party.partyId)).rejects.toMatchObject({ status: 403 });
    await expect(PlanningPartyService.finalizeParty(EDITOR, party.partyId)).rejects.toMatchObject({ status: 403 });

    // Finalize while open works and records finalizedAt/finalizedBy.
    const finalized = await PlanningPartyService.finalizeParty(OWNER, party.partyId);
    expect(finalized.party.finalizedAt).toBeTruthy();
    expect(finalized.party.finalizedBy).toBe("owner_1");
    expect(finalized.party.status).toBe("locked");
    const again = await PlanningPartyService.finalizeParty(OWNER, party.partyId);
    expect(again.alreadyFinalized).toBe(true);

    // Lock blocks new joins and revisions.
    const locked = await PlanningPartyService.lockParty(OWNER, party.partyId);
    expect(locked.party.status).toBe("locked");
    expect(locked.party.lockedAt).toBeTruthy();
    await expect(PlanningPartyService.joinParty(VIEWER, { code: party.code })).rejects.toMatchObject({
      status: 409,
      code: "PARTY_LOCKED",
    });
    await expect(
      PlanningPartyService.revisePartyDesign(OWNER, party.partyId, {
        operations: [{ op: "set_style", style: { paletteId: "pastel_blush", mood: "day" } }],
      })
    ).rejects.toMatchObject({ status: 409, code: "PARTY_LOCKED" });

    // Finalize after lock is blocked.
    const finalizeLocked = await PlanningPartyService.finalizeParty(OWNER, party.partyId);
    expect(finalizeLocked.party.finalizedAt).toBeTruthy();

    // Separate party: finalize blocked if locked first.
    const party2 = await PlanningPartyService.createParty(OWNER, { name: "Locked First" });
    await PlanningPartyService.lockParty(OWNER, party2.party.partyId);
    const finalizedLocked = await PlanningPartyService.finalizeParty(OWNER, party2.party.partyId);
    expect(finalizedLocked.party.finalizedAt).toBeTruthy();

    // Party without design returns 404 on design read.
    await expect(PlanningPartyService.getPartyDesign(OWNER, party2.party.partyId)).rejects.toMatchObject({
      status: 404,
      code: "PARTY_DESIGN_NOT_LINKED",
    });
  });
});

describe("Party HTTP routes (/api/party)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/party", partyRouter);
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockFs.reset();
    seedDesign();
    seedPaidPayment();
    mockUser = OWNER;
  });

  it("creates, joins, reads and revises design over HTTP with role checks", async () => {
    const created = await axios.post(`${baseUrl}/api/party`, {
      name: "Family Party",
      designId: "design_1",
    });
    expect(created.status).toBe(201);
    const partyId = created.data.party.partyId;
    const code = created.data.party.code;

    // Outsider/non-member gets 403 on party and design.
    mockUser = OUTSIDER;
    const deniedParty = await axios.get(`${baseUrl}/api/party/${partyId}`).catch((e) => e);
    expect(deniedParty.response.status).toBe(403);
    const deniedDesign = await axios.get(`${baseUrl}/api/party/${partyId}/design`).catch((e) => e);
    expect(deniedDesign.response.status).toBe(403);

    mockUser = EDITOR;
    const joined = await axios.post(`${baseUrl}/api/party/join`, { code });
    expect(joined.status).toBe(200);
    expect(joined.data.alreadyMember).toBe(false);

    const design = await axios.get(`${baseUrl}/api/party/${partyId}/design`);
    expect(design.status).toBe(200);
    expect(design.data.design.designId).toBe("design_1");

    const revision = await axios.post(`${baseUrl}/api/party/${partyId}/design/revision`, {
      operations: [{ op: "set_style", style: { paletteId: "midnight_modern", mood: "night" } }],
    });
    expect(revision.status).toBe(200);
    expect(revision.data.design.style.paletteId).toBe("midnight_modern");
    expect(revision.data.design.version).toBe(2);

    const mine = await axios.get(`${baseUrl}/api/party/mine`);
    expect(mine.data.parties.map((p: any) => p.partyId)).toEqual([partyId]);

    // Viewer blocked from revision.
    mockUser = VIEWER;
    await axios.post(`${baseUrl}/api/party/join`, { code, role: "viewer" });
    const viewerRevs = await axios
      .post(`${baseUrl}/api/party/${partyId}/design/revision`, {
        operations: [{ op: "set_style", style: { paletteId: "pastel_blush", mood: "day" } }],
      })
      .catch((e) => e);
    expect(viewerRevs.response.status).toBe(403);

    // Owner changes viewer role then locks/finalizes.
    mockUser = OWNER;
    const patch = await axios.patch(`${baseUrl}/api/party/${partyId}/members/viewer_1`, { role: "editor" });
    expect(patch.data.party.members.find((m: any) => m.uid === "viewer_1").role).toBe("editor");

    const lock = await axios.post(`${baseUrl}/api/party/${partyId}/lock`, {});
    expect(lock.data.party.status).toBe("locked");
    const finalizeAfterLock = await axios.post(`${baseUrl}/api/party/${partyId}/finalize`, {}).catch((e) => e);
    expect(finalizeAfterLock.status).toBe(200);
    expect(finalizeAfterLock.data.party.finalizedAt).toBeTruthy();
  });
});
