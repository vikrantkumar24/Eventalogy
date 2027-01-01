/**
 * Event-planning standards used by the benchmark scorer.
 *
 * Values come from the architectural research report dated 31 Dec 2026
 * ("Floor Plans & 3D Event Layouts — Research and Implementation Report"),
 * sections 1.5 (life safety), 2.1 (space planning), 2.5 (services) and 8
 * (validation rules). They are planning checks, not legal certification.
 */

export const CODE_PROFILES = {
  "IBC-2021": {
    id: "IBC-2021",
    label: "IBC 2021 / ADA (US)",
    mmPerPerson: 5.08,
    minDoorClearWidthM: 0.815,
    minAisleM: 1.07,
    leaveOneOutRatio: 0.5,
    leaveOneOutSeverity: "error",
    exitCountRule(occupantLoad) {
      if (occupantLoad > 1000) return 4;
      if (occupantLoad > 500) return 3;
      if (occupantLoad >= 50) return 2;
      return 1;
    },
    source: "IBC 2021 §1005.3, §1006.2, §1010.1.1; report §1.5",
  },
  "IN-NBC-2016": {
    id: "IN-NBC-2016",
    label: "NBC India 2016 Part 4 (assembly)",
    mmPerPerson: 6.5,
    minDoorClearWidthM: 2.0,
    minAisleM: 1.2,
    leaveOneOutRatio: 0.5,
    leaveOneOutSeverity: "warning",
    exitCountRule(occupantLoad) {
      // D-2 assembly: at least 2 exits; 3 or more when capacity > 600.
      if (occupantLoad > 600) return 3;
      if (occupantLoad >= 50) return 2;
      return 1;
    },
    source: "NBC 2016 Part 4 §6.4.2.1; report §1.5",
  },
  "UK-ADB": {
    id: "UK-ADB",
    label: "UK Approved Document B / HSE event guidance",
    mmPerPerson: 5.0,
    minDoorClearWidthM: 1.05,
    minAisleM: 1.05,
    leaveOneOutRatio: 0.5,
    leaveOneOutSeverity: "warning",
    exitCountRule(occupantLoad) {
      return occupantLoad >= 60 ? 2 : 1;
    },
    source: "UK ADB Vol 2 Table 2.3; HSE HSG195; report §1.5",
  },
};

export function getCodeProfile(name) {
  return CODE_PROFILES[name] || CODE_PROFILES["IBC-2021"];
}

/**
 * Planning ratios for large / grand events (report §2.5 services and the
 * 1 Jan 2027 grand-wedding fix). Planning checks only, not legal certification.
 */
export const GRAND_EVENT_RATIOS = Object.freeze({
  egressMmPerPerson: 5.08,
  barFrontMetersPer100Guests: 1.5,
  barCounterWidthM: 2.5,
  guestsPerBuffetCounter: 150,
  guestsPerToiletUnit: 50,
  guestsPerFoodStall: 500,
  largeBanquetMinSeatsPerTable: 10,
  grandWeddingMinGuests: 1000,
  grandWeddingMinStageWidthM: 18,
  grandWeddingMinStageDepthM: 8,
  grandWeddingMinDanceSideM: 15,
});

/** Interior circulation stats for scoring (cross aisles, service lanes). */
export function getAisleStats(plan) {
  const aisles = Array.isArray(plan?.aisles) ? plan.aisles : [];
  const widths = aisles
    .map((a) => Number(a?.widthM ?? Math.min(Number(a?.width) || 0, Number(a?.depth) || 0)))
    .filter((n) => Number.isFinite(n));
  const crossAisles = aisles.filter(
    (a) =>
      a?.type === "cross_aisle" &&
      a?.id !== "aisle-cross" &&
      !/front/i.test(String(a?.label || ""))
  );
  const crossBands = new Set(
    crossAisles.map((a) => Math.round((Number(a?.y) || 0) * 10) / 10)
  );
  const serviceLanes = aisles.filter(
    (a) =>
      a?.type === "service_aisle" ||
      /service.*lane|catering lane/i.test(String(a?.label || ""))
  );
  const centerAisles = aisles.filter((a) => a?.type === "center_aisle");
  return {
    count: aisles.length,
    minWidthM: widths.length ? round3(Math.min(...widths)) : 0,
    crossAisleCount: crossAisles.length,
    crossAisleBands: crossBands.size,
    crossAisleMinWidthM: crossAisles.length
      ? round3(
          Math.min(
            ...crossAisles.map((a) =>
              Number(a?.widthM ?? Math.min(Number(a?.width) || 0, Number(a?.depth) || 0))
            )
          )
        )
      : 0,
    serviceLaneCount: serviceLanes.length,
    centerAisleCount: centerAisles.length,
  };
}

export function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function objectRect(obj) {
  const width = Number(obj?.width);
  const depth = Number(obj?.depth);
  return {
    x: Number(obj?.x) - width / 2,
    y: Number(obj?.y) - depth / 2,
    width,
    depth,
  };
}

export function rectsOverlap(a, b, epsilon = 0.001) {
  return (
    a.x < b.x + b.width - epsilon &&
    a.x + a.width > b.x + epsilon &&
    a.y < b.y + b.depth - epsilon &&
    a.y + a.depth > b.y + epsilon
  );
}

/** Mirrors the backend exit clearance band (1.0 m deep inside the room). */
export function computeExitClearanceZone(exit, room) {
  if (
    exit?.clearanceZone &&
    ["x", "y", "width", "depth"].every((k) => Number.isFinite(Number(exit.clearanceZone[k])))
  ) {
    const z = exit.clearanceZone;
    return { x: Number(z.x), y: Number(z.y), width: Number(z.width), depth: Number(z.depth) };
  }
  const widthM = Number(room?.widthM) || 0;
  const lengthM = Number(room?.lengthM) || 0;
  const wall = exit?.wall || "south";
  const width = Number(exit?.widthM ?? exit?.clearWidthM) || 2;
  const pos = Number(exit?.positionM);
  const depth = 1.0;
  if (wall === "south" || wall === "north") {
    const safePos = Number.isFinite(pos) ? pos : widthM / 2;
    return {
      x: Math.max(0, Math.min(widthM - width, safePos - width / 2)),
      y: wall === "south" ? Math.max(0, lengthM - depth) : 0,
      width: Math.min(width, widthM),
      depth: Math.min(depth, lengthM),
    };
  }
  const wallLength = lengthM;
  const safePos = Number.isFinite(pos) ? pos : wallLength / 2;
  return {
    x: wall === "east" ? Math.max(0, widthM - depth) : 0,
    y: Math.max(0, Math.min(lengthM - width, safePos - width / 2)),
    width: Math.min(depth, widthM),
    depth: Math.min(width, lengthM),
  };
}

export function getRoomAreaM2(room) {
  const explicit = Number(room?.areaM2);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const l = Number(room?.lengthM) || 0;
  const w = Number(room?.widthM) || 0;
  return round3(l * w);
}

export function computeSeatsFromObjects(objects) {
  let seats = 0;
  for (const obj of Array.isArray(objects) ? objects : []) {
    const s = obj?.metadata?.seats;
    if (typeof s === "number" && Number.isFinite(s) && s > 0) seats += Math.floor(s);
  }
  return seats;
}

export function getAreaStats(plan, benchmark) {
  const room = plan?.room || {};
  const areaM2 = getRoomAreaM2(room);
  const guestCount = Number(plan?.guestCount) || 0;
  const derivedSeats = computeSeatsFromObjects(plan?.objects);
  const reportedSeated = Number(plan?.seatedCapacity);
  const seatedCapacity = Number.isFinite(reportedSeated) ? reportedSeated : derivedSeats;
  const providedCapacity = Math.max(derivedSeats, Number.isFinite(reportedSeated) ? reportedSeated : 0);
  const areaPerGuestM2 = guestCount > 0 ? round3(areaM2 / guestCount) : null;
  const expectedAreaPerGuest = benchmark?.expected?.areaPerGuestM2 || null;
  return {
    areaM2,
    guestCount,
    areaPerGuestM2,
    expectedAreaPerGuestM2: expectedAreaPerGuest,
    derivedSeats,
    seatedCapacity,
    providedCapacity,
    openSky: room.openSky === true,
    lengthM: Number(room.lengthM) || 0,
    widthM: Number(room.widthM) || 0,
    ceilingHeightM: room.ceilingHeightM ?? null,
  };
}

export function getExitStats(plan) {
  const exits = Array.isArray(plan?.exits) ? plan.exits : [];
  const entries = exits.map((ex, index) => ({
    id: ex?.id || `exit-${index + 1}`,
    label: ex?.label || "",
    wall: ex?.wall || "",
    widthM: Number(ex?.widthM ?? ex?.clearWidthM) || 0,
    source: ex?.source || "",
  }));
  const widths = entries.map((e) => e.widthM);
  const totalWidthM = round3(widths.reduce((a, b) => a + b, 0));
  const widestM = widths.length ? Math.max(...widths) : 0;
  const minWidthM = widths.length ? Math.min(...widths) : 0;
  return {
    count: entries.length,
    entries,
    widths,
    totalWidthM,
    widestM: round3(widestM),
    minWidthM: round3(minWidthM),
    leaveOneOutWidthM: round3(totalWidthM - widestM),
  };
}

/**
 * Compute guest-count and area-based occupant loads plus the egress targets
 * for the active code profile (report §1.5, §8 EGR-003/004/005).
 */
export function computeOccupantLoad(plan, benchmark, profileName) {
  const profile = getCodeProfile(profileName || benchmark?.expected?.codeProfile);
  const stats = getAreaStats(plan, benchmark);
  const expectedOl = benchmark?.expected?.occupantLoad || {};
  const factor = Number(expectedOl.factorM2PerPerson);
  const hasFactor = Number.isFinite(factor) && factor > 0;
  const basis = expectedOl.basis || (hasFactor ? "max_guest_area" : "guest");
  const occupiableAreaM2 =
    Number.isFinite(Number(expectedOl.occupiableAreaM2)) && Number(expectedOl.occupiableAreaM2) > 0
      ? Number(expectedOl.occupiableAreaM2)
      : stats.areaM2;
  const guestOccupantLoad = stats.guestCount;
  const areaOccupantLoad = hasFactor ? Math.ceil(occupiableAreaM2 / factor) : null;
  const designOccupantLoad =
    basis === "max_guest_area" && areaOccupantLoad !== null
      ? Math.max(guestOccupantLoad, areaOccupantLoad)
      : guestOccupantLoad;
  const requiredExitWidthM = round3((designOccupantLoad * profile.mmPerPerson) / 1000);
  const profileExitCount = profile.exitCountRule(designOccupantLoad);
  const expectedExitCount = Number(benchmark?.expected?.minExits) || 0;
  const requiredExitCount = Math.max(profileExitCount, expectedExitCount);
  const leaveOneOutRequiredM = round3(requiredExitWidthM * profile.leaveOneOutRatio);
  const presetMinTotalWidthM = Number(benchmark?.expected?.minTotalExitWidthM) || 0;
  const requiredTotalExitWidthM = round3(Math.max(requiredExitWidthM, presetMinTotalWidthM));
  return {
    profile: profile.id,
    profileLabel: profile.label,
    profileSource: profile.source,
    mmPerPerson: profile.mmPerPerson,
    basis,
    factorM2PerPerson: hasFactor ? factor : null,
    occupiableAreaM2,
    guestOccupantLoad,
    areaOccupantLoad,
    designOccupantLoad,
    requiredExitWidthM,
    presetMinTotalWidthM,
    requiredTotalExitWidthM,
    profileExitCount,
    expectedExitCount,
    requiredExitCount,
    leaveOneOutRatio: profile.leaveOneOutRatio,
    leaveOneOutSeverity: profile.leaveOneOutSeverity,
    leaveOneOutRequiredM,
  };
}

export function isValidRect(r) {
  return (
    r &&
    ["x", "y", "width", "depth"].every((k) => Number.isFinite(r[k])) &&
    r.width > 0 &&
    r.depth > 0
  );
}

/**
 * Independent geometry screening (not reliant on the backend validator):
 * object geometry, bounds, pairwise footprint overlaps, blocked aisles,
 * blocked exit clearance zones. Rotated objects are checked by bounding box.
 */
export function checkGeometry(plan) {
  const issues = [];
  const room = plan?.room || {};
  const roomWidth = Number(room.widthM) || 0;
  const roomLength = Number(room.lengthM) || 0;
  const objects = Array.isArray(plan?.objects) ? plan.objects : [];
  const valid = [];

  for (const obj of objects) {
    const w = Number(obj?.width);
    const d = Number(obj?.depth);
    const x = Number(obj?.x);
    const y = Number(obj?.y);
    if (![w, d, x, y].every(Number.isFinite) || w <= 0 || d <= 0) {
      issues.push({
        code: "QA_INVALID_GEOMETRY",
        severity: "error",
        message: `"${obj?.label || obj?.id || "object"}" has invalid position or size.`,
        objectIds: [obj?.id].filter(Boolean),
      });
      continue;
    }
    const r = objectRect(obj);
    if (
      r.x < -0.001 ||
      r.y < -0.001 ||
      r.x + r.width > roomWidth + 0.001 ||
      r.y + r.depth > roomLength + 0.001
    ) {
      issues.push({
        code: "QA_OUT_OF_BOUNDS",
        severity: "error",
        message: `"${obj.label || obj.id}" extends outside the room boundary (${roomWidth}m × ${roomLength}m).`,
        objectIds: [obj.id],
      });
    }
    valid.push({ obj, rect: r });
  }

  // Overhead structures (marquee/hangar roof) may span over furniture and
  // aisles without blocking them; only solid footprints collide.
  const solid = valid.filter((v) => v.obj?.metadata?.overhead !== true);

  // Sweep-line style overlap check on footprint rectangles.
  const sorted = [...solid].sort((a, b) => a.rect.x - b.rect.x);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (b.rect.x >= a.rect.x + a.rect.width - 0.001) break;
      if (rectsOverlap(a.rect, b.rect)) {
        issues.push({
          code: "QA_OBJECT_OVERLAP",
          severity: "error",
          message: `"${a.obj.label || a.obj.id}" overlaps "${b.obj.label || b.obj.id}".`,
          objectIds: [a.obj.id, b.obj.id],
        });
      }
    }
  }

  const validRects = solid.map((v) => ({ obj: v.obj, rect: v.rect }));

  for (const aisle of Array.isArray(plan?.aisles) ? plan.aisles : []) {
    const ar = { x: aisle.x, y: aisle.y, width: aisle.width, depth: aisle.depth };
    if (isValidRect(ar)) {
      const widthM = Number(aisle.widthM ?? Math.min(aisle.width, aisle.depth));
      if (Number.isFinite(widthM) && widthM < 1.0 - 0.001) {
        issues.push({
          code: "QA_AISLE_BELOW_ABSOLUTE_MIN",
          severity: "error",
          message: `"${aisle.label || aisle.id}" is ${round3(widthM)}m wide, below the 1.0m absolute planning minimum.`,
        });
      }
      for (const { obj, rect } of validRects) {
        if (rectsOverlap(ar, rect)) {
          issues.push({
            code: "QA_AISLE_BLOCKED",
            severity: "error",
            message: `"${obj.label || obj.id}" blocks "${aisle.label || aisle.id}".`,
            objectIds: [obj.id],
          });
        }
      }
    }
  }

  for (const exit of Array.isArray(plan?.exits) ? plan.exits : []) {
    const zone = computeExitClearanceZone(exit, room);
    if (!isValidRect(zone)) continue;
    for (const { obj, rect } of validRects) {
      if (rectsOverlap(zone, rect)) {
        issues.push({
          code: "QA_EXIT_BLOCKED",
          severity: "error",
          message: `"${obj.label || obj.id}" blocks the clearance zone of "${exit.label || exit.id}".`,
          objectIds: [obj.id],
        });
      }
    }
  }

  return issues;
}
