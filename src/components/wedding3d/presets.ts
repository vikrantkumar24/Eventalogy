import type { CreatePlanInput } from "./types";

export interface WeddingPreset {
  id: string;
  name: string;
  blurb: string;
  badge: string;
  input: CreatePlanInput;
}

export const WEDDING_PRESETS: WeddingPreset[] = [
  {
    id: "palace",
    name: "Royal Palace Ballroom",
    blurb: "Chandeliers, ivory marble floors and a grand golden mandap.",
    badge: "Indoor · 28 × 18 m · 180 guests",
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
];

export const LAYOUT_OPTIONS = [
  { value: "banquet", label: "Banquet — round tables of 8" },
  { value: "cabaret", label: "Cabaret — round tables of 6" },
  { value: "cocktail", label: "Cocktail — standing highboys" },
  { value: "theatre", label: "Theatre — chair rows facing the stage" },
  { value: "classroom", label: "Classroom — long tables with 2 seats" },
];
