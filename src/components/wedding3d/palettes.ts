export type DesignPaletteId =
  | "royal_gold"
  | "pastel_blush"
  | "emerald_gold"
  | "midnight_modern"
  | "sunset_tropical"
  | "minimal_white";

export const DEFAULT_PALETTE_ID: DesignPaletteId = "royal_gold";

export interface PaletteColors {
  gold: number;
  goldBright: number;
  goldSoft: number;
  ivory: number;
  ivoryFabric: number;
  blushFabric: number;
  roseFabric: number;
  maroonFabric: number;
  redCarpet: number;
  foliage: number;
  foliageLight: number;
  hedge: number;
  leafDeep: number;
  plaster: number;
  plasterDark: number;
  marble: number;
}

export interface DesignPalette {
  id: DesignPaletteId;
  label: string;
  description: string;
  swatch: [string, string, string];
  keywords: string[];
  colors: PaletteColors;
}

export const PALETTES: DesignPalette[] = [
  {
    id: "royal_gold",
    label: "Royal Gold & Ivory",
    description: "Warm gold, ivory and classic maroon — the original Eventalogy look.",
    swatch: ["#c9993f", "#f3e8d4", "#6e2437"],
    keywords: ["royal gold", "royal", "gold and ivory", "gold ivory", "classic gold"],
    colors: {
      gold: 0xc9993f,
      goldBright: 0xf1d184,
      goldSoft: 0xd7b56c,
      ivory: 0xf3e8d4,
      ivoryFabric: 0xf4ead8,
      blushFabric: 0xe6b4bd,
      roseFabric: 0xc86a7c,
      maroonFabric: 0x6e2437,
      redCarpet: 0xffffff,
      foliage: 0x3f6b45,
      foliageLight: 0x6d9b5f,
      hedge: 0x3e6b43,
      leafDeep: 0x35573a,
      plaster: 0xeadfcd,
      plasterDark: 0xd8c6ab,
      marble: 0xffffff,
    },
  },
  {
    id: "pastel_blush",
    label: "Pastel Blush",
    description: "Soft rose-gold, blush pinks and airy cream tones.",
    swatch: ["#d9ad8f", "#f2c3ce", "#fbf3f0"],
    keywords: ["pastel blush", "pastel", "blush", "soft pink", "rose gold", "pink"],
    colors: {
      gold: 0xd9ad8f,
      goldBright: 0xf6d6cc,
      goldSoft: 0xe8c2b8,
      ivory: 0xfbf3f0,
      ivoryFabric: 0xf8eceb,
      blushFabric: 0xf2c3ce,
      roseFabric: 0xd98ea0,
      maroonFabric: 0x9a5266,
      redCarpet: 0xffdbe2,
      foliage: 0x5f8063,
      foliageLight: 0x86a488,
      hedge: 0x5a7a60,
      leafDeep: 0x48684f,
      plaster: 0xf3e6e2,
      plasterDark: 0xe7d1ca,
      marble: 0xfff8f7,
    },
  },
  {
    id: "emerald_gold",
    label: "Emerald & Gold",
    description: "Deep emerald greenery paired with rich antique gold.",
    swatch: ["#be9b3f", "#1e5a46", "#f4f1e4"],
    keywords: ["emerald gold", "emerald", "green and gold", "green gold", "forest"],
    colors: {
      gold: 0xbe9b3f,
      goldBright: 0xeed17a,
      goldSoft: 0xcbb168,
      ivory: 0xf4f1e4,
      ivoryFabric: 0xf0ebd9,
      blushFabric: 0xd7e0cf,
      roseFabric: 0x9fbfa3,
      maroonFabric: 0x1e5a46,
      redCarpet: 0xbfe0d1,
      foliage: 0x2c5f46,
      foliageLight: 0x4f8363,
      hedge: 0x28573f,
      leafDeep: 0x214b37,
      plaster: 0xdbe4d8,
      plasterDark: 0xbccfc0,
      marble: 0xf5faf6,
    },
  },
  {
    id: "midnight_modern",
    label: "Midnight Modern",
    description: "Cool navy, slate and brushed silver for evening receptions.",
    swatch: ["#8f9bb0", "#1b2a44", "#e3e8f1"],
    keywords: ["midnight modern", "midnight", "modern", "navy", "blue", "slate"],
    colors: {
      gold: 0x8f9bb0,
      goldBright: 0xd9e3f5,
      goldSoft: 0x71809a,
      ivory: 0xe3e8f1,
      ivoryFabric: 0xd7dfec,
      blushFabric: 0x8f9ec0,
      roseFabric: 0x6c7ea5,
      maroonFabric: 0x1b2a44,
      redCarpet: 0x8a95b8,
      foliage: 0x2f4558,
      foliageLight: 0x4b657d,
      hedge: 0x2a3d4e,
      leafDeep: 0x243646,
      plaster: 0xc4ccd9,
      plasterDark: 0x9faabc,
      marble: 0xe8eef7,
    },
  },
  {
    id: "sunset_tropical",
    label: "Sunset / Tropical",
    description: "Warm terracotta, mango orange and lush tropical green.",
    swatch: ["#d88c42", "#ef6d57", "#2f7a50"],
    keywords: ["sunset tropical", "sunset", "tropical", "terracotta", "orange", "mango"],
    colors: {
      gold: 0xd88c42,
      goldBright: 0xffc078,
      goldSoft: 0xe4a257,
      ivory: 0xfff1dc,
      ivoryFabric: 0xffe8cf,
      blushFabric: 0xffb18c,
      roseFabric: 0xef6d57,
      maroonFabric: 0x8a2d3a,
      redCarpet: 0xffd0b0,
      foliage: 0x2f7a50,
      foliageLight: 0x5da56f,
      hedge: 0x2b7049,
      leafDeep: 0x265f3f,
      plaster: 0xf3dcc4,
      plasterDark: 0xe5bf9f,
      marble: 0xfff4e6,
    },
  },
  {
    id: "minimal_white",
    label: "Minimal White",
    description: "Clean ivory, soft grey and barely-there neutral accents.",
    swatch: ["#c9c3b8", "#ffffff", "#dedace"],
    keywords: ["minimal white", "minimal", "white", "neutral", "monochrome"],
    colors: {
      gold: 0xc9c3b8,
      goldBright: 0xf7f3ec,
      goldSoft: 0xdedace,
      ivory: 0xffffff,
      ivoryFabric: 0xfaf9f6,
      blushFabric: 0xf1eee9,
      roseFabric: 0xe2dcd4,
      maroonFabric: 0x8e8780,
      redCarpet: 0xf4f2ee,
      foliage: 0x5b7a62,
      foliageLight: 0x82a087,
      hedge: 0x667f6b,
      leafDeep: 0x4f6657,
      plaster: 0xf7f5f1,
      plasterDark: 0xe8e4dd,
      marble: 0xffffff,
    },
  },
];

export function getPalette(id?: string | null): DesignPalette {
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

export function isPaletteId(id: unknown): id is DesignPaletteId {
  return typeof id === "string" && PALETTES.some((p) => p.id === id);
}

export function matchPaletteInText(text: string): DesignPalette | null {
  const lower = text.toLowerCase();
  // Prefer the longest matching keyword so "pastel blush" beats "blush".
  let best: { palette: DesignPalette; score: number } | null = null;
  for (const palette of PALETTES) {
    for (const key of [...palette.keywords, palette.label.toLowerCase()]) {
      if (lower.includes(key) && (!best || key.length > best.score)) {
        best = { palette, score: key.length };
      }
    }
  }
  return best?.palette || null;
}
