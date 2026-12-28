import type { CatalogEquipmentItem, Layer, LibraryItem } from "./types";

export const LIBRARY_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "all", label: "All" },
  { id: "Structure", label: "Structure" },
  { id: "Seating", label: "Seating" },
  { id: "Catering", label: "Catering" },
  { id: "Production", label: "Production" },
  { id: "Decor", label: "Decor" },
  { id: "Catalog", label: "Catalog" },
];

/**
 * Built-in parametric wedding pieces. Everything here is freeform (no
 * equipmentId), so placing it never creates a billable BOM line. Verified
 * catalog equipment is appended separately from /api/design/equipment.
 */
export const BUILTIN_LIBRARY: LibraryItem[] = [
  {
    id: "mandap",
    name: "Mandap Canopy",
    category: "Structure",
    type: "mandap",
    layer: "stage",
    shape: "rect",
    width: 5.2,
    depth: 3.8,
    height: 4.2,
    description: "Four-pillar golden mandap with drapes, marigold garlands and twin seats.",
    tags: ["mandap", "canopy", "altar", "stage"],
    keywords: ["mandap", "canopy", "altar", "wedding stage"],
    color: "#e6b84f",
  },
  {
    id: "floral_arch",
    name: "Floral Entrance Arch",
    category: "Structure",
    type: "floral_arch",
    layer: "decor",
    shape: "rect",
    width: 4.2,
    depth: 1.0,
    height: 3.4,
    description: "Blush and ivory floral arch on a gold frame.",
    tags: ["arch", "floral", "entrance", "gate"],
    keywords: ["floral arch", "flower arch", "arch", "entrance arch", "gate"],
    color: "#f2a8b5",
  },
  {
    id: "stage_extension",
    name: "Stage Platform 4×3m",
    category: "Structure",
    type: "stage_extension",
    layer: "stage",
    shape: "rect",
    width: 4,
    depth: 3,
    height: 0.6,
    description: "Low rosewood and marble stage riser with steps and gold edge.",
    tags: ["stage", "platform", "dais", "riser"],
    keywords: ["stage", "platform", "dais", "riser", "stage block"],
    color: "#8a5a3c",
  },
  {
    id: "led_wall",
    name: "LED Backdrop Wall",
    category: "Structure",
    type: "led_wall",
    layer: "equipment",
    shape: "rect",
    width: 4.0,
    depth: 0.55,
    height: 2.8,
    description: "Glowing LED video wall with a warm floral-gold display.",
    tags: ["led", "screen", "backdrop", "video wall"],
    keywords: ["led", "led wall", "screen", "video wall", "backdrop"],
    color: "#2a1c34",
  },
  {
    id: "dance_floor",
    name: "Dance Floor 5×5m",
    category: "Structure",
    type: "dance_floor",
    layer: "decor",
    shape: "rect",
    width: 5,
    depth: 5,
    height: 0.08,
    description: "Glossy ivory-and-gold dance floor with a soft glow edge.",
    tags: ["dance", "floor", "stage", "sangeet"],
    keywords: ["dance floor", "dancefloor", "dance", "floor"],
    color: "#f3e1b5",
  },
  {
    id: "round_table",
    name: "Round Table (8 seats)",
    category: "Seating",
    type: "round_table",
    layer: "seating",
    shape: "circle",
    width: 1.8,
    depth: 1.8,
    height: 0.75,
    description: "Banquet round table with linen, place settings, flowers and 8 chairs.",
    tags: ["table", "round table", "banquet", "seating"],
    keywords: ["round table", "table", "round tables", "banquet table"],
    metadata: { seats: 8 },
    color: "#f4ead8",
  },
  {
    id: "cabaret_table",
    name: "Cabaret Table (6 seats)",
    category: "Seating",
    type: "cabaret_table",
    layer: "seating",
    shape: "circle",
    width: 1.5,
    depth: 1.5,
    height: 0.75,
    description: "Smaller 1.5m table with six chairs and a floral centrepiece.",
    tags: ["cabaret", "table", "seating"],
    keywords: ["cabaret table", "cabaret", "small table"],
    metadata: { seats: 6 },
    color: "#f4ead8",
  },
  {
    id: "cocktail_table",
    name: "Cocktail Highboy",
    category: "Seating",
    type: "cocktail_table",
    layer: "seating",
    shape: "circle",
    width: 0.8,
    depth: 0.8,
    height: 1.05,
    description: "Standing cocktail table with linen, glasses and a small floral top.",
    tags: ["cocktail", "highboy", "standing", "table"],
    keywords: ["cocktail table", "cocktail highboy", "highboy", "cocktail", "standing table"],
    metadata: { seats: 4 },
    color: "#efe3ce",
  },
  {
    id: "sofa_lounge",
    name: "Lounge Sofa",
    category: "Seating",
    type: "sofa_lounge",
    layer: "seating",
    shape: "rect",
    width: 2.2,
    depth: 0.95,
    height: 0.85,
    description: "Ivory velvet sofa with gold frame for guest lounges.",
    tags: ["sofa", "lounge", "couch", "seating"],
    keywords: ["sofa", "lounge sofa", "couch", "settee"],
    metadata: { seats: 3 },
    color: "#eadfce",
  },
  {
    id: "chair_row",
    name: "Chair Row (4 seats)",
    category: "Seating",
    type: "chair_row",
    layer: "seating",
    shape: "rect",
    width: 2.2,
    depth: 0.55,
    height: 0.92,
    description: "Four gold chiavari chairs in a neat theatre row.",
    tags: ["chair", "chair row", "seats", "theatre"],
    keywords: ["chair", "chairs", "chair row", "seating row"],
    metadata: { seats: 4 },
    color: "#ddb85d",
  },
  {
    id: "buffet_counter",
    name: "Buffet Counter",
    category: "Catering",
    type: "buffet_counter",
    layer: "catering",
    shape: "rect",
    width: 2.4,
    depth: 0.95,
    height: 1.1,
    description: "Carved buffet counter with chafing dishes, lamps and florals.",
    tags: ["buffet", "food", "catering", "counter"],
    keywords: ["buffet", "buffet counter", "food counter", "catering counter", "food"],
    color: "#c99b56",
  },
  {
    id: "bar_counter",
    name: "Bar Counter",
    category: "Catering",
    type: "bar_counter",
    layer: "catering",
    shape: "rect",
    width: 2.6,
    depth: 0.95,
    height: 1.15,
    description: "Back-lit bar counter with bottle display and glassware.",
    tags: ["bar", "drinks", "counter", "beverage"],
    keywords: ["bar", "bar counter", "drinks counter", "beverage", "mocktail counter"],
    color: "#9b653c",
  },
  {
    id: "cake_table",
    name: "Cake Table",
    category: "Catering",
    type: "cake_table",
    layer: "catering",
    shape: "rect",
    width: 1.6,
    depth: 0.8,
    height: 0.95,
    description: "Draped cake table with a three-tier wedding cake.",
    tags: ["cake", "dessert", "table"],
    keywords: ["cake table", "cake", "dessert table"],
    color: "#f7eee2",
  },
  {
    id: "gift_table",
    name: "Gift Table",
    category: "Decor",
    type: "gift_table",
    layer: "decor",
    shape: "rect",
    width: 1.6,
    depth: 0.8,
    height: 0.95,
    description: "Elegant gift table with wrapped boxes and a floral garland.",
    tags: ["gift", "presents", "table"],
    keywords: ["gift table", "gifts", "gift", "presents"],
    color: "#e9d6b8",
  },
  {
    id: "dj_booth",
    name: "DJ Booth",
    category: "Production",
    type: "dj_booth",
    layer: "foh",
    shape: "rect",
    width: 3.0,
    depth: 1.2,
    height: 1.35,
    description: "DJ console with decks, laptop, speaker tops and an LED front.",
    tags: ["dj", "booth", "music", "sound"],
    keywords: ["dj", "dj booth", "music console", "console"],
    color: "#201d24",
  },
  {
    id: "speaker_stack",
    name: "Speaker Stack",
    category: "Production",
    type: "speaker_stack",
    layer: "equipment",
    shape: "rect",
    width: 0.75,
    depth: 0.75,
    height: 2.2,
    description: "Line-array style speaker stack with tripod stand.",
    tags: ["speaker", "sound", "audio", "pa"],
    keywords: ["speaker", "speakers", "speaker stack", "sound", "audio", "pa"],
    color: "#1c1b1f",
  },
  {
    id: "par_light",
    name: "Uplight / Par Light",
    category: "Production",
    type: "par_light",
    layer: "equipment",
    shape: "rect",
    width: 0.45,
    depth: 0.45,
    height: 1.25,
    description: "Warm LED par can on a floor stand with a soft light beam.",
    tags: ["light", "par", "uplight", "lamp"],
    keywords: ["par light", "uplight", "light", "lights", "lamp", "par can"],
    color: "#28232a",
  },
  {
    id: "lighting_truss",
    name: "Lighting Truss Tower",
    category: "Production",
    type: "lighting_truss",
    layer: "rigging",
    shape: "rect",
    width: 0.8,
    depth: 0.8,
    height: 3.6,
    description: "Aluminium truss tower with stage wash lights.",
    tags: ["truss", "rigging", "lights", "tower"],
    keywords: ["truss", "lighting truss", "truss tower", "rigging"],
    color: "#b9bcc2",
  },
  {
    id: "photo_booth",
    name: "Photo Booth Frame",
    category: "Decor",
    type: "photo_booth",
    layer: "decor",
    shape: "rect",
    width: 2.2,
    depth: 1.0,
    height: 2.6,
    description: "Gold floral photo frame with a ring light and props.",
    tags: ["photo", "booth", "camera", "selfie"],
    keywords: ["photo booth", "photobooth", "photo frame", "selfie booth"],
    color: "#e6c77a",
  },
  {
    id: "welcome_sign",
    name: "Welcome Sign",
    category: "Decor",
    type: "welcome_sign",
    layer: "decor",
    shape: "rect",
    width: 1.0,
    depth: 0.5,
    height: 1.75,
    description: "Gold easel welcome board with florals.",
    tags: ["welcome", "sign", "board", "easel"],
    keywords: ["welcome sign", "welcome board", "sign board", "sign", "easel"],
    color: "#e9d7ac",
  },
  {
    id: "flower_pillar",
    name: "Flower Pillar",
    category: "Decor",
    type: "flower_pillar",
    layer: "decor",
    shape: "circle",
    width: 0.6,
    depth: 0.6,
    height: 1.8,
    description: "Tall gold stand overflowing with fresh blush blooms.",
    tags: ["flowers", "pillar", "stand", "floral"],
    keywords: ["flower pillar", "flower stand", "floral pillar", "flowers", "pillar"],
    color: "#f0a6b2",
  },
  {
    id: "palm_planter",
    name: "Palm Planter",
    category: "Decor",
    type: "palm_planter",
    layer: "decor",
    shape: "circle",
    width: 0.8,
    depth: 0.8,
    height: 2.2,
    description: "Potted areca palm in a brass planter.",
    tags: ["palm", "plant", "planter", "green"],
    keywords: ["palm planter", "palm", "plant", "planter", "plant pot"],
    color: "#5d8b4e",
  },
  {
    id: "baraat_gate",
    name: "Baraat Welcome Gate",
    category: "Structure",
    type: "baraat_gate",
    layer: "decor",
    shape: "rect",
    width: 5.0,
    depth: 1.2,
    height: 3.8,
    description: "Grand double-pillar golden gate with marigold garlands, floral crowns and drapes.",
    tags: ["baraat", "gate", "welcome gate", "entry", "entrance"],
    keywords: ["baraat gate", "baraat", "welcome gate", "entry gate", "main gate"],
    color: "#e6b84f",
  },
  {
    id: "mehendi_swing",
    name: "Mehendi Swing",
    category: "Decor",
    type: "mehendi_swing",
    layer: "decor",
    shape: "rect",
    width: 2.6,
    depth: 1.4,
    height: 2.8,
    description: "Golden jhula with a cushioned seat, floral canopy and marigold strings.",
    tags: ["mehendi", "swing", "jhula", "seat"],
    keywords: ["mehendi swing", "mehendi", "swing", "jhula"],
    color: "#f4c63d",
  },
  {
    id: "haldi_backdrop",
    name: "Haldi Marigold Backdrop",
    category: "Decor",
    type: "haldi_backdrop",
    layer: "decor",
    shape: "rect",
    width: 3.4,
    depth: 0.8,
    height: 2.8,
    description: "Sunny yellow and orange drapes with marigold curtains, brass pots and mango leaves.",
    tags: ["haldi", "marigold", "backdrop", "yellow"],
    keywords: ["haldi backdrop", "haldi", "marigold backdrop", "haldi set"],
    color: "#f29a1f",
  },
  {
    id: "live_counter",
    name: "Live Counter",
    category: "Catering",
    type: "live_counter",
    layer: "catering",
    shape: "rect",
    width: 2.4,
    depth: 0.95,
    height: 1.15,
    description: "Live food station with warm back-lit panels, pans, glass guard and hanging sign.",
    tags: ["live", "counter", "chaat", "station", "food"],
    keywords: ["live counter", "live station", "chaat counter", "food stall", "live food"],
    color: "#b7791f",
  },
  {
    id: "podium",
    name: "Podium & Mic",
    category: "Structure",
    type: "podium",
    layer: "stage",
    shape: "rect",
    width: 1.2,
    depth: 0.8,
    height: 1.15,
    description: "Walnut and gold conference lectern with gooseneck microphone.",
    tags: ["podium", "lectern", "mic", "speaker", "corporate"],
    keywords: ["podium", "lectern", "mic stand", "speaker podium", "conference podium"],
    color: "#8a5a2b",
  },
  {
    id: "balloon_arch",
    name: "Balloon Arch",
    category: "Decor",
    type: "balloon_arch",
    layer: "decor",
    shape: "rect",
    width: 4.2,
    depth: 1.0,
    height: 3.2,
    description: "Colourful balloon arch with gold frame for birthdays and celebrations.",
    tags: ["balloon", "arch", "birthday", "party"],
    keywords: ["balloon arch", "balloons", "balloon", "birthday arch"],
    color: "#ff8fab",
  },
];

/** Normalize an equipment category/name to a parametric 3D builder type. */
export function builderTypeForEquipment(category: string, name: string): string {
  const hay = `${category} ${name}`.toLowerCase();
  if (hay.includes("cocktail")) return "cocktail_table";
  if (hay.includes("cabaret")) return "cabaret_table";
  if (hay.includes("round_table") || hay.includes("round table") || hay.includes("banquet table")) return "round_table";
  if (hay.includes("classroom_table") || hay.includes("classroom table")) return "classroom_table";
  if (hay.includes("chair_row") || hay.includes("chair row")) return "chair_row";
  if (hay.includes("foh")) return "foh_desk";
  if (hay.includes("stage") || hay.includes("deck") || hay.includes("riser")) return "stage_extension";
  if (hay.includes("speaker") || hay.includes("subwoofer") || hay.includes("line array")) return "speaker_stack";
  if (hay.includes("truss")) return "lighting_truss";
  if (hay.includes("par") || hay.includes("uplight") || hay.includes("wash")) return "par_light";
  if (hay.includes("led") || hay.includes("screen")) return "led_wall";
  if (hay.includes("mandap")) return "mandap";
  if (hay.includes("chair")) return "chair_row";
  if (hay.includes("table")) return "round_table";
  if (hay.includes("sofa")) return "sofa_lounge";
  if (hay.includes("bar")) return "bar_counter";
  if (hay.includes("buffet") || hay.includes("catering")) return "buffet_counter";
  return "generic";
}

const LAYER_FALLBACK: Record<string, Layer> = {
  stage: "stage",
  seating: "seating",
  foh: "foh",
  circulation: "circulation",
  decor: "decor",
  catering: "catering",
  equipment: "equipment",
  power: "power",
  rigging: "rigging",
  annotation: "annotation",
};

export function catalogToLibraryItems(items: CatalogEquipmentItem[]): LibraryItem[] {
  const out: LibraryItem[] = [];
  const seen = new Set<string>();
  for (const raw of items || []) {
    const id = String(raw?.equipmentId || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = String(raw.name || raw.category || "Catalog item");
    const category = String(raw.category || "equipment");
    const type = builderTypeForEquipment(category, name);
    const circle =
      type === "round_table" || type === "cabaret_table" || type === "cocktail_table";
    const width = Number(raw.footprintWidthM);
    const depth = Number(raw.footprintDepthM);
    const height = Number(raw.heightM);
    const layerKey = String(raw.layer || "equipment");
    out.push({
      id: `catalog:${id}`,
      name,
      category: "Catalog",
      type,
      layer: LAYER_FALLBACK[layerKey] || "equipment",
      shape: circle ? "circle" : "rect",
      width: Number.isFinite(width) && width > 0 ? width : 1,
      depth: Number.isFinite(depth) && depth > 0 ? depth : 1,
      height: Number.isFinite(height) && height > 0 ? height : 1,
      description: `Verified catalog equipment${raw.categoryLabel ? ` · ${raw.categoryLabel}` : ""}. Linked to the priced BOM.`,
      equipmentId: id,
      tags: [raw.category, raw.categoryLabel, ...(raw.tags || [])].filter(Boolean).map(String),
      keywords: [name, category, raw.categoryLabel, ...(raw.tags || [])].filter(Boolean).map((v) => String(v).toLowerCase()),
      metadata:
        type === "round_table"
          ? { seats: 8 }
          : type === "cabaret_table"
            ? { seats: 6 }
            : type === "cocktail_table"
              ? { seats: 4 }
              : undefined,
      color: "#cfc4b2",
    });
  }
  return out;
}

export function searchLibrary(items: LibraryItem[], query: string): LibraryItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const hay = [item.name, item.type, item.category, item.description || "", ...(item.tags || []), ...(item.keywords || [])]
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => hay.includes(token));
  });
}

export function libraryItemToAddObject(item: LibraryItem, x: number, y: number) {
  return {
    type: item.type,
    label: item.name,
    layer: item.layer,
    shape: item.shape,
    x,
    y,
    width: item.width,
    depth: item.depth,
    heightM: item.height,
    ...(item.metadata ? { metadata: item.metadata } : {}),
    ...(item.equipmentId ? { equipmentId: item.equipmentId } : {}),
  };
}
