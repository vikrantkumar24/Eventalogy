/**
 * Shared party conversation + shared Stud AI context (V3 — 1 Jan 2027).
 *
 * Mounted under /api/party; every operation is member-only (non-members 403).
 * Messages live in `party_messages` scoped strictly by partyId (never shared
 * across parties). Chat and AI are allowed while the party is `open` or
 * `locked`; a `completed` event makes the party read-only (409 PARTY_COMPLETED).
 *
 * `askAi` builds shared context from the party name, linked design summary
 * (objects, BOM, validation), and recent party messages, then uses the existing
 * LLM provider when configured. Without an AI key (or on any error/timeout) it
 * returns a deterministic, helpful shared summary instead. Both the user prompt
 * and the AI reply are persisted as party messages so every member sees the
 * same conversation.
 */

import { db } from "../config/firebase";
import { DesignService, type StoredDesign } from "./design/design_service";
import { PlanningPartyService, type PlanningPartyRecord } from "./planning_party_service";
import {
  asRecord,
  cleanString,
  platformError,
  stripUndefined,
} from "./platform_v2_common";

export const PARTY_MESSAGES_COLLECTION = "party_messages";
export const MAX_PARTY_MESSAGES = 200;
export const MAX_PARTY_MESSAGE_CHARS = 2000;
export const MAX_PARTY_AI_PROMPT_CHARS = 1500;
export const MAX_PARTY_AI_REPLY_CHARS = 2400;

export const PARTY_AI_SENDER_UID = "stud_ai";
export const PARTY_AI_SENDER_NAME = "Stud AI";
export const PARTY_AI_SENDER_ROLE = "ai";

export type PartyMessageKind = "user" | "ai";

export interface PartyMessage {
  messageId: string;
  partyId: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  kind: PartyMessageKind;
  text: string;
  createdAt: string;
}

interface BuildAiReplyResult {
  reply: string;
  mode: "llm" | "fallback";
}

function mapDocs(snap: any): Array<{ id: string; data: Record<string, any> }> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) => ({
    id: String(d.id || ""),
    data: asRecord(typeof d.data === "function" ? d.data() : d.data),
  }));
}

function hasLlmProviderConfigured(): boolean {
  return Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
}

function extractText(response: any): string {
  let text = "";
  if (typeof response?.content === "string") text = response.content;
  else if (Array.isArray(response?.content)) {
    text = response.content
      .map((part: any) =>
        typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""
      )
      .join("\n");
  }
  if (typeof response?.text === "string" && response.text.length > text.length) {
    text = response.text;
  }
  return String(text || "").trim();
}

function normalizeMessage(id: string, partyId: string, raw: any): PartyMessage {
  const data = asRecord(raw);
  const kind: PartyMessageKind = data.kind === "ai" ? "ai" : "user";
  return {
    messageId: String(data.messageId || id),
    partyId: String(data.partyId || partyId),
    senderUid: String(data.senderUid || ""),
    senderName: String(data.senderName || ""),
    senderRole: String(data.senderRole || ""),
    kind,
    text: String(data.text || ""),
    createdAt: String(data.createdAt || ""),
  };
}

function summarizeDesign(design: StoredDesign | Record<string, any> | null): {
  summary: string;
  promptContext: Record<string, any> | null;
} {
  if (!design) {
    return { summary: "No linked design is available yet.", promptContext: null };
  }
  const d = asRecord(design);
  const title = cleanString(d.eventTitle || d.title, 200) || "Untitled design";
  const eventType = cleanString(d.eventTypeLabel || d.eventType, 120);
  const guestCount = Number(d.guestCount);
  const objects = Array.isArray(d.objects) ? d.objects : [];
  const bom = Array.isArray(d.bom) ? d.bom : [];
  const validation = asRecord(d.validation);
  const issues = Array.isArray(validation.issues) ? validation.issues : [];
  const room = asRecord(d.room);
  const style = asRecord(d.style);

  const objectSummary: Array<{ label: string; type: string; layer: string; count: number }> = [];
  const objectCounts = new Map<string, { label: string; type: string; layer: string; count: number }>();
  for (const raw of objects) {
    const obj = asRecord(raw);
    const label = cleanString(obj.label || obj.type, 120);
    if (!label) continue;
    const type = cleanString(obj.type, 80);
    const layer = cleanString(obj.layer, 60);
    const key = `${layer}|${type}|${label}`;
    const existing = objectCounts.get(key);
    if (existing) existing.count += 1;
    else objectCounts.set(key, { label, type, layer, count: 1 });
  }
  for (const entry of objectCounts.values()) objectSummary.push(entry);
  objectSummary.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  // BOM pricing fields are intentionally excluded from AI context.
  const bomSummary = bom.slice(0, 30).map((raw: any) => {
    const line = asRecord(raw);
    return {
      label: cleanString(line.label || line.itemType, 160),
      quantity: Number(line.quantity) || 0,
      unit: cleanString(line.unit, 40) || "unit",
    };
  });

  const promptContext = {
    title,
    eventType: eventType || null,
    layoutMode: cleanString(d.layoutMode, 80) || null,
    guestCount: Number.isFinite(guestCount) ? guestCount : null,
    seatedCapacity: Number.isFinite(Number(d.seatedCapacity)) ? Number(d.seatedCapacity) : null,
    style: {
      paletteId: cleanString(style.paletteId, 80) || null,
      mood: cleanString(style.mood, 80) || null,
    },
    room: {
      lengthM: Number(room.lengthM) || null,
      widthM: Number(room.widthM) || null,
      ceilingHeightM: Number(room.ceilingHeightM) || null,
      openSky: room.openSky === true,
      areaM2: Number(room.areaM2) || null,
    },
    objectCount: objects.length,
    objects: objectSummary.slice(0, 40),
    bomCount: bom.length,
    bom: bomSummary,
    validation: {
      passed: validation.passed === true,
      errorCount: Number(validation.errorCount) || 0,
      warningCount: Number(validation.warningCount) || 0,
      issues: issues.slice(0, 8).map((raw: any) => {
        const issue = asRecord(raw);
        return `${cleanString(issue.severity, 20) || "info"}: ${cleanString(issue.message, 300)}`;
      }),
    },
    version: Number(d.version) || null,
    revision: Number(d.revision) || null,
  };

  const summaryBits: string[] = [`design "${title}"`];
  if (eventType) summaryBits.push(eventType);
  if (Number.isFinite(guestCount) && guestCount > 0) summaryBits.push(`${guestCount} guests`);
  summaryBits.push(`${objects.length} object${objects.length === 1 ? "" : "s"}`);
  summaryBits.push(`${bom.length} BOM line${bom.length === 1 ? "" : "s"}`);
  if (validation.passed === true) {
    summaryBits.push("validation passed");
  } else if (validation.passed === false) {
    const errors = Number(validation.errorCount) || 0;
    const warnings = Number(validation.warningCount) || 0;
    summaryBits.push(`validation has ${errors} error(s) and ${warnings} warning(s)`);
  }
  return { summary: summaryBits.join(", "), promptContext };
}

function buildFallbackReply(
  party: PlanningPartyRecord,
  prompt: string,
  designSummary: string,
  recentMessages: PartyMessage[]
): string {
  const memberCount = Array.isArray(party.members) ? party.members.length : 1;
  const last = recentMessages[recentMessages.length - 1];
  const recentText = last
    ? `Latest chat: "${last.text.replace(/\s+/g, " ").slice(0, 120)}".`
    : "No earlier chat messages yet.";
  const question = prompt.replace(/\s+/g, " ").slice(0, 180);
  return (
    `Shared summary for "${party.name}" (${memberCount} member${memberCount === 1 ? "" : "s"}): ` +
    `${designSummary}. ${recentText} ` +
    `You asked: "${question}". ` +
    "Stud AI is not configured on the server right now, so a live AI answer is unavailable. " +
    "Based on the shared plan, review the validation checks, confirm the BOM items and assign next steps in this party room — every member sees this conversation."
  );
}

function buildSystemPrompt(): string {
  return [
    "You are Stud AI inside Eventalogy, a shared planning assistant for a private family/group party room.",
    "Use ONLY the party and linked-design context supplied in the user JSON. Never invent prices, vendor availability, bookings, payments, or approvals.",
    "Never mention or assume any other party, user, or design outside this context.",
    "Answer the member's prompt directly, practically and concisely (at most 150 words), with clear next steps for the group.",
  ].join(" ");
}

async function invokeWithTimeout(llm: any, messages: Array<{ role: string; content: string }>, timeoutMs = 25000): Promise<any> {
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error("Party AI timed out")), timeoutMs);
  });
  try {
    return await Promise.race([llm.invoke(messages), timeoutPromise]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export class PartyMessageService {
  private static messageFromDoc(id: string, partyId: string, data: Record<string, any>): PartyMessage {
    return normalizeMessage(id, partyId, data);
  }

  private static async loadMessages(partyId: string): Promise<PartyMessage[]> {
    let snap: any;
    try {
      snap = await db
        .collection(PARTY_MESSAGES_COLLECTION)
        .where("partyId", "==", partyId)
        .orderBy("createdAt", "asc")
        .limit(MAX_PARTY_MESSAGES)
        .get();
    } catch {
      snap = await db
        .collection(PARTY_MESSAGES_COLLECTION)
        .where("partyId", "==", partyId)
        .limit(MAX_PARTY_MESSAGES)
        .get();
    }
    return mapDocs(snap)
      .map(({ id, data }) => this.messageFromDoc(id, partyId, data))
      .filter((m) => m.partyId === partyId && m.text)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  private static async saveMessage(input: {
    partyId: string;
    senderUid: string;
    senderName: string;
    senderRole: string;
    kind: PartyMessageKind;
    text: string;
    createdAt?: string;
  }): Promise<PartyMessage> {
    const ref = db.collection(PARTY_MESSAGES_COLLECTION).doc();
    const message: PartyMessage = {
      messageId: String(ref.id),
      partyId: input.partyId,
      senderUid: input.senderUid,
      senderName: input.senderName,
      senderRole: input.senderRole,
      kind: input.kind,
      text: input.text,
      createdAt: input.createdAt || new Date().toISOString(),
    };
    await ref.set(stripUndefined(message));
    return message;
  }

  private static assertWritable(party: PlanningPartyRecord): void {
    if (party.status === "completed") {
      throw platformError(
        "This event is completed. Party chat and AI are read-only.",
        409,
        "PARTY_COMPLETED"
      );
    }
  }

  private static async loadLinkedDesign(
    party: PlanningPartyRecord
  ): Promise<{ summary: string; promptContext: Record<string, any> | null }> {
    if (!party.designId) {
      return { summary: "No linked design is available yet.", promptContext: null };
    }
    try {
      const design = await DesignService.getDesign(party.designId);
      if (!design) {
        return { summary: "The linked design could not be found.", promptContext: null };
      }
      return summarizeDesign(design as any);
    } catch {
      return { summary: "The linked design could not be loaded.", promptContext: null };
    }
  }

  static async listMessages(user: any, partyId: string): Promise<PartyMessage[]> {
    const { party } = await PlanningPartyService.requireMember(user, partyId);
    return this.loadMessages(party.partyId);
  }

  static async postMessage(
    user: any,
    partyId: string,
    body: Record<string, any>
  ): Promise<{ message: PartyMessage; party: PlanningPartyRecord }> {
    const { party, member } = await PlanningPartyService.requireMember(user, partyId);
    this.assertWritable(party);
    const input = asRecord(body);
    const rawText = typeof input.text === "string" ? input.text.trim() : "";
    if (!rawText) {
      throw platformError("Message text is required.", 400, "PARTY_MESSAGE_REQUIRED");
    }
    if (rawText.length > MAX_PARTY_MESSAGE_CHARS) {
      throw platformError(
        `Message is too long. Keep it under ${MAX_PARTY_MESSAGE_CHARS} characters.`,
        400,
        "PARTY_MESSAGE_TOO_LONG"
      );
    }
    const senderName =
      member.name ||
      cleanString(user?.name || user?.displayName || user?.email, 200) ||
      "Member";
    const message = await this.saveMessage({
      partyId: party.partyId,
      senderUid: member.uid,
      senderName,
      senderRole: member.role,
      kind: "user",
      text: rawText,
    });
    return { message, party };
  }

  private static async generateAiReply(
    party: PlanningPartyRecord,
    prompt: string,
    designSummary: string,
    designContext: Record<string, any> | null,
    recentMessages: PartyMessage[]
  ): Promise<BuildAiReplyResult> {
    if (!hasLlmProviderConfigured()) {
      return {
        mode: "fallback",
        reply: buildFallbackReply(party, prompt, designSummary, recentMessages),
      };
    }
    try {
      // Lazy require keeps unit tests without a provider key free of LLM imports.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getLLMProvider } = require("../llm/provider");
      const llm = getLLMProvider({ role: "chat", temperature: 0.25, maxTokens: 700 });
      const payload = {
        party: {
          partyId: party.partyId,
          name: party.name,
          status: party.status,
          memberCount: Array.isArray(party.members) ? party.members.length : 1,
        },
        linkedDesign: designContext,
        recentMessages: recentMessages.slice(-20).map((m) => ({
          senderName: m.senderName,
          senderRole: m.senderRole,
          kind: m.kind,
          text: m.text.slice(0, 500),
          createdAt: m.createdAt,
        })),
        prompt,
      };
      const response = await invokeWithTimeout(llm, [
        { role: "system", content: buildSystemPrompt() },
        { role: "user", content: JSON.stringify(payload) },
      ]);
      const reply = extractText(response).replace(/\r\n/g, "\n").slice(0, MAX_PARTY_AI_REPLY_CHARS);
      if (reply) return { mode: "llm", reply };
    } catch (err: any) {
      console.warn("[PartyMessageService] AI reply failed; using deterministic fallback:", err?.message || err);
    }
    return {
      mode: "fallback",
      reply: buildFallbackReply(party, prompt, designSummary, recentMessages),
    };
  }

  static async askAi(
    user: any,
    partyId: string,
    body: Record<string, any>
  ): Promise<{
    reply: string;
    userMessage: PartyMessage;
    message: PartyMessage;
    messages: PartyMessage[];
    mode: "llm" | "fallback";
  }> {
    const { party, member } = await PlanningPartyService.requireMember(user, partyId);
    this.assertWritable(party);
    const input = asRecord(body);
    const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
    if (!prompt) {
      throw platformError("AI prompt is required.", 400, "PARTY_AI_PROMPT_REQUIRED");
    }
    if (prompt.length > MAX_PARTY_AI_PROMPT_CHARS) {
      throw platformError(
        `Prompt is too long. Keep it under ${MAX_PARTY_AI_PROMPT_CHARS} characters.`,
        400,
        "PARTY_AI_PROMPT_TOO_LONG"
      );
    }

    const recentMessages = await this.loadMessages(party.partyId);
    const { summary: designSummary, promptContext } = await this.loadLinkedDesign(party);
    const senderName =
      member.name ||
      cleanString(user?.name || user?.displayName || user?.email, 200) ||
      "Member";
    const userMessage = await this.saveMessage({
      partyId: party.partyId,
      senderUid: member.uid,
      senderName,
      senderRole: member.role,
      kind: "user",
      text: prompt,
    });

    const result = await this.generateAiReply(
      party,
      prompt,
      designSummary,
      promptContext,
      recentMessages
    );

    // Keep ordering deterministic even when the prompt and reply land in the same millisecond.
    const promptMs = Date.parse(userMessage.createdAt) || Date.now();
    const replyCreatedAt = new Date(Math.max(Date.now(), promptMs + 1)).toISOString();
    const aiMessage = await this.saveMessage({
      partyId: party.partyId,
      senderUid: PARTY_AI_SENDER_UID,
      senderName: PARTY_AI_SENDER_NAME,
      senderRole: PARTY_AI_SENDER_ROLE,
      kind: "ai",
      text: result.reply,
      createdAt: replyCreatedAt,
    });

    return {
      reply: result.reply,
      userMessage,
      message: aiMessage,
      messages: [userMessage, aiMessage],
      mode: result.mode,
    };
  }
}
