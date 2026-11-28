import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export type PaletteId = "violet" | "sakura" | "mint" | "amber";
export type MotionMode = "auto" | "reduced";
export type ImageMode = "auto" | "off";
export type StartScreen = "launch" | "browse" | "series" | "episodes";

export interface AppConfig {
  version: 1;
  palette: PaletteId;
  accent: string | null;
  motion: MotionMode;
  images: ImageMode;
  startScreen: StartScreen;
  downloadDir: string;
}

export interface ConfigLoad {
  config: AppConfig;
  warnings: string[];
  path: string;
}

const PALETTE_IDS: readonly PaletteId[] = ["violet", "sakura", "mint", "amber"];
const MOTION_MODES: readonly MotionMode[] = ["auto", "reduced"];
const IMAGE_MODES: readonly ImageMode[] = ["auto", "off"];
const START_SCREENS: readonly StartScreen[] = ["launch", "browse", "series", "episodes"];
const ACCENT_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function defaultConfig(home: string = homedir()): AppConfig {
  return {
    version: 1,
    palette: "violet",
    accent: null,
    motion: "auto",
    images: "auto",
    startScreen: "launch",
    downloadDir: path.join(home, "Downloads", "nyapyu"),
  };
}

export function defaultConfigPath(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
): string {
  if (platform === "win32") {
    const appData = env.APPDATA?.trim();
    const base = appData ? appData : path.join(home, "AppData", "Roaming");
    return path.join(base, "nyapyu", "config.json");
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", "nyapyu", "config.json");
  }
  const xdg = env.XDG_CONFIG_HOME?.trim();
  const base = xdg ? xdg : path.join(home, ".config");
  return path.join(base, "nyapyu", "config.json");
}

/** Shorten a path under the user's home to a portable ~ form for display. */
export function compactPath(value: string, home: string = homedir()): string {
  if (value === home) return "~";
  if (value.startsWith(`${home}${path.sep}`)) return `~${value.slice(home.length)}`;
  return value;
}

export function expandHome(value: string, home: string = homedir()): string {
  if (value === "~") return home;
  if (value.startsWith("~/") || value.startsWith("~\\")) return path.join(home, value.slice(2));
  return value;
}

export function validateAccent(value: unknown): string | null {
  if (typeof value !== "string" || !ACCENT_PATTERN.test(value)) return null;
  return value.toLowerCase();
}

export function parseConfig(raw: unknown, home: string = homedir()): { config: AppConfig; warnings: string[] } {
  const config = defaultConfig(home);
  const warnings: string[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    warnings.push("Config root is not an object; using defaults.");
    return { config, warnings };
  }
  const source = raw as Record<string, unknown>;
  if (source.version !== 1) warnings.push(`Unsupported config version ${JSON.stringify(source.version)}; using defaults where needed.`);

  if (source.palette !== undefined) {
    if (isOneOf(source.palette, PALETTE_IDS)) config.palette = source.palette;
    else warnings.push(`Invalid palette ${JSON.stringify(source.palette)}; using Violet.`);
  }
  if (source.accent !== undefined && source.accent !== null) {
    const accent = validateAccent(source.accent);
    if (accent === null) warnings.push(`Invalid accent ${JSON.stringify(source.accent)}; expected #RRGGBB.`);
    else config.accent = accent;
  }
  if (source.motion !== undefined) {
    if (isOneOf(source.motion, MOTION_MODES)) config.motion = source.motion;
    else warnings.push(`Invalid motion ${JSON.stringify(source.motion)}; using auto.`);
  }
  if (source.images !== undefined) {
    if (isOneOf(source.images, IMAGE_MODES)) config.images = source.images;
    else warnings.push(`Invalid image mode ${JSON.stringify(source.images)}; using auto.`);
  }
  if (source.startScreen !== undefined) {
    if (isOneOf(source.startScreen, START_SCREENS)) config.startScreen = source.startScreen;
    else warnings.push(`Invalid start screen ${JSON.stringify(source.startScreen)}; using Launch.`);
  }
  if (source.downloadDir !== undefined) {
    if (typeof source.downloadDir === "string" && source.downloadDir.trim() !== "") config.downloadDir = expandHome(source.downloadDir, home);
    else warnings.push(`Invalid download folder ${JSON.stringify(source.downloadDir)}; using the default.`);
  }
  return { config, warnings };
}

/** Startup is small enough to read synchronously, which keeps the first frame on the saved theme. */
export function loadConfig(targetPath?: string): ConfigLoad {
  const configPath = targetPath === undefined ? defaultConfigPath() : path.resolve(targetPath);
  let text: string;
  try {
    text = readFileSync(configPath, "utf8");
  } catch (error) {
    if (isNotFound(error)) return { config: defaultConfig(), warnings: [], path: configPath };
    throw error;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      config: defaultConfig(),
      warnings: [`Config ${configPath} is not valid JSON; using defaults.`],
      path: configPath,
    };
  }
  const { config, warnings } = parseConfig(raw);
  return { config, warnings, path: configPath };
}

export async function saveConfig(config: AppConfig, targetPath?: string): Promise<void> {
  const configPath = targetPath === undefined ? defaultConfigPath() : path.resolve(targetPath);
  const directory = path.dirname(configPath);
  await mkdir(directory, { recursive: true });
  const payload = `${JSON.stringify(config, null, 2)}\n`;
  const tempPath = path.join(
    directory,
    `.${path.basename(configPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`,
  );
  try {
    await writeFile(tempPath, payload, { encoding: "utf8", flag: "wx" });
    await rename(tempPath, configPath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}
