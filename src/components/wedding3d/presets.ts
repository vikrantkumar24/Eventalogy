import type { CreatePlanInput } from "./types";

export type EventTypeId =
  | "wedding"
  | "corporate_conference"
  | "birthday"
  | "concert_festival"
  | "campus_event";

export interface EventPreset {
  id: string;
  name: string;
  blurb: string;
  badge: string;
  eventType: EventTypeId;
  input: CreatePlanInput;
}

export const EVENT_TYPE_OPTIONS: Array<{ id: EventTypeId; label: string; hint: string }> = [
  { id: "wedding", label: "Wedding", hint: "Mandap, floral decor, haldi & mehendi" },
  { id: "corporate_conference", label: "Corporate", hint: "Summit stages, LED walls, theatre / classroom" },
  { id: "birthday", label: "Birthday", hint: "Balloon arch, cake pedestal, DJ & cocktails" },
  { id: "concert_festival", label: "Concert", hint: "Open-air festivals, arena gigs, standing floor" },
  { id: "campus_event", label: "Campus", hint: "College fests, convocations, campus expos" },
];

export const EVENT_PRESETS: EventPreset[] = [
  {
    id: "palace",
    name: "Royal Palace Ballroom",
    blurb: "Chandeliers, ivory marble floors and a grand golden mandap.",
    badge: "Indoor · 28 × 18 m · 180 guests",
    eventType: "wedding",
    input: {
      title: "Royal Palace Wedding",
      guestCount: 180,
      widthM: 28,
      lengthM: 18,
      ceilingHeightM: 7.5,
      openSky: false,
      layoutMode: "banquet",
      eventType: "wedding",
    },
  },
  {
    id: "garden",
    name: "Garden Lawn Wedding",
    blurb: "Open-sky lawn with fairy lights, hedges and a floral entrance.",
    badge: "Open sky · 32 × 22 m · 220 guests",
    eventType: "wedding",
    input: {
      title: "Garden Lawn Wedding",
      guestCount: 220,
      widthM: 32,
      lengthM: 22,
      ceilingHeightM: 4.6,
      openSky: true,
      layoutMode: "banquet",
      eventType: "wedding",
    },
  },
  {
    id: "courtyard",
    name: "Intimate Courtyard",
    blurb: "A compact warm courtyard for a close family celebration.",
    badge: "Indoor · 18 × 12 m · 80 guests",
    eventType: "wedding",
    input: {
      title: "Intimate Courtyard Wedding",
      guestCount: 80,
      widthM: 18,
      lengthM: 12,
      ceilingHeightM: 5.5,
      openSky: false,
      layoutMode: "banquet",
      eventType: "wedding",
    },
  },
  {
    id: "corporate_summit",
    name: "Annual Summit Hall",
    blurb: "Theatre seating facing a wide LED stage with truss lighting and podium.",
    badge: "Corporate · 24 × 16 m · 140 guests · Theatre",
    eventType: "corporate_conference",
    input: {
      title: "Annual Corporate Summit",
      guestCount: 140,
      widthM: 24,
      lengthM: 16,
      ceilingHeightM: 6.5,
      openSky: false,
      layoutMode: "theatre",
      eventType: "corporate_conference",
    },
  },
  {
    id: "corporate_launch",
    name: "Product Launch Studio",
    blurb: "Cabaret rounds around a wide LED screen for a launch demo.",
    badge: "Corporate · 24 × 15 m · 96 guests · Cabaret",
    eventType: "corporate_conference",
    input: {
      title: "Product Launch Showcase",
      guestCount: 96,
      widthM: 24,
      lengthM: 15,
      ceilingHeightM: 5.5,
      openSky: false,
      layoutMode: "cabaret",
      eventType: "corporate_conference",
    },
  },
  {
    id: "corporate_workshop",
    name: "Leadership Workshop",
    blurb: "Classroom tables for a focused training day with a stage and podium.",
    badge: "Corporate · 18 × 14 m · 60 guests · Classroom",
    eventType: "corporate_conference",
    input: {
      title: "Leadership Workshop",
      guestCount: 60,
      widthM: 18,
      lengthM: 14,
      ceilingHeightM: 4.8,
      openSky: false,
      layoutMode: "classroom",
      eventType: "corporate_conference",
    },
  },
  {
    id: "birthday_balloon",
    name: "Balloon Party Hall",
    blurb: "Colourful balloon stage, cake pedestal, DJ booth and banquet tables.",
    badge: "Birthday · 18 × 12 m · 48 guests · Banquet",
    eventType: "birthday",
    input: {
      title: "Birthday Balloon Party",
      guestCount: 48,
      widthM: 18,
      lengthM: 12,
      ceilingHeightM: 5.0,
      openSky: false,
      layoutMode: "banquet",
      eventType: "birthday",
    },
  },
  {
    id: "birthday_garden",
    name: "Garden Birthday Lawn",
    blurb: "Open-air lawn with fairy lights, balloons and cabaret tables.",
    badge: "Birthday · 24 × 16 m · 88 guests · Cabaret",
    eventType: "birthday",
    input: {
      title: "Garden Birthday Party",
      guestCount: 88,
      widthM: 24,
      lengthM: 16,
      ceilingHeightM: 4.6,
      openSky: true,
      layoutMode: "cabaret",
      eventType: "birthday",
    },
  },
  {
    id: "birthday_cocktail",
    name: "Neon Cocktail Lounge",
    blurb: "Cocktail highboys, DJ booth and a dance floor for a friends' party.",
    badge: "Birthday · 18 × 12 m · 64 guests · Cocktail",
    eventType: "birthday",
    input: {
      title: "Cocktail Birthday Night",
      guestCount: 64,
      widthM: 18,
      lengthM: 12,
      ceilingHeightM: 5.0,
      openSky: false,
      layoutMode: "cocktail",
      eventType: "birthday",
    },
  },
  {
    id: "concert_festival_open",
    name: "Open-Air Music Festival",
    blurb: "Wide festival stage, line arrays, barricades and a standing crowd floor.",
    badge: "Concert · Open sky · 42 × 28 m · 500 standing",
    eventType: "concert_festival",
    input: {
      title: "Open-Air Music Festival",
      guestCount: 500,
      widthM: 28,
      lengthM: 42,
      ceilingHeightM: 4.6,
      openSky: true,
      layoutMode: "standing",
      eventType: "concert_festival",
    },
  },
  {
    id: "concert_arena",
    name: "Arena Concert Night",
    blurb: "Indoor arena show with LED wall, lighting truss and standing floor.",
    badge: "Concert · Indoor · 32 × 24 m · 320 standing",
    eventType: "concert_festival",
    input: {
      title: "Arena Concert Night",
      guestCount: 320,
      widthM: 32,
      lengthM: 24,
      ceilingHeightM: 9.0,
      openSky: false,
      layoutMode: "standing",
      eventType: "concert_festival",
    },
  },
  {
    id: "concert_campus_gig",
    name: "Campus Auditorium Gig",
    blurb: "Auditorium rows facing a compact stage with speakers and podium.",
    badge: "Concert · Indoor · 22 × 16 m · 180 seats · Theatre",
    eventType: "concert_festival",
    input: {
      title: "Campus Auditorium Gig",
      guestCount: 180,
      widthM: 22,
      lengthM: 16,
      ceilingHeightM: 6.5,
      openSky: false,
      layoutMode: "theatre",
      eventType: "concert_festival",
    },
  },
  {
    id: "campus_fest_grounds",
    name: "Campus Fest Grounds",
    blurb: "Open campus ground with stage, food stalls, banners and standing floor.",
    badge: "Campus · Open sky · 36 × 24 m · 300 standing",
    eventType: "campus_event",
    input: {
      title: "Campus Fest Grounds",
      guestCount: 300,
      widthM: 24,
      lengthM: 36,
      ceilingHeightM: 4.6,
      openSky: true,
      layoutMode: "standing",
      eventType: "campus_event",
    },
  },
  {
    id: "campus_convocation",
    name: "Convocation Hall",
    blurb: "Formal hall with stage, podium, registration desk and theatre seating.",
    badge: "Campus · Indoor · 24 × 18 m · 220 seats · Theatre",
    eventType: "campus_event",
    input: {
      title: "Convocation Hall",
      guestCount: 220,
      widthM: 24,
      lengthM: 18,
      ceilingHeightM: 6.0,
      openSky: false,
      layoutMode: "theatre",
      eventType: "campus_event",
    },
  },
  {
    id: "campus_tech_expo",
    name: "Campus Tech Expo",
    blurb: "Exhibition booths, registration desk and an open visitor circulation area.",
    badge: "Campus · Indoor · 26 × 22 m · 180 visitors · Expo",
    eventType: "campus_event",
    input: {
      title: "Campus Tech Expo",
      guestCount: 180,
      widthM: 26,
      lengthM: 22,
      ceilingHeightM: 5.5,
      openSky: false,
      layoutMode: "exhibition",
      eventType: "campus_event",
    },
  },
  {
    id: "wedding_open_ground_reception",
    name: "Open-Ground Wedding Reception",
    blurb: "German hangar tent, stage and dance floor with banquet rounds, buffet counters, generator and portable restrooms.",
    badge: "Wedding · Open ground · 34 × 24 m · 260 guests · Banquet",
    eventType: "wedding",
    input: {
      title: "Open-Ground Wedding Reception",
      guestCount: 260,
      widthM: 34,
      lengthM: 24,
      ceilingHeightM: 4.6,
      openSky: true,
      layoutMode: "banquet",
      eventType: "wedding",
      venueKind: "open_ground",
      density: "celebration",
    },
  },
  {
    id: "wedding_sangeet_night",
    name: "Sangeet Night",
    blurb: "Cabaret rounds around a central dance floor with DJ booth, truss lighting and a raised stage.",
    badge: "Wedding · Indoor · 22 × 15 m · 160 guests · Cabaret",
    eventType: "wedding",
    input: {
      title: "Sangeet Night",
      guestCount: 160,
      widthM: 22,
      lengthM: 15,
      ceilingHeightM: 6.0,
      openSky: false,
      layoutMode: "cabaret",
      eventType: "wedding",
      venueKind: "indoor",
      density: "celebration",
    },
  },
];

/** Plan detail level used to steer starter plan generation. */
export const DENSITY_OPTIONS = [
  {
    value: "essential",
    label: "Essential",
    hint: "Core layout: stage, seating, aisles, exits, entry and buffets.",
  },
  {
    value: "celebration",
    label: "Celebration",
    hint: "Adds detailed decor, dance floor buffers, bars, green rooms, power and weather backup.",
  },
  {
    value: "corporate",
    label: "Corporate",
    hint: "Adds registration, FOH, AV/truss, charging and speaker zones with wider circulation.",
  },
] as const;

export const VENUE_KIND_OPTIONS = [
  { value: "indoor", label: "Indoor venue", hint: "Banquet hall, hotel, convention centre or auditorium." },
  { value: "open_ground", label: "Open ground / lawn", hint: "Lawn, farm, open ground or terrace." },
] as const;

export interface EventLayoutTemplate {
  id: string;
  name: string;
  blurb: string;
  eventType: EventTypeId;
  layoutMode: string;
  venueKind: "indoor" | "open_ground";
  density: "essential" | "celebration" | "corporate";
  guestCount: number;
  widthM: number;
  lengthM: number;
  ceilingHeightM: number;
  mustHaves: string[];
}

/**
 * Reusable starter templates keyed by event type, venue kind and seating style.
 * Sizes follow common industry planning rules (see docs/STUDIO_PLANNER_RESEARCH.md):
 * - banquet round tables: >= 1.4 m edge-to-edge, main aisles >= 1.5-2.0 m
 * - theatre rows: 0.9-1.0 m row pitch, >= 1.2 m stage-front clearance
 * - open ground: generator >= 6 m from tents, toilets at perimeter
 */
export const EVENT_LAYOUT_TEMPLATES: EventLayoutTemplate[] = [
  {
    id: "tpl-wedding-open-ground-reception",
    name: "Wedding reception — open ground",
    blurb: "Tented reception with stage, dance floor, banquet rounds, buffet, bars, generator and restrooms.",
    eventType: "wedding",
    layoutMode: "banquet",
    venueKind: "open_ground",
    density: "celebration",
    guestCount: 260,
    widthM: 34,
    lengthM: 24,
    ceilingHeightM: 4.6,
    mustHaves: ["Stage & backdrop", "Dance floor", "Seating & tables", "Catering / buffet", "Lighting & truss", "Generator / power", "Restrooms", "Weather backup (tent)"],
  },
  {
    id: "tpl-wedding-sangeet",
    name: "Sangeet / cocktail night",
    blurb: "Cabaret rounds around a dance floor with DJ booth, stage and truss lighting.",
    eventType: "wedding",
    layoutMode: "cabaret",
    venueKind: "indoor",
    density: "celebration",
    guestCount: 160,
    widthM: 22,
    lengthM: 15,
    ceilingHeightM: 6,
    mustHaves: ["Stage & backdrop", "Dance floor", "DJ & sound", "Lighting & truss", "Seating & tables", "Bar"],
  },
  {
    id: "tpl-corporate-conference",
    name: "Corporate conference — theatre",
    blurb: "Theatre rows facing a wide stage with LED wall, podium and FOH desk.",
    eventType: "corporate_conference",
    layoutMode: "theatre",
    venueKind: "indoor",
    density: "corporate",
    guestCount: 180,
    widthM: 26,
    lengthM: 17,
    ceilingHeightM: 6.5,
    mustHaves: ["Stage & backdrop", "LED wall", "Seating & tables", "Sound & DJ", "Lighting & truss", "Registration / invites", "Green rooms"],
  },
  {
    id: "tpl-corporate-exhibition",
    name: "Exhibition / expo",
    blurb: "Booth rows with 3 m aisles, registration desk and open visitor circulation.",
    eventType: "campus_event",
    layoutMode: "exhibition",
    venueKind: "indoor",
    density: "corporate",
    guestCount: 200,
    widthM: 28,
    lengthM: 22,
    ceilingHeightM: 5.5,
    mustHaves: ["Entry gate", "Registration", "Stage & backdrop", "Seating & tables", "Lighting & truss", "Generator / power", "Security"],
  },
  {
    id: "tpl-concert-festival",
    name: "Concert / festival — open ground",
    blurb: "Wide festival stage, line arrays, barricades, FOH desk, toilets, generator and security.",
    eventType: "concert_festival",
    layoutMode: "standing",
    venueKind: "open_ground",
    density: "celebration",
    guestCount: 500,
    widthM: 30,
    lengthM: 42,
    ceilingHeightM: 4.6,
    mustHaves: ["Stage & backdrop", "Lighting & truss", "DJ & sound", "LED wall", "Generator / power", "Restrooms", "Security", "Catering / buffet"],
  },
  {
    id: "tpl-birthday-party",
    name: "Birthday / private party",
    blurb: "Banquet rounds or cocktail highboys with cake table, DJ booth and balloon decor.",
    eventType: "birthday",
    layoutMode: "banquet",
    venueKind: "indoor",
    density: "celebration",
    guestCount: 60,
    widthM: 18,
    lengthM: 12,
    ceilingHeightM: 5,
    mustHaves: ["Entry gate", "Floral decor", "Dance floor", "DJ & sound", "Catering / buffet", "Photo booth"],
  },
  {
    id: "tpl-campus-convocation",
    name: "Campus convocation",
    blurb: "Formal hall with stage, podium, registration and theatre seating for guests.",
    eventType: "campus_event",
    layoutMode: "theatre",
    venueKind: "indoor",
    density: "corporate",
    guestCount: 220,
    widthM: 24,
    lengthM: 18,
    ceilingHeightM: 6,
    mustHaves: ["Stage & backdrop", "Seating & tables", "Sound & DJ", "Registration / invites", "Lighting & truss"],
  },
  {
    id: "tpl-banquet-classic",
    name: "Banquet layout",
    blurb: "Round tables of 8–10 with a main aisle and dance floor.",
    eventType: "wedding",
    layoutMode: "banquet",
    venueKind: "indoor",
    density: "essential",
    guestCount: 180,
    widthM: 28,
    lengthM: 18,
    ceilingHeightM: 6,
    mustHaves: ["Stage & backdrop", "Seating & tables", "Catering / buffet", "Dance floor"],
  },
  {
    id: "tpl-theatre-standard",
    name: "Theatre layout",
    blurb: "Chair rows facing the stage with a 1.2 m stage-front clearance.",
    eventType: "corporate_conference",
    layoutMode: "theatre",
    venueKind: "indoor",
    density: "corporate",
    guestCount: 140,
    widthM: 24,
    lengthM: 16,
    ceilingHeightM: 6,
    mustHaves: ["Stage & backdrop", "Seating & tables", "Sound & DJ", "LED wall"],
  },
  {
    id: "tpl-cocktail-standing",
    name: "Cocktail / standing layout",
    blurb: "Highboys and cocktail tables with a bar, dance floor and open circulation.",
    eventType: "birthday",
    layoutMode: "cocktail",
    venueKind: "indoor",
    density: "celebration",
    guestCount: 90,
    widthM: 20,
    lengthM: 14,
    ceilingHeightM: 5.5,
    mustHaves: ["Seating & tables", "DJ & sound", "Bar", "Dance floor", "Lighting & truss"],
  },
  {
    id: "tpl-classroom-training",
    name: "Classroom training layout",
    blurb: "Long tables with 2–3 seats per table and clear side aisles.",
    eventType: "corporate_conference",
    layoutMode: "classroom",
    venueKind: "indoor",
    density: "corporate",
    guestCount: 60,
    widthM: 18,
    lengthM: 14,
    ceilingHeightM: 4.8,
    mustHaves: ["Stage & backdrop", "Seating & tables", "Sound & DJ", "Generator / power"],
  },
];

export function layoutTemplatesFor(
  eventType?: string,
  venueKind?: string
): EventLayoutTemplate[] {
  return EVENT_LAYOUT_TEMPLATES.filter(
    (tpl) =>
      (!eventType || tpl.eventType === eventType) &&
      (!venueKind || tpl.venueKind === venueKind)
  );
}

/** Backwards-compatible alias for the wedding-only presets. */
export const WEDDING_PRESETS = EVENT_PRESETS.filter((p) => p.eventType === "wedding");

export const LAYOUT_OPTIONS = [
  { value: "banquet", label: "Banquet — round tables of 8" },
  { value: "cabaret", label: "Cabaret — round tables of 6" },
  { value: "cocktail", label: "Cocktail — standing highboys" },
  { value: "theatre", label: "Theatre — chair rows facing the stage" },
  { value: "classroom", label: "Classroom — long tables with 2 seats" },
  { value: "standing", label: "Standing — general admission floor" },
  { value: "exhibition", label: "Exhibition — booths and visitor aisles" },
];
