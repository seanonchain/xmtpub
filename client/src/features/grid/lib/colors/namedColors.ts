/**
 * Named color definitions with phase values for shader system
 */

export interface NamedColor {
  name: string;
  phase: number;
}

export const namedColors: NamedColor[] = [
  { name: "Crimson Wave", phase: 0.0 },
  { name: "Ruby Heart", phase: 0.209 },
  { name: "Cherry Blossom", phase: 0.419 },
  { name: "Coral Reef", phase: 0.628 },
  { name: "Sunset Orange", phase: 0.838 },
  { name: "Amber Glow", phase: 1.047 },
  { name: "Golden Hour", phase: 1.257 },
  { name: "Solar Flare", phase: 1.466 },
  { name: "Lime Spark", phase: 1.676 },
  { name: "Spring Green", phase: 1.885 },
  { name: "Emerald Mist", phase: 2.094 },
  { name: "Blue Ocean", phase: 2.304 },
  { name: "Forest Shadow", phase: 2.513 },
  { name: "Mint Fresh", phase: 2.723 },
  { name: "Turquoise Tide", phase: 2.932 },
  { name: "Jade Garden", phase: 3.142 },
  { name: "Ocean Depth", phase: 3.351 },
  { name: "Electric Blue", phase: 3.979 },
  { name: "Azure Sky", phase: 4.189 },
  { name: "Midnight Blue", phase: 4.398 },
  { name: "Stellar Void", phase: 4.608 },
  { name: "Sapphire Deep", phase: 4.817 },
  { name: "Lavender Field", phase: 5.027 },
  { name: "Violet Dusk", phase: 5.236 },
  { name: "Deep Purple", phase: 5.445 },
  { name: "Plum Wine", phase: 5.655 },
  { name: "Magenta Pulse", phase: 5.864 },
  { name: "Rose Quartz", phase: 6.074 },
  { name: "Scarlet Ember", phase: 6.15 },
  { name: "Blood Moon", phase: 6.21 },
  { name: "Fire Opal", phase: 6.28 }
];