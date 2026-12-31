/**
 * Outbound notification outbox + delivery (Eventalogy V2 — 31 Dec 2026).
 *
 * Channels:
 *   - WhatsApp (existing whatsapp_messaging_service, when configured)
 *   - Email (Resend HTTP API when RESEND_API_KEY + sender are configured)
 *   - SMS: explicitly disabled / not sent (future channel — constant only)
 *
 * Every attempt is recorded in Firestore `notification_outbox` with status
 * queued | sent | skipped | failed (+ reason when skipped/failed).
 */

import { db } from "../config/firebase";
import { sendWhatsAppText } from "./whatsapp_messaging_service";
import { NotificationDeliveryService } from "./notification_delivery_service";
import { cleanString, platformError, stripUndefined } from "./platform_v2_common";

export const OUTBOUND_CHANNELS = ["whatsapp", "email", "sms"] as const;
export type OutboundChannel = (typeof OUTBOUND_CHANNELS)[number];

/** SMS is intentionally disabled — future channel, never sent today. */
export const SMS_CHANNEL_ENABLED = false;

export const NOTIFICATION_OUTBOX_COLLECTION = "notification_outbox";

export type OutboxStatus = "queued" | "sent" | "skipped" | "failed";

export interface OutboxRecord {
  outboxId: string;
  channel: OutboundChannel;
  to: string;
  subject?: string;
  body: string;
  status: OutboxStatus;
  reason?: string;
  provider: string;
  workOrderId?: string;
  changeId?: string;
  recipientName?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  [key: string]: any;
}

export class OutboundMessageService {
  static isWhatsAppConfigured(): boolean {
    return Boolean(
      (process.env.WHATSAPP_ACCESS_TOKEN || "").trim() &&
        (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim()
    );
  }

  static isEmailConfigured(): boolean {
    return Boolean((process.env.RESEND_API_KEY || "").trim());
  }

  static channelStatus() {
    return {
      whatsapp: { enabled: true, configured: this.isWhatsAppConfigured() },
      email: {
        enabled: true,
        configured: this.isEmailConfigured(),
        from:
          process.env.EMAIL_FROM ||
          process.env.NOTIFICATION_EMAIL_FROM ||
          "Eventalogy <onboarding@resend.dev>",
      },
      sms: {
        enabled: SMS_CHANNEL_ENABLED,
        configured: false,
        note: "SMS is intentionally disabled for now (future channel); no SMS is sent.",
      },
    };
  }

  /**
   * Create an outbox record and attempt delivery for one channel.
   * Provider-unconfigured deliveries are recorded as `skipped` with a reason.
   */
  static async enqueue(params: {
    channel: OutboundChannel;
    to?: string;
    subject?: string;
    body: string;
    workOrderId?: string;
    changeId?: string;
    recipientName?: string;
    meta?: Record<string, any>;
  }): Promise<OutboxRecord | null> {
    if (!(OUTBOUND_CHANNELS as readonly string[]).includes(params.channel)) {
      throw platformError(`Unsupported outbound channel '${params.channel}'.`, 400, "INVALID_CHANNEL");
    }
    const to = cleanString(params.to, 300);
    if (!to) return null; // no recipient for this channel — nothing to record

    const now = new Date().toISOString();
    const ref = db.collection(NOTIFICATION_OUTBOX_COLLECTION).doc();
    const provider =
      params.channel === "whatsapp"
        ? "whatsapp_cloud_api"
        : params.channel === "email"
        ? "resend"
        : "sms_future_disabled";
    const body = String(params.body || "").slice(0, 5000);
    const subject = cleanString(params.subject, 200);

    const record: OutboxRecord = {
      outboxId: String(ref.id),
      channel: params.channel,
      to,
      ...(subject ? { subject } : {}),
      body,
      status: "queued",
      provider,
      ...(params.workOrderId ? { workOrderId: params.workOrderId } : {}),
      ...(params.changeId ? { changeId: params.changeId } : {}),
      ...(params.recipientName ? { recipientName: params.recipientName } : {}),
      ...(params.meta ? { meta: params.meta } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(stripUndefined(record));

    let status: OutboxStatus = "skipped";
    let reason: string | undefined;
    let sentAt: string | undefined;

    if (params.channel === "sms") {
      status = "skipped";
      reason = "sms_disabled_future_channel";
    } else if (params.channel === "whatsapp") {
      if (!this.isWhatsAppConfigured()) {
        status = "skipped";
        reason = "whatsapp_not_configured";
      } else {
        try {
          await sendWhatsAppText(to, body || subject || "Eventalogy update");
          status = "sent";
          sentAt = new Date().toISOString();
        } catch (err: any) {
          status = "failed";
          reason = String(err?.message || "whatsapp_send_failed").slice(0, 300);
        }
      }
    } else if (params.channel === "email") {
      if (!this.isEmailConfigured()) {
        status = "skipped";
        reason = "email_not_configured";
      } else {
        const attempt = await NotificationDeliveryService.sendEmail({
          to,
          subject: subject || "Eventalogy update",
          text: body,
        });
        if (attempt.delivered) {
          status = "sent";
          sentAt = new Date().toISOString();
        } else {
          status = "failed";
          reason = attempt.error || "email_send_failed";
        }
      }
    }

    const updates: Record<string, any> = {
      status,
      updatedAt: new Date().toISOString(),
      ...(reason ? { reason } : {}),
      ...(sentAt ? { sentAt } : {}),
    };
    await ref.update(updates);

    return { ...record, ...updates } as OutboxRecord;
  }

  /**
   * Send a work order notification on WhatsApp + email. SMS is never sent.
   */
  static async sendWorkOrderNotification(params: {
    workOrderId: string;
    changeId?: string;
    recipient: {
      name?: string;
      phone?: string;
      whatsapp?: string;
      email?: string;
    };
    subject: string;
    body: string;
  }): Promise<OutboxRecord[]> {
    const records: OutboxRecord[] = [];
    const whatsappTo = cleanString(params.recipient.whatsapp || params.recipient.phone, 40);
    const emailTo = cleanString(params.recipient.email, 200);

    if (whatsappTo) {
      const rec = await this.enqueue({
        channel: "whatsapp",
        to: whatsappTo,
        body: params.body,
        workOrderId: params.workOrderId,
        changeId: params.changeId,
        recipientName: params.recipient.name,
      });
      if (rec) records.push(rec);
    }
    if (emailTo) {
      const rec = await this.enqueue({
        channel: "email",
        to: emailTo,
        subject: params.subject,
        body: params.body,
        workOrderId: params.workOrderId,
        changeId: params.changeId,
        recipientName: params.recipient.name,
      });
      if (rec) records.push(rec);
    }
    // SMS intentionally not sent (SMS_CHANNEL_ENABLED === false).
    return records;
  }

  static async listOutbox(filters: {
    status?: string;
    workOrderId?: string;
  } = {}): Promise<OutboxRecord[]> {
    const col = db.collection(NOTIFICATION_OUTBOX_COLLECTION);
    let snap: any;
    if (filters.workOrderId) {
      snap = await col.where("workOrderId", "==", filters.workOrderId).limit(200).get();
    } else if (filters.status) {
      snap = await col.where("status", "==", filters.status).limit(200).get();
    } else {
      snap = await col.limit(200).get();
    }
    const docs = Array.isArray(snap?.docs) ? snap.docs : [];
    return docs
      .map((d: any) => {
        const data = typeof d.data === "function" ? d.data() : d.data;
        return { ...(data || {}), outboxId: String(data?.outboxId || d.id) } as OutboxRecord;
      })
      .filter((r: any) => {
        if (filters.status && r.status !== filters.status) return false;
        if (filters.workOrderId && r.workOrderId !== filters.workOrderId) return false;
        return true;
      })
      .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }
}
