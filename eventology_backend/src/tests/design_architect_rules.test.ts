/**
 * Regression tests for architectural benchmark rules in the deterministic
 * space planner: contextual zones/objects, stage sizing, capacity, exhibition
 * booths, egress exits and aisle widths.
 */

import {
  calculateSeatedCapacity,
  generateDesignPlan,
  recalculateBom,
} from "../services/design/design_planner";
import { DesignPlan } from "../services/design/design_types";

function objectsOfType(plan: DesignPlan, type: string) {
  return plan.objects.filter((o) => o.type === type);
}

function totalArea(objects: Array<{ width: number; depth: number }>): number {
  return objects.reduce((sum, o) => sum + o.width * o.depth, 0);
}

function totalMaxLength(objects: Array<{ width: number; depth: number }>): number {
  return objects.reduce((sum, o) => sum + Math.max(o.width, o.depth), 0);
}

function expectValidAndConsistentBom(plan: DesignPlan) {
  expect(plan.validation.passed).toBe(true);
  expect(calculateSeatedCapacity(plan.objects)).toBe(plan.seatedCapacity);
  expect(plan.bom).toEqual(recalculateBom(plan.objects));
}

describe("Architectural planner rules", () => {
  it("wedding banquet 200 in a 30x18m hall gets sized stage, dance floor, buffet, bars and 1.5m aisles", () => {
    const plan = generateDesignPlan({
      eventType: "wedding",
      guestCount: 200,
      layoutMode: "banquet",
      room: {
        lengthM: 18,
        widthM: 30,
        ceilingHeightM: 4.5,
        exits: [
          { id: "ex-1", label: "Main entrance (south, 1.8m)", wall: "south", positionM: 15, widthM: 1.8 },
          { id: "ex-2", label: "East secondary exit (1.8m)", wall: "east", positionM: 9, widthM: 1.8 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(7.0);
    expect(stage.depth).toBeGreaterThanOrEqual(3.5);
    expect(objectsOfType(plan, "round_table").length).toBeGreaterThanOrEqual(20);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(200);
    const dance = objectsOfType(plan, "dance_floor");
    expect(dance.length).toBeGreaterThanOrEqual(1);
    expect(totalArea(dance)).toBeGreaterThanOrEqual(33.4);
    const buffets = objectsOfType(plan, "buffet_counter");
    expect(buffets.length).toBeGreaterThanOrEqual(1);
    expect(totalMaxLength(buffets)).toBeGreaterThanOrEqual(4.9);
    const bars = objectsOfType(plan, "bar_counter");
    expect(bars.length).toBeGreaterThanOrEqual(2);
    expect(totalMaxLength(bars)).toBeGreaterThanOrEqual(4.88);
    expect(objectsOfType(plan, "photo_booth").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "foh_desk").length).toBeGreaterThanOrEqual(1);
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(1.5);
  });

  it("wedding reception 240 and 400 get toilets, generators, multiple buffets/bars and larger stages", () => {
    const plan240 = generateDesignPlan({
      eventType: "wedding",
      guestCount: 240,
      layoutMode: "banquet",
      room: {
        lengthM: 30,
        widthM: 20,
        ceilingHeightM: 4.0,
        exits: [
          { id: "ex-1", label: "South gate", wall: "south", positionM: 10, widthM: 2.0 },
          { id: "ex-2", label: "East gate", wall: "east", positionM: 15, widthM: 2.0 },
          { id: "ex-3", label: "West gate", wall: "west", positionM: 15, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan240);
    const stage240 = objectsOfType(plan240, "stage")[0];
    expect(stage240.width).toBeGreaterThanOrEqual(7.8);
    expect(stage240.depth).toBeGreaterThanOrEqual(4.5);
    expect(objectsOfType(plan240, "round_table").length).toBeGreaterThanOrEqual(24);
    expect(totalArea(objectsOfType(plan240, "dance_floor"))).toBeGreaterThanOrEqual(47);
    expect(objectsOfType(plan240, "buffet_counter").length).toBeGreaterThanOrEqual(2);
    expect(totalMaxLength(objectsOfType(plan240, "buffet_counter"))).toBeGreaterThanOrEqual(9.8);
    expect(objectsOfType(plan240, "bar_counter").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan240, "toilet_unit").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan240, "generator").length).toBeGreaterThanOrEqual(1);

    const plan400 = generateDesignPlan({
      eventType: "wedding",
      guestCount: 400,
      layoutMode: "banquet",
      room: {
        lengthM: 50,
        widthM: 30,
        ceilingHeightM: 4.5,
        exits: [
          { id: "ex-1", label: "South gate", wall: "south", positionM: 15, widthM: 2.0 },
          { id: "ex-2", label: "East gate", wall: "east", positionM: 25, widthM: 2.0 },
          { id: "ex-3", label: "West gate", wall: "west", positionM: 25, widthM: 2.0 },
          { id: "ex-4", label: "North service gate", wall: "north", positionM: 25, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan400);
    expect(objectsOfType(plan400, "stage")[0].width).toBeGreaterThanOrEqual(9.5);
    expect(objectsOfType(plan400, "stage")[0].depth).toBeGreaterThanOrEqual(4.5);
    expect(objectsOfType(plan400, "buffet_counter").length).toBeGreaterThanOrEqual(3);
    expect(totalMaxLength(objectsOfType(plan400, "buffet_counter"))).toBeGreaterThanOrEqual(14.7);
    expect(objectsOfType(plan400, "bar_counter").length).toBeGreaterThanOrEqual(3);
    expect(objectsOfType(plan400, "toilet_unit").length).toBeGreaterThanOrEqual(8);
    expect(objectsOfType(plan400, "generator").length).toBeGreaterThanOrEqual(2);
    expect(totalArea(objectsOfType(plan400, "dance_floor"))).toBeGreaterThanOrEqual(64);
  });

  it("wedding cocktail 250 adds an assumed exit when IBC occupant load needs 3 exits, plus 8x8 dance floor", () => {
    const plan = generateDesignPlan({
      eventType: "wedding",
      guestCount: 250,
      layoutMode: "cocktail",
      room: {
        lengthM: 18,
        widthM: 25,
        ceilingHeightM: 4.5,
        exits: [
          { id: "ex-1", label: "Main entrance (south, 2.0m)", wall: "south", positionM: 12.5, widthM: 2.0 },
          { id: "ex-2", label: "East exit (2.0m)", wall: "east", positionM: 9, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    expect(plan.exits.length).toBeGreaterThanOrEqual(3);
    expect(plan.exits.some((e) => e.source === "assumed")).toBe(true);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(8.0);
    expect(stage.depth).toBeGreaterThanOrEqual(4.5);
    expect(totalArea(objectsOfType(plan, "dance_floor"))).toBeGreaterThanOrEqual(64);
    expect(objectsOfType(plan, "buffet_counter").length).toBeGreaterThanOrEqual(2);
    expect(totalMaxLength(objectsOfType(plan, "buffet_counter"))).toBeGreaterThanOrEqual(9.8);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "photo_booth").length).toBeGreaterThanOrEqual(1);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(250);
  });

  it("open-ground mehndi cocktail 120 has pagoda tent, dance floor, buffet/bar and full capacity", () => {
    const plan = generateDesignPlan({
      eventType: "wedding",
      guestCount: 120,
      layoutMode: "cocktail",
      room: {
        lengthM: 12,
        widthM: 18,
        openSky: true,
        exits: [
          { id: "ex-1", label: "Entry gate", wall: "south", positionM: 9, widthM: 1.5 },
          { id: "ex-2", label: "East gate", wall: "east", positionM: 6, widthM: 1.5 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    expect(plan.room.openSky).toBe(true);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(4.5);
    expect(stage.depth).toBeGreaterThanOrEqual(2.2);
    expect(objectsOfType(plan, "tent").length).toBeGreaterThanOrEqual(1);
    expect(totalArea(objectsOfType(plan, "dance_floor"))).toBeGreaterThanOrEqual(15);
    expect(objectsOfType(plan, "buffet_counter").length).toBeGreaterThanOrEqual(1);
    expect(totalMaxLength(objectsOfType(plan, "buffet_counter"))).toBeGreaterThanOrEqual(4.5);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(1);
    expect(totalMaxLength(objectsOfType(plan, "bar_counter"))).toBeGreaterThanOrEqual(2.2);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(120);
  });

  it("corporate theatre 300 fits 300+ seats, stages 3.5m deep, LED screen, registration and 1.5m aisles", () => {
    const plan = generateDesignPlan({
      eventType: "corporate_conference",
      guestCount: 300,
      layoutMode: "theatre",
      room: {
        lengthM: 16,
        widthM: 23,
        ceilingHeightM: 4.0,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 5, widthM: 1.8 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 18, widthM: 1.8 },
          { id: "ex-3", label: "East", wall: "east", positionM: 8, widthM: 1.2 },
          { id: "ex-4", label: "West", wall: "west", positionM: 8, widthM: 1.2 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(7.0);
    expect(stage.depth).toBeGreaterThanOrEqual(3.5);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(300);
    const led = objectsOfType(plan, "led_wall")[0];
    expect(led.width).toBeGreaterThanOrEqual(5.8);
    expect(objectsOfType(plan, "registration_desk").length).toBeGreaterThanOrEqual(1);
    expect(totalMaxLength(objectsOfType(plan, "registration_desk"))).toBeGreaterThanOrEqual(6.5);
    expect(objectsOfType(plan, "foh_desk").length).toBeGreaterThanOrEqual(1);
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(1.5);
  });

  it("classroom 120 switches to 4-seat tables and fits 30 desks, 120 seats and a projection screen", () => {
    const plan = generateDesignPlan({
      eventType: "corporate_conference",
      guestCount: 120,
      layoutMode: "classroom",
      room: {
        lengthM: 16,
        widthM: 18,
        ceilingHeightM: 3.5,
        exits: [
          { id: "ex-1", label: "Main entrance", wall: "south", positionM: 9, widthM: 1.5 },
          { id: "ex-2", label: "East exit", wall: "east", positionM: 8, widthM: 1.5 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const tables = objectsOfType(plan, "classroom_table");
    expect(tables.length).toBeGreaterThanOrEqual(30);
    expect(tables.every((t) => t.metadata?.seats === 4)).toBe(true);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(120);
    const screen = objectsOfType(plan, "led_wall")[0];
    expect(screen.width).toBeGreaterThanOrEqual(4.6);
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(1.2);
  });

  it("exhibition 1200 fits 70+ booths, registration, first aid, toilets, cafe and 2m aisles", () => {
    const plan = generateDesignPlan({
      eventType: "corporate_conference",
      guestCount: 1000,
      layoutMode: "exhibition",
      room: {
        lengthM: 40,
        widthM: 30,
        ceilingHeightM: 5.0,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 7.5, widthM: 2.0 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 22.5, widthM: 2.0 },
          { id: "ex-3", label: "East", wall: "east", positionM: 20, widthM: 2.0 },
          { id: "ex-4", label: "West", wall: "west", positionM: 20, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const booths = objectsOfType(plan, "exhibition_booth");
    expect(booths.length).toBeGreaterThanOrEqual(70);
    expect(totalArea(booths)).toBeGreaterThanOrEqual(630);
    const reg = objectsOfType(plan, "registration_desk");
    expect(reg.length).toBeGreaterThanOrEqual(1);
    expect(totalMaxLength(reg)).toBeGreaterThanOrEqual(7.0);
    expect(objectsOfType(plan, "first_aid").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "toilet_unit").length).toBeGreaterThanOrEqual(1);
    const buffets = objectsOfType(plan, "buffet_counter");
    expect(buffets.length).toBeGreaterThanOrEqual(1);
    expect(totalArea(buffets)).toBeGreaterThanOrEqual(90);
    expect(objectsOfType(plan, "stage")[0].width).toBeGreaterThanOrEqual(5.8);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(1000);
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(2.0);
  });

  it("job fair 1000 fits 45+ booths, standing capacity, registration, first aid and 2m aisles", () => {
    const plan = generateDesignPlan({
      eventType: "campus_event",
      guestCount: 1000,
      layoutMode: "exhibition",
      room: {
        lengthM: 25,
        widthM: 30,
        ceilingHeightM: 4.0,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 7.5, widthM: 2.0 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 22.5, widthM: 2.0 },
          { id: "ex-3", label: "East", wall: "east", positionM: 12.5, widthM: 2.0 },
          { id: "ex-4", label: "West", wall: "west", positionM: 12.5, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const booths = objectsOfType(plan, "exhibition_booth");
    expect(booths.length).toBeGreaterThanOrEqual(45);
    expect(totalArea(booths)).toBeGreaterThanOrEqual(405);
    expect(objectsOfType(plan, "stage").length).toBe(0);
    expect(objectsOfType(plan, "registration_desk").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "first_aid").length).toBeGreaterThanOrEqual(1);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(1000);
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(2.0);
  });

  it("birthday 60 fits 6+ tables/60 seats with dance floor, buffet and bar", () => {
    const plan = generateDesignPlan({
      eventType: "birthday",
      guestCount: 60,
      layoutMode: "banquet",
      room: {
        lengthM: 12,
        widthM: 15,
        ceilingHeightM: 3.2,
        exits: [
          { id: "ex-1", label: "Main entrance", wall: "south", positionM: 7.5, widthM: 1.5 },
          { id: "ex-2", label: "East exit", wall: "east", positionM: 6, widthM: 1.5 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(2.8);
    expect(stage.depth).toBeGreaterThanOrEqual(2.2);
    expect(objectsOfType(plan, "round_table").length).toBeGreaterThanOrEqual(6);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(60);
    expect(totalArea(objectsOfType(plan, "dance_floor"))).toBeGreaterThanOrEqual(15);
    expect(totalMaxLength(objectsOfType(plan, "buffet_counter"))).toBeGreaterThanOrEqual(4.5);
    expect(totalMaxLength(objectsOfType(plan, "bar_counter"))).toBeGreaterThanOrEqual(1.7);
    expect(objectsOfType(plan, "photo_booth").length).toBeGreaterThanOrEqual(1);
  });

  it("indoor concert 1000 gets a deep high stage, large standing field, FOH compound, LED wall and bars", () => {
    const plan = generateDesignPlan({
      eventType: "concert_festival",
      guestCount: 1000,
      layoutMode: "standing",
      room: {
        lengthM: 25,
        widthM: 40,
        ceilingHeightM: 10.0,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 8, widthM: 2.0 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 20, widthM: 2.0 },
          { id: "ex-3", label: "South C", wall: "south", positionM: 32, widthM: 2.0 },
          { id: "ex-4", label: "East", wall: "east", positionM: 12.5, widthM: 2.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(11.5);
    expect(stage.depth).toBeGreaterThanOrEqual(7.5);
    expect(stage.heightM).toBeGreaterThanOrEqual(1.5);
    const standing = objectsOfType(plan, "standing_area")[0];
    expect(totalArea([standing])).toBeGreaterThanOrEqual(400);
    const foh = objectsOfType(plan, "foh_desk")[0];
    expect(foh.width).toBeGreaterThanOrEqual(5.8);
    expect(foh.depth).toBeGreaterThanOrEqual(4.0);
    expect(objectsOfType(plan, "led_wall")[0].width).toBeGreaterThanOrEqual(7.5);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(2);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(1000);
  });

  it("outdoor festival 5000 gets festival stage, fields, food stalls, bars, 30+ toilets, generators, first aid, green room and tent", () => {
    const plan = generateDesignPlan({
      eventType: "concert_festival",
      guestCount: 5000,
      layoutMode: "standing",
      room: {
        lengthM: 70,
        widthM: 80,
        openSky: true,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 15, widthM: 6.0 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 40, widthM: 6.0 },
          { id: "ex-3", label: "South C", wall: "south", positionM: 65, widthM: 6.0 },
          { id: "ex-4", label: "North A", wall: "north", positionM: 12, widthM: 6.0 },
          { id: "ex-5", label: "North B", wall: "north", positionM: 28, widthM: 6.0 },
          { id: "ex-6", label: "North C", wall: "north", positionM: 52, widthM: 6.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(14.5);
    expect(stage.depth).toBeGreaterThanOrEqual(11.5);
    expect(stage.heightM).toBeGreaterThanOrEqual(1.8);
    expect(totalArea(objectsOfType(plan, "standing_area"))).toBeGreaterThanOrEqual(3000);
    const foh = objectsOfType(plan, "foh_desk")[0];
    expect(foh.width).toBeGreaterThanOrEqual(14.0);
    expect(foh.depth).toBeGreaterThanOrEqual(9.0);
    expect(objectsOfType(plan, "led_wall")[0].width).toBeGreaterThanOrEqual(6.0);
    expect(objectsOfType(plan, "food_stall").length).toBeGreaterThanOrEqual(10);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(4);
    expect(totalMaxLength(objectsOfType(plan, "bar_counter"))).toBeGreaterThanOrEqual(9.76);
    expect(objectsOfType(plan, "toilet_unit").length).toBeGreaterThanOrEqual(30);
    expect(objectsOfType(plan, "generator").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "first_aid").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "green_room").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "tent").length).toBeGreaterThanOrEqual(1);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(5000);
  });

  it("campus fest 1500 gets stage, standing field, food stalls, sponsor booths, bars, generators, first aid and registration", () => {
    const plan = generateDesignPlan({
      eventType: "campus_event",
      guestCount: 1500,
      layoutMode: "standing",
      room: {
        lengthM: 40,
        widthM: 50,
        openSky: true,
        exits: [
          { id: "ex-1", label: "South A", wall: "south", positionM: 12, widthM: 4.0 },
          { id: "ex-2", label: "South B", wall: "south", positionM: 38, widthM: 4.0 },
          { id: "ex-3", label: "East", wall: "east", positionM: 20, widthM: 4.0 },
          { id: "ex-4", label: "West", wall: "west", positionM: 20, widthM: 4.0 },
        ],
      },
    });
    expectValidAndConsistentBom(plan);
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(11.5);
    expect(stage.depth).toBeGreaterThanOrEqual(9.5);
    expect(stage.heightM).toBeGreaterThanOrEqual(1.3);
    expect(totalArea(objectsOfType(plan, "standing_area"))).toBeGreaterThanOrEqual(1200);
    const foh = objectsOfType(plan, "foh_desk")[0];
    expect(foh.width).toBeGreaterThanOrEqual(7.5);
    expect(foh.depth).toBeGreaterThanOrEqual(5.5);
    expect(objectsOfType(plan, "food_stall").length).toBeGreaterThanOrEqual(8);
    expect(objectsOfType(plan, "exhibition_booth").length).toBeGreaterThanOrEqual(10);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "generator").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "first_aid").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "registration_desk").length).toBeGreaterThanOrEqual(1);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(1500);
  });

  it("honours optional mustHaves/services hints for extra zones", () => {
    const plan = generateDesignPlan({
      eventType: "wedding",
      guestCount: 60,
      room: { lengthM: 20, widthM: 18 },
      mustHaves: ["photo booth", "dance floor"],
      services: ["bar counter"],
      venueKind: "banquet hall",
    });
    expectValidAndConsistentBom(plan);
    expect(objectsOfType(plan, "photo_booth").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "dance_floor").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "bar_counter").length).toBeGreaterThanOrEqual(1);
  });
});
