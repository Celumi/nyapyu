import type { PaletteId } from "../config";

export interface AppTheme {
  accent: string;
  accentSoft: string;
  accentWarm: string;
  text: string;
  muted: string;
  dim: string;
  border: string;
  selectedBg: string;
  selectedText: string;
  hoverBg: string;
  hoverText: string;
  success: string;
  warning: string;
  error: string;
  link: string;
  mark: string[];
}

export interface Palette {
  id: PaletteId;
  label: string;
  description: string;
}

export const PALETTES: Palette[] = [
  { id: "violet", label: "Violet", description: "Nyapyu's default plum and lilac" },
  { id: "sakura", label: "Sakura", description: "Rose, cream and soft ink" },
  { id: "mint", label: "Mint", description: "Cool jade on deep green-black" },
  { id: "amber", label: "Amber", description: "Warm gold on brown-black" },
];

const BASE: Record<PaletteId, AppTheme> = {
  violet: {
    accent: "#c9a7ff",
    accentSoft: "#a98be0",
    accentWarm: "#f0a6bf",
    text: "#e9e3f3",
    muted: "#948ba3",
    dim: "#6b6278",
    border: "#3a3247",
    selectedBg: "#2e2542",
    selectedText: "#fff7ff",
    hoverBg: "#261f33",
    hoverText: "#f3edff",
    success: "#7fd6b0",
    warning: "#e8c47c",
    error: "#f08a8a",
    link: "#9fc7ff",
    mark: ["#f4ecff", "#ddc8ff", "#c9a7ff", "#b48eea", "#9d76d6", "#8963bd"],
  },
  sakura: {
    accent: "#f0a6bf",
    accentSoft: "#cf88a3",
    accentWarm: "#ffd0dd",
    text: "#f6eaf0",
    muted: "#ad93a0",
    dim: "#7c6470",
    border: "#49343f",
    selectedBg: "#422936",
    selectedText: "#fff8fb",
    hoverBg: "#33222b",
    hoverText: "#fff3f7",
    success: "#8bd8b3",
    warning: "#e9c985",
    error: "#f28f8f",
    link: "#a9d3ff",
    mark: ["#fff7fb", "#ffe2ec", "#ffc4d8", "#f0a6bf", "#d786a4", "#b36d8a"],
  },
  mint: {
    accent: "#8fe3c0",
    accentSoft: "#71bfa3",
    accentWarm: "#c8f0e0",
    text: "#e8f4ee",
    muted: "#8fa89e",
    dim: "#627a70",
    border: "#2f473d",
    selectedBg: "#1e3a31",
    selectedText: "#f3fff9",
    hoverBg: "#192f28",
    hoverText: "#eafff5",
    success: "#8fe3c0",
    warning: "#e4cc8c",
    error: "#f09595",
    link: "#a9d8ff",
    mark: ["#f1fff9", "#d9f7eb", "#bff0dc", "#8fe3c0", "#6cbea2", "#4f9b82"],
  },
  amber: {
    accent: "#f0c987",
    accentSoft: "#c7a466",
    accentWarm: "#ffdca9",
    text: "#f5eedf",
    muted: "#ab9b82",
    dim: "#796b57",
    border: "#493f2f",
    selectedBg: "#3d3122",
    selectedText: "#fffaf0",
    hoverBg: "#2f271b",
    hoverText: "#fff5e3",
    success: "#9ed7a9",
    warning: "#f0c987",
    error: "#f19a8f",
    link: "#a9d8ff",
    mark: ["#fffdf6", "#fff2d9", "#ffe4b8", "#f0c987", "#ce9f5e", "#a67b43"],
  },
};

export const theme: AppTheme = { ...BASE.violet, mark: [...BASE.violet.mark] };

function rgb(hex: string): [number, number, number] {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

function hex(values: [number, number, number]): string {
  return `#${values.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;
}

export function mixColor(from: string, to: string, amount: number): string {
  const a = rgb(from);
  const b = rgb(to);
  return hex([a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount]);
}

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function luminance(color: string): number {
  const [r, g, b] = rgb(color);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** Pick the text color with the strongest contrast against a selection color. */
export function readableOn(background: string, candidates = ["#1a1424", "#fff7ff"]): string {
  return candidates.reduce((best, color) => (contrastRatio(background, color) > contrastRatio(background, best) ? color : best), candidates[0]);
}

export function buildTheme(palette: PaletteId, customAccent: string | null = null): AppTheme {
  const base = BASE[palette] ?? BASE.violet;
  if (!customAccent) return { ...base, mark: [...base.mark] };
  const selectedBg = mixColor(customAccent, "#120f18", 0.48);
  const selectedText = readableOn(selectedBg);
  return {
    ...base,
    accent: customAccent,
    accentSoft: mixColor(customAccent, "#120f18", 0.28),
    accentWarm: mixColor(customAccent, "#fff8ff", 0.28),
    selectedBg,
    selectedText,
    hoverBg: mixColor(selectedBg, "#120f18", 0.35),
    hoverText: selectedText,
    mark: [0, 0.16, 0.32, 0.5, 0.7, 0.86].map((amount) => mixColor(customAccent, "#fff8ff", amount)),
  };
}

export function applyTheme(palette: PaletteId, customAccent: string | null = null): AppTheme {
  Object.assign(theme, buildTheme(palette, customAccent));
  return theme;
}

let runtimeReducedMotion = false;

export function setReducedMotion(value: boolean): void {
  runtimeReducedMotion = value;
}

export function reducedMotion(): boolean {
  return (
    runtimeReducedMotion ||
    process.env.NODE_ENV === "test" ||
    process.env.NYAPYU_REDUCED_MOTION === "1" ||
    process.env.NO_MOTION === "1"
  );
}
