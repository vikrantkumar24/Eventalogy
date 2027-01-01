/**
 * Party shared conversation + shared Stud AI context tests (V3 — 1 Jan 2027).
 * Covers member-only auth, shared message save/list across roles, AI fallback
 * without provider keys, mocked LLM path with party isolation, completed
 * read-only behavior and paid/unpaid seat entitlement through the HTTP routes.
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

jest.mock("../llm/provider", () => ({
  getLLMProvider: jest.fn(),
}));

import { PlanningPartyService } from "../services/planning_party_service";
import { PARTY_MESSAGES_COLLECTION } from "../services/party_message_service";
import { partyRouter } from "../api/party_routes";
import { getLLMProvider } from "../llm/provider";

const OWNER = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
const EDITOR = { uid: "editor_1", role: "user", email: "editor@example.com", name: "Editor One" };
const VIEWER = { uid: "viewer_1", role: "user", email: "viewer@example.com", name: "Viewer One" };
const OUTSIDER = { uid: "outsider_1", role: "user", email: "out@example.com", name: "Outsider" };

function seedDesigns() {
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
    objects: [
      { id: "o1", type: "round_table", label: "Round Table", layer: "seating", shape: "circle", x: 2, y: 2, width: 1.8, depth: 1.8 },
      { id: "o2", type: "round_table", label: "Round Table", layer: "seating", shape: "circle", x: 5, y: 2, width: 1.8, depth: 1.8 },
      { id: "o3", type: "speaker", label: "Line Array Speaker", layer: "equipment", shape: "rect", x: 1, y: 1, width: 1, depth: 1 },
    ],
    exits: [],
    aisles: [],
    validation: {
      passed: false,
      issues: [{ code: "exit_blocked", severity: "error", message: "Exit is blocked by decor" }],
      errorCount: 1,
      warningCount: 0,
    },
    bom: [
      { itemType: "audio", label: "Line Array Speaker", quantity: 4, unit: "pcs", unitPricePaise: 500000 },
      { itemType: "seating", label: "Round Table", quantity: 10, unit: "pcs", unitPricePaise: 80000 },
    ],
    assumptions: [],
    warnings: [],
    version: 1,
    revision: 1,
    requiresReview: true,
    downstreamStale: false,
    createdAt: "2026-12-31T10:00:00.000Z",
    updatedAt: "2026-12-31T10:00:00.000Z",
  });
  mockFs.seed("event_designs", "design_2", {
    designId: "design_2",
    ownerId: "owner_2",
    eventTitle: "Corporate Summit",
    eventType: "corporate_conference",
    guestCount: 150,
    style: { paletteId: "midnight_modern", mood: "day" },
    room: { lengthM: 20, widthM: 15, ceilingHeightM: 5, openSky: false, areaM2: 300 },
    objects: [],
    bom: [],
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    version: 1,
    revision: 1,
  });
}

function seedPaidPayment(eventId = "evt_chat", userId = "owner_1") {
  mockFs.seed("payments", `pay_${eventId}_${userId}`, {
    paymentId: `pay_${eventId}_${userId}`,
    userId,
    customerId: userId,
    eventId,
    status: "paid",
  });
}

describe("Party messages + shared Stud AI HTTP routes (/api/party)", () => {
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
    seedDesigns();
    seedPaidPayment();
    mockUser = OWNER;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
    (getLLMProvider as jest.Mock).mockReset();
  });

  afterEach(() => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  async function createPartyHttp(overrides: Record<string, any> = {}) {
    mockUser = OWNER;
    const res = await axios.post(`${baseUrl}/api/party`, {
      name: "Sharma Family Wedding",
      designId: "design_1",
      eventId: "evt_chat",
      ...overrides,
    });
    return res.data.party;
  }

  it("enforces member-only access and lets all member roles save/list shared messages", async () => {
    const party = await createPartyHttp();

    // Non-members are blocked on every message/AI endpoint.
    mockUser = OUTSIDER;
    const deniedList = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`).catch((e) => e);
    expect(deniedList.response.status).toBe(403);
    expect(deniedList.response.data.code).toBe("PARTY_FORBIDDEN");
    const deniedPost = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/messages`, { text: "Sneak in" })
      .catch((e) => e);
    expect(deniedPost.response.status).toBe(403);
    const deniedAi = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/ai`, { prompt: "Sneak AI" })
      .catch((e) => e);
    expect(deniedAi.response.status).toBe(403);

    // All three member roles can chat.
    mockUser = OWNER;
    const ownerMsg = await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "Hello family!",
    });
    expect(ownerMsg.status).toBe(201);
    expect(ownerMsg.data.message).toMatchObject({
      partyId: party.partyId,
      senderUid: "owner_1",
      senderName: "Owner One",
      senderRole: "owner",
      kind: "user",
      text: "Hello family!",
    });
    expect(ownerMsg.data.message.messageId).toBeTruthy();
    expect(ownerMsg.data.message.createdAt).toBeTruthy();

    mockUser = EDITOR;
    await axios.post(`${baseUrl}/api/party/join`, { code: party.code });
    const editorMsg = await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "Editor here — tables look good.",
    });
    expect(editorMsg.status).toBe(201);
    expect(editorMsg.data.message).toMatchObject({
      senderUid: "editor_1",
      senderRole: "editor",
      kind: "user",
    });

    mockUser = VIEWER;
    await axios.post(`${baseUrl}/api/party/join`, { code: party.code, role: "viewer" });
    const viewerMsg = await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "Viewer note: check the exit.",
    });
    expect(viewerMsg.status).toBe(201);
    expect(viewerMsg.data.message).toMatchObject({
      senderUid: "viewer_1",
      senderRole: "viewer",
      kind: "user",
    });

    // Any member lists the full chronological shared conversation.
    const listed = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`);
    expect(listed.status).toBe(200);
    expect(listed.data.messages.map((m: any) => m.text)).toEqual([
      "Hello family!",
      "Editor here — tables look good.",
      "Viewer note: check the exit.",
    ]);
    expect(Object.keys(listed.data.messages[0]).sort()).toEqual([
      "createdAt",
      "kind",
      "messageId",
      "partyId",
      "senderName",
      "senderRole",
      "senderUid",
      "text",
    ]);

    // Validation: empty message rejected.
    mockUser = OWNER;
    const empty = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/messages`, { text: "   " })
      .catch((e) => e);
    expect(empty.response.status).toBe(400);
    expect(empty.response.data.code).toBe("PARTY_MESSAGE_REQUIRED");
    const tooLong = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/messages`, { text: "x".repeat(2001) })
      .catch((e) => e);
    expect(tooLong.response.status).toBe(400);
    expect(tooLong.response.data.code).toBe("PARTY_MESSAGE_TOO_LONG");
  });

  it("caps message listing at 200 ordered ascending", async () => {
    const party = await createPartyHttp();
    for (let i = 0; i < 215; i++) {
      mockFs.seed(PARTY_MESSAGES_COLLECTION, `msg_${String(i).padStart(3, "0")}`, {
        messageId: `msg_${String(i).padStart(3, "0")}`,
        partyId: party.partyId,
        senderUid: "owner_1",
        senderName: "Owner One",
        senderRole: "owner",
        kind: "user",
        text: `Message ${i}`,
        createdAt: new Date(Date.UTC(2027, 0, 1, 0, 0, i)).toISOString(),
      });
    }
    const listed = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`);
    expect(listed.status).toBe(200);
    expect(listed.data.messages).toHaveLength(200);
    expect(listed.data.messages[0].text).toBe("Message 0");
    expect(listed.data.messages[199].text).toBe("Message 199");
  });

  it("returns a deterministic shared summary fallback when no AI key is configured and persists prompt + reply", async () => {
    const party = await createPartyHttp();
    mockUser = EDITOR;
    await axios.post(`${baseUrl}/api/party/join`, { code: party.code });
    await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "We need to fix the blocked exit first.",
    });

    // A second party must never leak into the first party's context.
    mockUser = OWNER;
    const other = await createPartyHttp({ name: "Other Private Party", designId: "design_2", eventId: "evt_chat" });
    await axios.post(`${baseUrl}/api/party/${other.partyId}/messages`, {
      text: "Secret other party text",
    });

    mockUser = OWNER;
    const ai = await axios.post(`${baseUrl}/api/party/${party.partyId}/ai`, {
      prompt: "What should we confirm next?",
    });
    expect(ai.status).toBe(200);
    expect(ai.data.mode).toBe("fallback");
    expect(getLLMProvider).not.toHaveBeenCalled();
    expect(typeof ai.data.reply).toBe("string");
    expect(ai.data.reply).toContain("Sharma Family Wedding");
    expect(ai.data.reply).toContain("Family Wedding");
    expect(ai.data.reply).toContain("3 objects");
    expect(ai.data.reply).toContain("2 BOM lines");
    expect(ai.data.reply).toContain("validation has 1 error(s)");
    expect(ai.data.reply).toContain("blocked exit");
    expect(ai.data.reply).not.toContain("Secret other party text");
    expect(ai.data.reply).not.toContain("Other Private Party");

    expect(ai.data.messages).toHaveLength(2);
    expect(ai.data.messages[0]).toMatchObject({
      partyId: party.partyId,
      senderUid: "owner_1",
      senderName: "Owner One",
      senderRole: "owner",
      kind: "user",
      text: "What should we confirm next?",
    });
    expect(ai.data.messages[1]).toMatchObject({
      partyId: party.partyId,
      senderUid: "stud_ai",
      senderName: "Stud AI",
      senderRole: "ai",
      kind: "ai",
      text: ai.data.reply,
    });
    expect(ai.data.reply).toBe(ai.data.messages[1].text);

    // Both prompt and AI reply are persisted and visible to every member.
    mockUser = EDITOR;
    const shared = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`);
    expect(shared.data.messages.map((m: any) => m.kind)).toEqual(["user", "user", "ai"]);
    expect(shared.data.messages.map((m: any) => m.text)).toEqual([
      "We need to fix the blocked exit first.",
      "What should we confirm next?",
      ai.data.reply,
    ]);

    // Other party only sees its own message.
    mockUser = OWNER;
    const otherMessages = await axios.get(`${baseUrl}/api/party/${other.partyId}/messages`);
    expect(otherMessages.data.messages.map((m: any) => m.text)).toEqual(["Secret other party text"]);
    expect(mockFs.all(PARTY_MESSAGES_COLLECTION).every((m: any) => m.partyId === party.partyId || m.partyId === other.partyId)).toBe(true);

    // Prompt length + empty validation.
    const tooLong = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/ai`, { prompt: "y".repeat(1501) })
      .catch((e) => e);
    expect(tooLong.response.status).toBe(400);
    expect(tooLong.response.data.code).toBe("PARTY_AI_PROMPT_TOO_LONG");
    const empty = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/ai`, { prompt: "  " })
      .catch((e) => e);
    expect(empty.response.status).toBe(400);
    expect(empty.response.data.code).toBe("PARTY_AI_PROMPT_REQUIRED");
  });

  it("uses the configured LLM provider with per-party context and falls back on provider errors", async () => {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    const mockInvoke = jest.fn().mockResolvedValue({
      content: "  Confirm the caterer and clear the blocked exit.  ",
    });
    (getLLMProvider as jest.Mock).mockReturnValue({ invoke: mockInvoke });

    const party = await createPartyHttp();
    mockUser = EDITOR;
    await axios.post(`${baseUrl}/api/party/join`, { code: party.code });
    await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "P1 unique note about the mandap",
    });

    mockUser = OWNER;
    const other = await createPartyHttp({ name: "Other Private Party", designId: "design_2", eventId: "evt_chat" });
    await axios.post(`${baseUrl}/api/party/${other.partyId}/messages`, {
      text: "P2 unique note about the stage",
    });

    mockUser = EDITOR;
    const ai = await axios.post(`${baseUrl}/api/party/${party.partyId}/ai`, {
      prompt: "Summarize next steps",
    });
    expect(ai.status).toBe(200);
    expect(ai.data.mode).toBe("llm");
    expect(ai.data.reply).toBe("Confirm the caterer and clear the blocked exit.");
    expect(getLLMProvider).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledTimes(1);

    const llmMessages = mockInvoke.mock.calls[0][0];
    expect(llmMessages[0].role).toBe("system");
    expect(llmMessages[1].role).toBe("user");
    const serialized = llmMessages[1].content as string;
    const payload = JSON.parse(serialized);
    expect(payload.party.partyId).toBe(party.partyId);
    expect(payload.party.name).toBe("Sharma Family Wedding");
    expect(payload.linkedDesign.title).toBe("Family Wedding");
    expect(payload.linkedDesign.objects.some((o: any) => o.label === "Round Table" && o.count === 2)).toBe(true);
    expect(payload.linkedDesign.bom.some((b: any) => b.label === "Line Array Speaker" && b.quantity === 4)).toBe(true);
    expect(payload.recentMessages.some((m: any) => m.text.includes("P1 unique note"))).toBe(true);
    // Party isolation: no context from the other party.
    expect(serialized).not.toContain("P2 unique note");
    expect(serialized).not.toContain("Other Private Party");
    expect(serialized).not.toContain("Corporate Summit");
    expect(serialized).not.toContain(other.partyId);

    // Prompt + AI reply persisted for the configured LLM path too.
    const listed = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`);
    expect(listed.data.messages.map((m: any) => m.kind)).toEqual(["user", "user", "ai"]);
    expect(listed.data.messages[listed.data.messages.length - 1].text).toBe(
      "Confirm the caterer and clear the blocked exit."
    );

    // Provider failure -> graceful deterministic fallback (still 200 + saved).
    mockInvoke.mockRejectedValueOnce(new Error("provider offline"));
    mockUser = OWNER;
    const fallback = await axios.post(`${baseUrl}/api/party/${other.partyId}/ai`, {
      prompt: "What about the stage?",
    });
    expect(fallback.status).toBe(200);
    expect(fallback.data.mode).toBe("fallback");
    expect(fallback.data.reply).toContain("Other Private Party");
    expect(fallback.data.reply).toContain("Corporate Summit");
    expect(fallback.data.reply).not.toContain("Sharma Family Wedding");
  });

  it("keeps completed parties read-only (GET allowed, POST/AI 409) while locked parties can still chat", async () => {
    const party = await createPartyHttp();
    await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, { text: "Before lock" });

    const locked = await axios.post(`${baseUrl}/api/party/${party.partyId}/lock`, {});
    expect(locked.data.party.status).toBe("locked");
    const lockedMsg = await axios.post(`${baseUrl}/api/party/${party.partyId}/messages`, {
      text: "After lock",
    });
    expect(lockedMsg.status).toBe(201);
    const lockedAi = await axios.post(`${baseUrl}/api/party/${party.partyId}/ai`, {
      prompt: "Still planning while locked",
    });
    expect(lockedAi.status).toBe(200);
    expect(lockedAi.data.reply).toBeTruthy();

    await axios.post(`${baseUrl}/api/party/${party.partyId}/complete`, {});
    const readAfterComplete = await axios.get(`${baseUrl}/api/party/${party.partyId}/messages`);
    expect(readAfterComplete.status).toBe(200);
    expect(readAfterComplete.data.messages.length).toBeGreaterThanOrEqual(4);

    const completedMsg = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/messages`, { text: "Too late" })
      .catch((e) => e);
    expect(completedMsg.response.status).toBe(409);
    expect(completedMsg.response.data.code).toBe("PARTY_COMPLETED");
    const completedAi = await axios
      .post(`${baseUrl}/api/party/${party.partyId}/ai`, { prompt: "Too late AI" })
      .catch((e) => e);
    expect(completedAi.response.status).toBe(409);
    expect(completedAi.response.data.code).toBe("PARTY_COMPLETED");
  });

  it("gates new joins by paid (6) vs unpaid (2) entitlement and re-evaluates after payment", async () => {
    mockFs.store.payments = {};
    const party = await createPartyHttp({
      name: "Unpaid Family Party",
      eventId: "evt_unpaid_chat",
    });
    expect(party).toMatchObject({ planPaid: false, maxMembers: 2, seatLimit: 2 });

    mockUser = EDITOR;
    const firstJoin = await axios.post(`${baseUrl}/api/party/join`, { code: party.code });
    expect(firstJoin.status).toBe(200);
    expect(firstJoin.data.party.members).toHaveLength(2);

    mockUser = VIEWER;
    const blocked = await axios.post(`${baseUrl}/api/party/join`, { code: party.code }).catch((e) => e);
    expect(blocked.response.status).toBe(409);
    expect(blocked.response.data.code).toBe("PARTY_FULL");

    // Payment captured for the linked event -> seat limit upgrades on join.
    seedPaidPayment("evt_unpaid_chat", "owner_1");
    const upgraded = await axios.post(`${baseUrl}/api/party/join`, { code: party.code });
    expect(upgraded.status).toBe(200);
    expect(upgraded.data.party).toMatchObject({ planPaid: true, maxMembers: 6, seatLimit: 6 });
    expect(upgraded.data.party.members).toHaveLength(3);
  });
});
