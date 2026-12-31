import { reviseDesign } from "@/components/wedding3d/api";
import { BUILTIN_LIBRARY } from "@/components/wedding3d/library";
import type { DesignObject, DesignPlan, RevisionOp } from "@/components/wedding3d/types";
import {
  findFreeSpots,
  libraryTemplate,
  type PlacementPreference,
} from "@/components/wedding3d/validation";
import type { BriefDraft } from "./chatBrief";

interface WantedExtra {
  id: string;
  count: number;
  zone: NonNullable<PlacementPreference["zone"]>;
  reason: string;
}

const ITEM_BY_ID = new Map(BUILTIN_LIBRARY.map((item) => [item.id, item]));

function hasMatching(plan: DesignPlan, pattern: RegExp): boolean {
  return plan.objects.some(
    (obj) => pattern.test(String(obj.type || "")) || pattern.test(String(obj.label || ""))
  );
}

function wantedExtras(plan: DesignPlan, draft: BriefDraft): WantedExtra[] {
  const openSky = Boolean(plan.room.openSky || draft.openSky || draft.venueKind === "open_ground");
  const eventType = draft.eventType || plan.eventType || "wedding";
  const guests = plan.guestCount || draft.guestCount || 0;
  const density = draft.density || (eventType === "corporate_conference" ? "corporate" : guests >= 180 ? "celebration" : "essential");
  const wanted: WantedExtra[] = [];

  const isFormal = eventType === "corporate_conference" || eventType === "campus_event";
  const isLarge = guests >= 180;

  if ((isFormal || isLarge || eventType === "concert_festival") && !hasMatching(plan, /registration|welcome desk|check[- ]?in/i)) {
    wanted.push({ id: "registration_desk", count: 1, zone: "entrance", reason: "Guest registration" });
  }

  if ((openSky || eventType === "concert_festival") && !hasMatching(plan, /generator|genset|\bdg\b/i)) {
    wanted.push({ id: "generator", count: 1, zone: "right", reason: "Site power" });
  }

  if (openSky && !hasMatching(plan, /toilet|restroom|\bwc\b/i)) {
    wanted.push({
      id: "portable_toilet",
      count: guests >= 300 ? 3 : 2,
      zone: "left",
      reason: "Portable restrooms",
    });
    if (guests >= 100) {
      wanted.push({ id: "ada_toilet", count: 1, zone: "left", reason: "Accessible restroom" });
    }
  }

  if ((isLarge || eventType === "concert_festival") && density !== "essential" && !hasMatching(plan, /green.?room|vip room|backstage/i)) {
    wanted.push({ id: "green_room", count: 1, zone: "left", reason: "Green room / VIP holding" });
  }

  if ((eventType === "concert_festival" || eventType === "campus_event") && guests >= 200 && !hasMatching(plan, /security|first.?aid/i)) {
    wanted.push({ id: "security_post", count: 2, zone: "entrance", reason: "Security / first-aid posts" });
  }

  if (openSky && density === "celebration" && guests >= 120 && !hasMatching(plan, /cooler|air.?condition/i)) {
    wanted.push({ id: "portable_cooler", count: 2, zone: "right", reason: "Tent cooling" });
  }

  if (openSky && !hasMatching(plan, /distro|distribution box/i)) {
    wanted.push({ id: "distro_box", count: 1, zone: "right", reason: "Power distribution" });
  }

  if (density === "celebration" && eventType === "wedding" && !hasMatching(plan, /sfx|cold.?spark|pyro/i)) {
    wanted.push({ id: "sfx_zone", count: 1, zone: "stage", reason: "Cold-spark / SFX position" });
  }

  if (density === "corporate" && !hasMatching(plan, /follow.?spot|foh/i)) {
    wanted.push({ id: "follow_spot", count: 1, zone: "entrance", reason: "Follow spot / FOH" });
  }

  return wanted;
}

/**
 * Add planning essentials that are commonly missing from a first generated plan
 * (registration, generator, restrooms, green room, security, cooling, distro, SFX).
 * Uses the normal revision endpoint so the result is a regular saved plan version.
 * Any failure (unknown types, backend validation, offline) silently keeps the
 * original generated plan.
 */
export async function enrichPlanForBrief(
  token: string,
  plan: DesignPlan,
  draft: BriefDraft
): Promise<DesignPlan> {
  if (!plan?.designId || !Array.isArray(plan.objects) || plan.objects.length === 0) return plan;
  if (plan.objects.length > 420) return plan;
  const wanted = wantedExtras(plan, draft);
  if (wanted.length === 0) return plan;

  const working: DesignPlan = {
    ...plan,
    objects: plan.objects.map((obj) => ({ ...obj })),
  };
  const ops: RevisionOp[] = [];
  let addedCount = 0;

  for (const extra of wanted) {
    const item = ITEM_BY_ID.get(extra.id);
    if (!item) continue;
    const template = libraryTemplate(item);
    for (let n = 0; n < extra.count; n += 1) {
      if (addedCount >= 10) break;
      const spots = findFreeSpots(working, template, 1, { zone: extra.zone });
      if (spots.length === 0) break;
      const spot = spots[0];
      const sameType = working.objects.filter((o) => o.type === item.type).length;
      const label = sameType === 0 ? item.name : `${item.name} #${sameType + 1}`;
      const placed: DesignObject = {
        ...spot,
        id: `enrich-${extra.id}-${addedCount + 1}`,
        label,
        layer: item.layer,
        shape: item.shape,
        width: item.width,
        depth: item.depth,
        heightM: item.height,
        source: "user",
        ...(item.metadata ? { metadata: item.metadata } : {}),
      };
      ops.push({
        op: "add",
        object: {
          type: placed.type,
          label: placed.label,
          layer: placed.layer,
          shape: placed.shape,
          x: placed.x,
          y: placed.y,
          width: placed.width,
          depth: placed.depth,
          ...(placed.rotation !== undefined ? { rotation: placed.rotation } : {}),
          heightM: placed.heightM,
          ...(placed.metadata ? { metadata: placed.metadata } : {}),
        },
      });
      working.objects.push(placed);
      addedCount += 1;
    }
  }

  if (ops.length === 0) return plan;
  try {
    const updated = await reviseDesign(token, plan.designId, ops, plan.version, "Add starter essentials");
    return updated?.designId ? updated : plan;
  } catch {
    return plan;
  }
}
