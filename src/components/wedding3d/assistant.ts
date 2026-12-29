import { libraryItemToAddObject } from "./library";
import { matchPaletteInText, getPalette, type DesignPaletteId } from "./palettes";
import { budgetSummaryReply, unpricedItemsReply } from "./budget";
import type { DesignObject, DesignPlan, LibraryItem, RevisionOp, ThemeId } from "./types";
import {
  findFreeSpots,
  libraryTemplate,
  planStats,
  snapToGrid,
  validatePatch,
  validatePlacement,
  type PlacementZone,
} from "./validation";

export interface AssistantResult {
  reply: string;
  kind:
    | "ops"
    | "theme"
    | "style"
    | "review"
    | "info"
    | "error"
    | "walk"
    | "overlay"
    | "add_speakers"
    | "drawings";
  ops?: RevisionOp[];
  theme?: ThemeId;
  paletteId?: DesignPaletteId;
  reviewMode?: "details" | "ai";
  label?: string;
  walkOn?: boolean;
  overlay?: "zones" | "flow" | "sound" | "all-off";
  /** True when the local parser did not understand the request; the UI should ask the backend AI assistant. */
  fallback?: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const STOP_WORDS = new Set([
  "move", "shift", "slide", "drag", "rotate", "turn", "remove", "delete", "clear",
  "take", "out", "rid", "of", "the", "a", "an", "please", "can", "you", "object",
  "item", "number", "to", "by", "from", "at", "in", "on", "near", "toward", "towards",
  "it", "this", "that", "and", "then", "just", "slightly", "some", "my", "our",
]);

function clean(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9#.\s-]/g, " ").replace(/\s+/g, " ").trim();
}

function parseCount(text: string): { count: number; explicit: boolean } {
  const wordMatch = text.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a couple(?: of)?|a pair of|couple of|pair of)\b/);
  if (!wordMatch) return { count: 1, explicit: false };
  const raw = wordMatch[1];
  if (/^\d+$/.test(raw)) return { count: Math.max(1, Math.min(12, Number(raw))), explicit: true };
  if (raw.includes("couple") || raw.includes("pair")) return { count: 2, explicit: true };
  return { count: NUMBER_WORDS[raw] || 1, explicit: true };
}

function matchLibraryItem(text: string, library: LibraryItem[]): LibraryItem | null {
  const hay = clean(text);
  let best: { item: LibraryItem; score: number } | null = null;
  for (const item of library) {
    const phrases = new Set<string>();
    phrases.add(clean(item.name));
    phrases.add(clean(item.type.replace(/_/g, " ")));
    for (const k of item.keywords || []) phrases.add(clean(k));
    for (const t of item.tags || []) phrases.add(clean(t));
    let itemScore = 0;
    for (const phrase of phrases) {
      if (!phrase) continue;
      let matched = false;
      if (hay.includes(phrase)) matched = true;
      // tolerate simple plural / missing trailing 's'
      if (!matched && phrase.length > 3) {
        if (phrase.endsWith("s") && hay.includes(phrase.slice(0, -1))) matched = true;
        if (!phrase.endsWith("s") && hay.includes(`${phrase}s`)) matched = true;
      }
      if (matched) itemScore = Math.max(itemScore, phrase.length * 2 + 1);
    }
    // All meaningful keyword tokens present (e.g. "round table" in "add two round tables near stage").
    for (const k of item.keywords || []) {
      const tokens = clean(k).split(" ").filter((t) => t.length > 1);
      if (tokens.length > 1 && tokens.every((t) => hay.includes(t) || hay.includes(`${t}s`) || (t.endsWith("s") && hay.includes(t.slice(0, -1))))) {
        itemScore = Math.max(itemScore, k.length + 4);
      }
    }
    if (itemScore > 0 && (!best || itemScore > best.score)) {
      best = { item, score: itemScore };
    }
  }
  return best?.item || null;
}

function detectZone(text: string): PlacementZone {
  const t = clean(text);
  if (/\b(left|west)\b/.test(t) && /\b(side|wall|corner)\b/.test(t)) return "left";
  if (/\b(right|east)\b/.test(t) && /\b(side|wall|corner)\b/.test(t)) return "right";
  if (/\b(stage|north|front)\b/.test(t)) return "stage";
  if (/\b(entrance|entry|back|rear|south|door|gate)\b/.test(t)) return "entrance";
  if (/\b(left|west)\b/.test(t)) return "left";
  if (/\b(right|east)\b/.test(t)) return "right";
  if (/\b(center|centre|middle|central)\b/.test(t)) return "center";
  return "any";
}

function ordinalToNumber(token: string): number | null {
  if (/^\d{1,2}$/.test(token)) return Number(token);
  const map: Record<string, number> = {
    first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
    sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, "1st": 1, "2nd": 2, "3rd": 3,
  };
  if (map[token]) return map[token];
  const m = token.match(/^(\d{1,2})(?:st|nd|rd|th)$/);
  return m ? Number(m[1]) : null;
}

function stripTargetNoise(text: string): string {
  let t = clean(text);
  // Remove angle / distance expressions and location phrases before matching the target.
  t = t.replace(/\b(?:by|to|toward|towards|near|at|in|on|from)?\s*(?:the\s+)?(?:center|centre|middle|stage|entrance|entry|back|rear|front|left|right|east|west|north|south|inside|outside|corner)\b/g, " ");
  t = t.replace(/\b\d+(?:\.\d+)?\s*(?:m|meter|meters|metre|metres|ft|feet|foot|deg|degree|degrees|°)\b/g, " ");
  t = t.replace(/\b(?:clockwise|anticlockwise|counterclockwise|degrees?|left|right|up|down|forward|backward|back|closer|further|away|towards?|from|to|by|near)\b/g, " ");
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

function findTargetObject(
  residual: string,
  plan: DesignPlan,
  selectedId: string | null
): { object: DesignObject; number?: number } | null {
  const raw = clean(residual);
  if (/\b(selected|selection)\b/.test(raw) || /^\s*(it|this|that|current)\b/.test(raw)) {
    const selected = plan.objects.find((o) => o.id === selectedId);
    if (selected) return { object: selected };
  }

  const cleaned = stripTargetNoise(residual);
  const tokens = cleaned.split(" ").filter(Boolean);
  let number: number | null = null;
  const nameTokens: string[] = [];
  for (const token of tokens) {
    if (STOP_WORDS.has(token)) continue;
    const n = ordinalToNumber(token);
    if (n !== null && (number === null || tokens.length > 1)) {
      number = n;
      continue;
    }
    if (token.length > 1) nameTokens.push(token);
  }

  if (nameTokens.length === 0) {
    if (selectedId) {
      const selected = plan.objects.find((o) => o.id === selectedId);
      if (selected) return { object: selected, number: number ?? undefined };
    }
    return null;
  }

  const scored = plan.objects
    .map((object) => {
      const hay = `${object.label} ${object.type.replace(/_/g, " ")} ${object.id}`.toLowerCase();
      let score = 0;
      for (const token of nameTokens) {
        if (hay.includes(token)) score += 2;
        else if (token.endsWith("s") && hay.includes(token.slice(0, -1))) score += 1;
        else if (hay.includes(`${token}s`)) score += 1;
      }
      return { object, score };
    })
    .filter((entry) => entry.score > 0);

  if (scored.length === 0) return null;
  const maxScore = Math.max(...scored.map((s) => s.score));
  let matches = scored.filter((s) => s.score === maxScore).map((s) => s.object);

  if (number !== null) {
    const withNumber = matches.filter((o) => {
      const label = o.label.toLowerCase();
      return new RegExp(`(?:^|\\s|#)${number}(?:\\s|$|\\()`).test(label) || o.id.toLowerCase().endsWith(`-${number}`) || o.id.toLowerCase().endsWith(`-${String(number).padStart(2, "0")}`);
    });
    if (withNumber.length > 0) {
      matches = withNumber;
    } else if (number >= 1 && number <= matches.length) {
      matches = [matches[number - 1]];
    } else {
      // fall back to label ordering by trailing number
      return { object: matches[0], number };
    }
  }
  return { object: matches[0], number: number ?? undefined };
}

function summarizePlan(plan: DesignPlan): string {
  const stats = planStats(plan);
  const validation = plan.validation?.passed
    ? "Validation passed"
    : `Validation needs attention: ${stats.errors} error${stats.errors === 1 ? "" : "s"}, ${stats.warnings} warning${stats.warnings === 1 ? "" : "s"}`;
  const firstIssue = plan.validation?.issues?.[0];
  return `"${plan.eventTitle || "Event plan"}" (v${plan.version}, rev ${plan.revision}) has ${stats.objects} objects, ${stats.tables} tables and ${stats.seats} seats planned for ${stats.guests} guests. ${validation}.${firstIssue && !plan.validation.passed ? ` Top issue: ${firstIssue.message}` : ""}`;
}

function nextNumberedLabel(item: LibraryItem, plan: DesignPlan, offset: number): string {
  const sameType = plan.objects.filter((o) => o.type === item.type).length;
  if (sameType === 0 && offset === 0) return item.name;
  return `${item.name} #${sameType + offset + 1}`;
}

function handleAdd(text: string, plan: DesignPlan, library: LibraryItem[]): AssistantResult {
  const item = matchLibraryItem(text, library);
  if (!item) {
    return {
      kind: "error",
      reply: "I couldn't match that to a component. Try \"add 2 round tables near the stage\", \"add a bar counter on the left side\", or \"add a floral arch near the entrance\".",
      fallback: true,
    };
  }
  const { count, explicit } = parseCount(text);
  const pluralRequested = /\b(tables|chairs|sofas|pillars|planters|speakers|lights|tiers|booths|arches|counter|counters)\b/.test(text);
  const qty = explicit ? count : pluralRequested && /s\b/.test(text) ? 2 : 1;
  const zone = detectZone(text);
  const template = libraryTemplate(item);
  const spots = findFreeSpots(plan, template, qty, { zone });
  if (spots.length === 0) {
    return {
      kind: "error",
      reply: `I couldn't find a safe, collision-free spot for "${item.name}" (${item.width}m × ${item.depth}m) in the current layout. Try clearing some space, moving a table first, or choosing a smaller piece.`,
    };
  }
  const ops: RevisionOp[] = spots.map((spot, index) => ({
    op: "add",
    object: {
      ...libraryItemToAddObject(item, spot.x, spot.y),
      label: nextNumberedLabel(item, plan, index),
    },
  }));
  const zoneLabel: Record<PlacementZone, string> = {
    any: "in the best open area",
    stage: "near the stage",
    entrance: "near the entrance",
    left: "on the left side",
    right: "on the right side",
    center: "in the centre",
  };
  const placedText = spots.length === qty
    ? `${spots.length} × ${item.name}`
    : `${spots.length} of ${qty} × ${item.name}`;
  const suffix = spots.length < qty ? " The rest didn't fit without blocking an aisle, exit or another item." : "";
  return {
    kind: "ops",
    ops,
    label: `Add ${item.name}`,
    reply: `Placed ${placedText} ${zoneLabel[zone]} with safe spacing. Drag it in 3D if you want it somewhere else.${suffix}`,
  };
}

function handleRemove(text: string, plan: DesignPlan, selectedId: string | null): AssistantResult {
  const target = findTargetObject(text, plan, selectedId);
  if (!target) {
    return { kind: "error", reply: "I couldn't find that item in this plan. Try \"remove Round table 2\" or select it in 3D and say \"remove selected\".", fallback: true };
  }
  const obj = target.object;
  if (obj.locked) {
    return { kind: "error", reply: `"${obj.label}" is locked. Unlock it in Properties before removing it.` };
  }
  return {
    kind: "ops",
    ops: [{ op: "remove", objectId: obj.id }],
    label: `Remove ${obj.label}`,
    reply: `Removed "${obj.label}".`,
  };
}

function handleRotate(text: string, plan: DesignPlan, selectedId: string | null): AssistantResult {
  const residual = text.replace(/^.*?\b(?:rotate|turn)\b/i, " ");
  const degMatch = residual.match(/(\d+(?:\.\d+)?)\s*(?:deg(?:ree)?s?|°)/i);
  const numbers = [...residual.matchAll(/\d+(?:\.\d+)?/g)];
  let angle = 45;
  let targetText = residual;
  if (degMatch) {
    angle = Number(degMatch[1]);
    targetText = residual.replace(degMatch[0], " ");
  } else if (numbers.length >= 2) {
    // e.g. "rotate Round table 2 90" -> the last number is the angle, "2" stays in the target name.
    angle = Number(numbers[numbers.length - 1][0]);
    const last = numbers[numbers.length - 1];
    targetText = residual.slice(0, last.index) + " " + residual.slice((last.index ?? 0) + last[0].length);
  }
  angle = Math.max(1, Math.min(180, angle));
  const counter = /\b(anticlockwise|counterclockwise|anti clockwise|counter clockwise|left)\b/i.test(residual);
  const target = findTargetObject(targetText, plan, selectedId);
  if (!target) {
    return { kind: "error", reply: "I couldn't find which item to rotate. Try \"rotate Round table 2 by 90 degrees\" or select an item and say \"rotate selected 45\".", fallback: true };
  }
  const obj = target.object;
  const delta = counter ? -angle : angle;
  const rotation = snapToGrid((((obj.rotation || 0) + delta) % 360 + 360) % 360, 1);
  const check = validatePatch(plan, obj.id, { rotation });
  if (!check.ok) {
    return { kind: "error", reply: `Can't rotate "${obj.label}" by ${angle}°: ${check.message}` };
  }
  return {
    kind: "ops",
    ops: [{ op: "update", objectId: obj.id, patch: { rotation } }],
    label: `Rotate ${obj.label}`,
    reply: `Rotated "${obj.label}" ${counter ? "anticlockwise" : "clockwise"} by ${angle}° (now ${rotation}°).`,
  };
}

function moveToward(
  plan: DesignPlan,
  obj: DesignObject,
  dx: number,
  dy: number
): { x: number; y: number; moved: boolean; message: string } {
  const total = Math.max(Math.abs(dx), Math.abs(dy));
  const steps = Math.max(1, Math.round(total / 0.25));
  const stepX = dx / steps;
  const stepY = dy / steps;
  let bestX = obj.x;
  let bestY = obj.y;
  let moved = false;
  let lastMessage = "Placement is blocked.";
  for (let i = 1; i <= steps; i++) {
    const nx = snapToGrid(obj.x + stepX * i);
    const ny = snapToGrid(obj.y + stepY * i);
    const patch: Partial<DesignObject> = { x: nx, y: ny };
    if (i === 1 && Number.isFinite(obj.rotation)) patch.rotation = obj.rotation;
    const check = validatePatch(plan, obj.id, patch);
    if (check.ok) {
      bestX = nx;
      bestY = ny;
      moved = true;
    } else {
      lastMessage = check.message;
      break;
    }
  }
  return { x: bestX, y: bestY, moved, message: lastMessage };
}

function handleMove(text: string, plan: DesignPlan, selectedId: string | null): AssistantResult {
  const residual = text.replace(/^.*?\b(?:move|shift|slide|drag)\b/i, " ");
  const target = findTargetObject(residual, plan, selectedId);
  if (!target) {
    return { kind: "error", reply: "I couldn't find which item to move. Try \"move Round table 2 one metre left\" or select an item and say \"move it near the entrance\".", fallback: true };
  }
  const obj = target.object;
  if (obj.locked) {
    return { kind: "error", reply: `"${obj.label}" is locked. Unlock it in Properties before moving it.` };
  }

  const lower = clean(residual);
  const roomW = plan.room.widthM;
  const roomL = plan.room.lengthM;
  let dx = 0;
  let dy = 0;
  let destination: { x: number; y: number } | null = null;
  let destinationLabel = "";
  let mode = "by";

  if (/\b(center|centre|middle|central)\b/.test(lower) && !/\b(left|right|side|corner)\b/.test(lower)) {
    destination = { x: snapToGrid(roomW / 2), y: snapToGrid(roomL * 0.58) };
    destinationLabel = "toward the centre";
  } else if (/\b(stage|north|front)\b/.test(lower)) {
    const stage = plan.objects.find((o) => o.type === "stage");
    const stageEdge = stage ? stage.y + stage.depth / 2 : 0;
    destination = {
      x: snapToGrid(obj.x),
      y: snapToGrid(Math.max(stageEdge + obj.depth / 2 + 0.4, Math.min(obj.y, stageEdge + 3.2))),
    };
    if (destination.y >= obj.y - 0.2) {
      dy = -3;
    }
    destinationLabel = "toward the stage";
  } else if (/\b(entrance|entry|back|rear|south|door|gate)\b/.test(lower)) {
    dy = 3;
    destinationLabel = "toward the entrance";
  } else if (/\b(left|west)\b/.test(lower)) {
    dx = -1;
  } else if (/\b(right|east)\b/.test(lower)) {
    dx = 1;
  }

  // Explicit distance + direction: "2m left", "left by 1.5 m", "move 2 metres toward stage".
  const distDir = lower.match(/(\d+(?:\.\d+)?)\s*(m|meter|meters|metre|metres|ft|feet|foot)?\s*(left|right|up|down|north|south|forward|backward|back|forward|closer|further|toward stage|towards stage|toward entrance|toward the stage|to the left|to the right)?/);
  const dirOnly = lower.match(/\b(left|right|up|down|north|south|forward|backward|back|closer|further)\b/);
  let amount = 1;
  let direction: string | null = null;

  // Prefer an explicit "<number><unit>? <direction>" occurrence.
  const explicit = lower.match(/(\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|foot)?\s*(left|right|up|down|north|south|forward|backward|back|closer|further)\b/);
  if (explicit) {
    amount = Number(explicit[1]);
    if (/^ft|feet|foot$/.test(explicit[2] || "")) amount *= 0.3048;
    direction = explicit[3];
  } else if (dirOnly) {
    direction = dirOnly[1];
    if (distDir && distDir[1] && !distDir[2]?.match(/m|meter|metre|ft|feet|foot/) && lower.indexOf(distDir[1]) < lower.indexOf(dirOnly[1])) {
      amount = Number(distDir[1]);
    }
  }

  if (direction) {
    let ax = 0;
    let ay = 0;
    if (direction === "left") ax = -amount;
    else if (direction === "right") ax = amount;
    else if (["up", "north", "forward", "closer"].includes(direction)) ay = -amount;
    else if (["down", "south", "backward", "back", "further"].includes(direction)) ay = amount;
    const isStageWord = /\b(stage|north|front)\b/.test(lower);
    const isEntranceWord = /\b(entrance|entry|back|rear|south)\b/.test(lower);
    if (isStageWord && ay !== 0) {
      destination = null;
      dy = -Math.max(Math.abs(ay), 1);
    } else if (isEntranceWord && ay !== 0) {
      destination = null;
      dy = Math.max(Math.abs(ay), 1);
    } else {
      destination = null;
      dx = ax;
      dy = ay;
    }
    if (direction === "left" && isStageWord) {
      dx = -Math.max(amount, 1);
      dy = -2;
    }
  }

  if (destination) {
    dx = destination.x - obj.x;
    dy = destination.y - obj.y;
    mode = "destination";
  }

  if (dx === 0 && dy === 0 && !destination) {
    // "move round table 2 near the stage" handled above; "move X left by 2m" handled above.
    return {
      kind: "error",
      reply: `Tell me where to move "${obj.label}" — for example "move it 1m left", "move it near the stage", "move it near the entrance" or "move it to the centre".`,
    };
  }

  // For destination moves, allow sliding along each axis if the direct jump overlaps.
  const directCandidate = { ...obj, x: snapToGrid(obj.x + dx), y: snapToGrid(obj.y + dy) };
  const directCheck = validatePlacement(plan, directCandidate, { ignoreId: obj.id });
  let result: { x: number; y: number; moved: boolean; message: string };
  if (directCheck.ok) {
    result = { x: directCandidate.x, y: directCandidate.y, moved: true, message: "" };
  } else {
    // Greedy slide along the primary axis, then the secondary axis.
    const firstAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    const gridX = snapToGrid(obj.x + dx);
    const gridY = snapToGrid(obj.y + dy);
    const stepCount = 40;
    let bx = obj.x;
    let by = obj.y;
    let moved = false;
    if (firstAxis === "x") {
      const sx = (gridX - obj.x) / stepCount;
      for (let i = 1; i <= stepCount; i++) {
        const c = { ...obj, x: snapToGrid(bx + sx), y: by };
        if (validatePlacement(plan, c, { ignoreId: obj.id }).ok) { bx = c.x; moved = true; } else break;
      }
      const sy = (gridY - obj.y) / stepCount;
      for (let i = 1; i <= stepCount; i++) {
        const c = { ...obj, x: bx, y: snapToGrid(by + sy) };
        if (validatePlacement(plan, c, { ignoreId: obj.id }).ok) { by = c.y; moved = true; } else break;
      }
    } else {
      const sy = (gridY - obj.y) / stepCount;
      for (let i = 1; i <= stepCount; i++) {
        const c = { ...obj, x: bx, y: snapToGrid(by + sy) };
        if (validatePlacement(plan, c, { ignoreId: obj.id }).ok) { by = c.y; moved = true; } else break;
      }
      const sx = (gridX - obj.x) / stepCount;
      for (let i = 1; i <= stepCount; i++) {
        const c = { ...obj, x: snapToGrid(bx + sx), y: by };
        if (validatePlacement(plan, c, { ignoreId: obj.id }).ok) { bx = c.x; moved = true; } else break;
      }
    }
    result = { x: bx, y: by, moved, message: directCheck.message };
  }

  if (!result.moved) {
    return { kind: "error", reply: `Can't move "${obj.label}" there: ${result.message}` };
  }
  const movedDistance = Math.hypot(result.x - obj.x, result.y - obj.y);
  const partial = destination && movedDistance < Math.hypot(dx, dy) - 0.3;
  return {
    kind: "ops",
    ops: [{ op: "move", objectId: obj.id, x: result.x, y: result.y }],
    label: `Move ${obj.label}`,
    reply: `Moved "${obj.label}" to ${result.x.toFixed(2)}m, ${result.y.toFixed(2)}m${partial ? ` (slid as far as safely possible ${destinationLabel})` : destinationLabel ? ` ${destinationLabel}` : ""}.`,
  };
}

/**
 * Deterministic in-studio command interpreter for Phase 1. It turns plain
 * English into the same revision operations the drag controls use; every
 * operation is still validated by the backend before it is saved.
 */
export function interpretChatCommand(
  input: string,
  plan: DesignPlan,
  library: LibraryItem[],
  selectedId: string | null
): AssistantResult {
  const text = input.trim();
  if (!text) {
    return { kind: "info", reply: "Type a change, for example: add 2 round tables near the stage." };
  }
  const lower = clean(text);

  // Budget / BOM questions are answered strictly from the saved plan BOM.
  if (/\b(budget|cost|costs|price|prices|pricing|quote|estimate|bom|bill of materials|how much)\b/.test(lower)) {
    if (/\b(unpriced|missing price|need.*quote|which items|what items|not priced|without price)\b/.test(lower)) {
      return { kind: "info", reply: unpricedItemsReply(plan) };
    }
    return { kind: "info", reply: budgetSummaryReply(plan) };
  }

  // Visual style palette commands (preview only; saved as a style revision).
  if (/\b(what|which|current)\s+(style|palette|colou?r theme)\b/.test(lower) || /\bwhat style is (this|the plan)\b/.test(lower)) {
    const palette = getPalette(plan.style?.paletteId);
    return {
      kind: "info",
      reply: `This plan uses the ${palette.label} palette (visual preview only). You can switch it from the Style palette panel or say "make it emerald and gold".`,
    };
  }
  const styleIntent = /\b(palette|style|theme|colou?r scheme|make it|use|switch to|apply|try)\b/.test(lower) || /\b(royal gold|pastel blush|emerald|midnight modern|sunset|tropical|minimal white)\b/.test(lower);
  if (styleIntent && !/\b(add|move|rotate|remove|delete|lock|unlock|duplicate|review|walkthrough|overlay|sound map|guest flow|zones|drawings)\b/.test(lower)) {
    const matched = matchPaletteInText(lower);
    if (matched) {
      return {
        kind: "style",
        paletteId: matched.id,
        reply: `Switching the visual palette to ${matched.label}. This is a preview-only style change — it does not change the plan geometry, validation or BOM.`,
      };
    }
  }

  if (/\b(ai review|ai audit|expert review)\b/.test(lower)) {
    return { kind: "review", reviewMode: "ai", reply: "Running an AI design review on the saved plan…" };
  }
  if (/\b(review|critique|audit|safety check|check (?:my |this )?plan|is (?:my|this) plan (?:ok|valid|safe))\b/.test(lower)) {
    return { kind: "review", reviewMode: "details", reply: "Checking the plan…" };
  }
  if (/\b(how many|summary|status|capacity|overview|what'?s in|count)\b/.test(lower) && !/\b(add|place|put|move|rotate|remove|delete|show|hide|turn on|turn off)\b/.test(lower)) {
    return { kind: "info", reply: summarizePlan(plan) };
  }
  if (
    /\b(2d drawings?|drawings?|elevations?|drawing set|top plan|floor plan)\b/.test(lower) &&
    /\b(show|open|view|generate|export|draw|get|see|need|want)\b/.test(lower) &&
    !/\b(add|move|rotate|remove|delete)\b/.test(lower)
  ) {
    return {
      kind: "drawings",
      reply: "Opening your 2D drawings — top plan, front elevation and side elevation generated live from this 3D layout.",
    };
  }
  if (/\b(help|what can you do|commands|examples)\b/.test(lower)) {
    return {
      kind: "info",
      reply: "I can edit the plan live and answer budget questions. Try: \"add 2 round tables near the entrance\", \"move Round table 2 1m right\", \"make it emerald and gold\", \"what's the budget?\", \"which items are unpriced?\", \"add speaker pair\", \"start walkthrough\", or \"review my plan\".",
    };
  }

  // Phase 2 studio controls: speaker pair, walkthrough and overlays.
  if (
    /\b(add|place|put|set up|setup|install|need|want)\b/.test(lower) &&
    /\b(speaker pair|speakers|sound setup|sound system|pa setup|pa system|set up sound|setup sound)\b/.test(lower)
  ) {
    return {
      kind: "add_speakers",
      reply: "Adding a left + right speaker pair near the stage and switching on the sound coverage map…",
    };
  }
  if (
    /\b(walkthrough|walk through|walk mode|start walking|enter walk)\b/.test(lower) &&
    !/\b(exit|stop|end|leave|close)\b/.test(lower)
  ) {
    return {
      kind: "walk",
      walkOn: true,
      reply: "Starting eye-level walkthrough. Use W A S D to move, drag to look, and Esc to exit.",
    };
  }
  if (/\b(exit|stop|end|leave|close)\b.*\b(walkthrough|walk through|walk mode|walk)\b/.test(lower)) {
    return { kind: "walk", walkOn: false, reply: "Leaving walkthrough." };
  }
  if (/\b(hide|clear|turn off|remove)\b.*\b(overlay|overlays|zones|guest flow|sound map)\b/.test(lower)) {
    return { kind: "overlay", overlay: "all-off", reply: "Hiding overlays." };
  }
  if (/\b(show|turn on|open|view|display)\b.*\b(sound map|speaker coverage|sound coverage|coverage map)\b/.test(lower)) {
    return { kind: "overlay", overlay: "sound", reply: "Showing the speaker coverage map." };
  }
  if (/\b(show|turn on|open|view|display)\b.*\b(guest flow|flow|guest movement)\b/.test(lower)) {
    return { kind: "overlay", overlay: "flow", reply: "Showing guest flow routes." };
  }
  if (/\b(show|turn on|open|view|display)\b.*\b(zones|zoning)\b/.test(lower)) {
    return { kind: "overlay", overlay: "zones", reply: "Showing the zone overlay." };
  }

  if (/\b(remove|delete|clear|take out|get rid of)\b/.test(lower)) {
    return handleRemove(text, plan, selectedId);
  }
  if (/\b(rotate|turn)\b/.test(lower)) {
    return handleRotate(text, plan, selectedId);
  }
  if (/\b(move|shift|slide|drag)\b/.test(lower)) {
    return handleMove(text, plan, selectedId);
  }
  if (/\b(add|place|put|create|insert|bring|drop|need|want)\b/.test(lower)) {
    return handleAdd(text, plan, library);
  }
  if (/\b(warmer|warm|golden|romantic|reception|sunset|evening)\b/.test(lower)) {
    return {
      kind: "theme",
      theme: "reception",
      reply: "Switched the 3D mood to Golden Reception lighting. This changes the visual preview only — it does not change the saved plan geometry or BOM.",
    };
  }
  if (/\b(cooler|cool|daylight|day|bright|brighter|morning)\b/.test(lower)) {
    return {
      kind: "theme",
      theme: "day",
      reply: "Switched the 3D mood to Daylight preview. This changes the visual preview only.",
    };
  }
  if (/\b(night|sangeet|darker|dark|dramatic|party|dance floor lights)\b/.test(lower)) {
    return {
      kind: "theme",
      theme: "night",
      reply: "Switched the 3D mood to Sangeet Night lighting. This changes the visual preview only.",
    };
  }

  return {
    kind: "info",
    reply: "I can add, move, rotate or remove pieces, switch the style palette, check the budget, change the lighting mood, or review the plan. For example: \"add 2 round tables near the entrance\", \"make it royal gold\" or \"what's the budget?\".",
    fallback: true,
  };
}
