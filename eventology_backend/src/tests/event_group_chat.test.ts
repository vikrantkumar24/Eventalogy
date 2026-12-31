/**
 * Event Group Chat / Coordinator tests (31 Dec 2026).
 * Covers host + vendor + Eventalogy coordinator + Stud messages, access control, and routes.
 */

import express from "express";
import http from "http";
import axios from "axios";

const store: Record<string, Record<string, any>> = {};
let autoId = 0;

function clone<T>(v: T): T {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

function makeDocRef(col: string, id?: string) {
  const docId = id || `${col}_auto_${++autoId}`;
  return {
    id: docId,
    get: async () => {
      const data = store[col]?.[docId];
      return { exists: Boolean(data), id: docId, data: () => (data ? clone(data) : undefined) };
    },
    set: async (data: any) => {
      store[col] = store[col] || {};
      store[col][docId] = clone(data);
    },
    update: async (data: any) => {
      store[col] = store[col] || {};
      if (!store[col][docId]) throw new Error(`Missing ${col}/${docId}`);
      store[col][docId] = { ...store[col][docId], ...clone(data) };
    },
  };
}

class MockQuery {
  private filters: Array<{ field: string; value: any }> = [];
  private max?: number;
  constructor(private col: string) {}
  where(field: string, _op: string, value: any) {
    const q = new MockQuery(this.col);
    q.filters = [...this.filters, { field, value }];
    q.max = this.max;
    return q;
  }
  limit(n: number) {
    const q = new MockQuery(this.col);
    q.filters = this.filters;
    q.max = n;
    return q;
  }
  async get() {
    const rows = Object.entries(store[this.col] || {})
      .filter(([, data]) => this.filters.every((f) => (data as any)[f.field] === f.value))
      .slice(0, this.max ?? Infinity)
      .map(([id, data]) => ({ id, data: () => clone(data) }));
    return { docs: rows, empty: rows.length === 0 };
  }
}

jest.mock("../config/firebase", () => ({
  db: {
    collection: (col: string) => {
      const query = new MockQuery(col);
      return Object.assign(query, { doc: (id?: string) => makeDocRef(col, id) });
    },
  },
}));

let mockUser: any = { uid: "host_1", role: "user", email: "host@example.com", name: "Host User" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: (req: any, _res: any, next: any) => {
    req.user = mockUser;
    next();
  },
}));

import { EventGroupChatService, GroupChatError } from "../services/event_group_chat_service";
import { groupChatRouter } from "../api/group_chat_routes";

const HOST = { uid: "host_1", role: "user", displayName: "Aarav Host" };
const ADMIN = { uid: "admin_1", role: "admin", displayName: "Meera Coordinator" };
const VENDOR = { uid: "vendor_1", role: "vendor", vendorId: "vnd_1", displayName: "Royal Catering" };
const OUTSIDER = { uid: "other_1", role: "user", displayName: "Outsider" };

describe("Event Group Chat service", () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    autoId = 0;
    store.events = {
      evt_1: { eventId: "evt_1", customerId: "host_1", title: "Grand Gala" },
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("creates the room with host, coordinator and Stud participants; blocks non-host", async () => {
    const room = await EventGroupChatService.getOrCreateRoom("evt_1", HOST);
    expect(room.eventId).toBe("evt_1");
    expect(room.createdBy).toBe("host_1");
    expect(room.participants.map((p) => p.role).sort()).toEqual(["coordinator", "host", "stud"]);
    expect(room.participants.find((p) => p.role === "host")?.userId).toBe("host_1");
    expect(room.participants.find((p) => p.role === "stud")?.displayName).toBe("Stud");

    const again = await EventGroupChatService.getOrCreateRoom("evt_1", HOST);
    expect(again.createdAt).toBe(room.createdAt);

    await expect(EventGroupChatService.getOrCreateRoom("evt_1", OUTSIDER)).rejects.toMatchObject({
      status: 403,
      code: "GROUP_CHAT_FORBIDDEN",
    });
    await expect(EventGroupChatService.getOrCreateRoom("evt_missing", HOST)).rejects.toMatchObject({
      status: 404,
    });
    // Admin can open existing room (as coordinator)
    const adminRoom = await EventGroupChatService.getOrCreateRoom("evt_1", ADMIN);
    expect(adminRoom.eventId).toBe("evt_1");
  });

  it("lets host/admin add vendors and coordinators; enforces roles and access", async () => {
    const withVendor = await EventGroupChatService.addParticipant("evt_1", HOST, {
      role: "vendor",
      vendorId: "vnd_1",
      userId: "vendor_1",
      displayName: "Royal Catering",
    });
    expect(withVendor.participants.some((p) => p.role === "vendor" && p.vendorId === "vnd_1")).toBe(true);

    const withCoord = await EventGroupChatService.addParticipant("evt_1", ADMIN, {
      role: "coordinator",
      userId: "coord_2",
      displayName: "Meera (Coordinator)",
    });
    expect(withCoord.participants.filter((p) => p.role === "coordinator")).toHaveLength(2);

    // Duplicate add is idempotent
    const dup = await EventGroupChatService.addParticipant("evt_1", HOST, {
      role: "vendor",
      vendorId: "vnd_1",
      userId: "vendor_1",
    });
    expect(dup.participants.filter((p) => p.role === "vendor")).toHaveLength(1);

    // Vendor cannot add participants
    await expect(
      EventGroupChatService.addParticipant("evt_1", VENDOR, { role: "vendor", vendorId: "vnd_2" })
    ).rejects.toMatchObject({ status: 403 });

    // Validation errors
    await expect(
      EventGroupChatService.addParticipant("evt_1", HOST, { role: "coordinator" })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      EventGroupChatService.addParticipant("evt_1", HOST, { role: "vendor" })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      EventGroupChatService.addParticipant("evt_1", HOST, { role: "stud" as any })
    ).rejects.toMatchObject({ status: 400 });
  });

  it("stores host/vendor/coordinator/Stud messages in chronological order and blocks outsiders", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-31T10:00:00.000Z"));

    await EventGroupChatService.getOrCreateRoom("evt_1", HOST);
    await EventGroupChatService.addParticipant("evt_1", HOST, {
      role: "vendor",
      vendorId: "vnd_1",
      userId: "vendor_1",
      displayName: "Royal Catering",
    });

    const hostMsg = await EventGroupChatService.postMessage("evt_1", HOST, "Welcome everyone!");
    expect(hostMsg.senderRole).toBe("host");
    expect(hostMsg.senderId).toBe("host_1");
    expect(hostMsg.senderName).toBe("Aarav Host");

    jest.advanceTimersByTime(1000);
    const vendorMsg = await EventGroupChatService.postMessage("evt_1", VENDOR, "Load-in at 7 AM");
    expect(vendorMsg.senderRole).toBe("vendor");
    expect(vendorMsg.senderName).toBe("Royal Catering");

    jest.advanceTimersByTime(1000);
    const coordMsg = await EventGroupChatService.postMessage("evt_1", ADMIN, "Vendor confirmed.");
    expect(coordMsg.senderRole).toBe("coordinator");
    expect(coordMsg.senderId).toBe("eventalogy_coordinator");

    jest.advanceTimersByTime(1000);
    const studMsg = await EventGroupChatService.postStudMessage(
      "evt_1",
      "Plan approved: 2 inquiries dispatched.",
      { approvalId: "appr_1" }
    );
    expect(studMsg.senderRole).toBe("stud");
    expect(studMsg.senderName).toBe("Stud");
    expect(studMsg.metadata?.approvalId).toBe("appr_1");

    const messages = await EventGroupChatService.listMessages("evt_1", HOST);
    expect(messages.map((m) => m.senderRole)).toEqual(["host", "vendor", "coordinator", "stud"]);
    expect(messages[0].text).toBe("Welcome everyone!");

    await expect(EventGroupChatService.listMessages("evt_1", OUTSIDER)).rejects.toBeInstanceOf(
      GroupChatError
    );
    await expect(EventGroupChatService.postMessage("evt_1", OUTSIDER, "hi")).rejects.toMatchObject({
      status: 403,
    });
    await expect(EventGroupChatService.postMessage("evt_1", HOST, "   ")).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      EventGroupChatService.postMessage("evt_1", HOST, "x".repeat(4001))
    ).rejects.toMatchObject({ status: 400 });
  });

  it("supports internal Stud message creating the room if missing", async () => {
    store.events.evt_2 = { eventId: "evt_2", customerId: "host_2", title: "Summit" };
    const msg = await EventGroupChatService.postStudMessage(
      "evt_2",
      "Plan is ready for review.",
      { source: "test" },
      { createIfMissing: true }
    );
    expect(msg.senderRole).toBe("stud");
    const room = await EventGroupChatService.getRoom("evt_2", { uid: "host_2", role: "user" });
    expect(room.participants.some((p) => p.role === "host" && p.userId === "host_2")).toBe(true);
    const messages = await EventGroupChatService.listMessages("evt_2", { uid: "host_2", role: "user" });
    expect(messages).toHaveLength(1);
    expect(messages[0].senderRole).toBe("stud");
  });
});

describe("Group chat routes (/api/group-chat)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll((done) => {
    const app = express();
    app.use(express.json());
    app.use("/api/group-chat", groupChatRouter);
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    autoId = 0;
    store.events = { evt_route: { eventId: "evt_route", customerId: "host_1", title: "Route Event" } };
    mockUser = { uid: "host_1", role: "user", name: "Host User", email: "host@example.com" };
  });

  it("opens room, posts host/admin messages and lists them", async () => {
    const roomRes = await axios.get(`${baseUrl}/api/group-chat/evt_route`);
    expect(roomRes.status).toBe(200);
    expect(roomRes.data.room.participants.map((p: any) => p.role)).toContain("stud");

    const postRes = await axios.post(`${baseUrl}/api/group-chat/evt_route/messages`, {
      text: "Hello from host",
    });
    expect(postRes.status).toBe(201);
    expect(postRes.data.message.senderRole).toBe("host");

    mockUser = { uid: "admin_1", role: "admin", name: "Coordinator", email: "admin@example.com" };
    const studRes = await axios.post(`${baseUrl}/api/group-chat/evt_route/stud-messages`, {
      text: "Stud update: budget tier checked.",
      metadata: { tier: "tier_2" },
    });
    expect(studRes.status).toBe(201);
    expect(studRes.data.message.senderRole).toBe("stud");

    const listRes = await axios.get(`${baseUrl}/api/group-chat/evt_route/messages`);
    expect(listRes.status).toBe(200);
    expect(listRes.data.messages).toHaveLength(2);

    // Outsider cannot read
    mockUser = { uid: "stranger", role: "user", email: "stranger@example.com" };
    try {
      await axios.get(`${baseUrl}/api/group-chat/evt_route/messages`);
      throw new Error("Should have failed with 403");
    } catch (err: any) {
      expect(err.response.status).toBe(403);
    }
  });

  it("adds a vendor participant via route", async () => {
    await axios.get(`${baseUrl}/api/group-chat/evt_route`);
    const addRes = await axios.post(`${baseUrl}/api/group-chat/evt_route/participants`, {
      role: "vendor",
      vendorId: "vnd_9",
      userId: "vendor_9",
      displayName: "Apex Sound",
    });
    expect(addRes.status).toBe(200);
    expect(addRes.data.room.participants.some((p: any) => p.vendorId === "vnd_9")).toBe(true);
  });
});
