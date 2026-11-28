import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  defaultConfig,
  compactPath,
  defaultConfigPath,
  expandHome,
  loadConfig,
  parseConfig,
  saveConfig,
  validateAccent,
} from "../src/config";
import type { AppConfig } from "../src/config";

const cleanup: string[] = [];
const HOME = path.join(tmpdir(), "nyapyu-settings-home");

afterAll(async () => {
  await Promise.all(cleanup.map((value) => rm(value, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "nyapyu-config-"));
  cleanup.push(dir);
  return dir;
}

test("defaults are portable and download into the user's home", () => {
  expect(defaultConfig(HOME)).toEqual({
    version: 1,
    palette: "violet",
    accent: null,
    motion: "auto",
    images: "auto",
    startScreen: "launch",
    downloadDir: path.join(HOME, "Downloads", "nyapyu"),
  });
});

test("config paths follow each platform's user directory", () => {
  expect(defaultConfigPath({ APPDATA: "C:\\Users\\test\\AppData\\Roaming" }, "win32", HOME)).toBe(
    path.join("C:\\Users\\test\\AppData\\Roaming", "nyapyu", "config.json"),
  );
  expect(defaultConfigPath({}, "win32", HOME)).toBe(path.join(HOME, "AppData", "Roaming", "nyapyu", "config.json"));
  expect(defaultConfigPath({}, "darwin", HOME)).toBe(path.join(HOME, "Library", "Application Support", "nyapyu", "config.json"));
  expect(defaultConfigPath({ XDG_CONFIG_HOME: "/tmp/xdg" }, "linux", HOME)).toBe(path.join("/tmp/xdg", "nyapyu", "config.json"));
  expect(defaultConfigPath({}, "linux", HOME)).toBe(path.join(HOME, ".config", "nyapyu", "config.json"));
});

test("invalid fields fall back individually and invalid colors are reported", () => {
  const { config, warnings } = parseConfig(
    {
      version: 1,
      palette: "neon",
      accent: "red",
      motion: "reduced",
      images: "sometimes",
      startScreen: "series",
      downloadDir: "~/Anime",
    },
    HOME,
  );
  expect(config.palette).toBe("violet");
  expect(config.accent).toBeNull();
  expect(config.motion).toBe("reduced");
  expect(config.images).toBe("auto");
  expect(config.startScreen).toBe("series");
  expect(config.downloadDir).toBe(path.join(HOME, "Anime"));
  expect(warnings).toHaveLength(3);
});

test("accent validation accepts only six-digit hex", () => {
  expect(validateAccent("#A1b2C3")).toBe("#a1b2c3");
  expect(validateAccent("#abc")).toBeNull();
  expect(validateAccent("a1b2c3")).toBeNull();
  expect(validateAccent(123)).toBeNull();
});

test("first run, corrupt file and atomic save work without touching user config", async () => {
  const dir = await tempDir();
  const file = path.join(dir, "nested", "config.json");
  const first = await loadConfig(file);
  expect(first.config).toEqual(defaultConfig());
  expect(first.warnings).toEqual([]);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, "{broken", "utf8");
  const corrupt = await loadConfig(file);
  expect(corrupt.config).toEqual(defaultConfig());
  expect(corrupt.warnings[0]).toContain("not valid JSON");
  expect(await readFile(file, "utf8")).toBe("{broken");

  const custom: AppConfig = { ...defaultConfig(), palette: "mint", accent: "#ff8800", motion: "reduced", downloadDir: path.join(dir, "files") };
  await saveConfig(custom, file);
  const loaded = await loadConfig(file);
  expect(loaded.config).toEqual(custom);
  const names = await readdir(path.dirname(file));
  expect(names).toEqual(["config.json"]);
});

test("expandHome only expands a leading tilde", () => {
  expect(expandHome("~/Downloads", HOME)).toBe(path.join(HOME, "Downloads"));
  expect(expandHome("~\\Downloads", HOME)).toBe(path.join(HOME, "Downloads"));
  expect(expandHome("~other/file", HOME)).toBe("~other/file");
});

test("home-scoped paths render with a tilde", () => {
  expect(compactPath(HOME, HOME)).toBe("~");
  expect(compactPath(path.join(HOME, "Downloads", "nyapyu"), HOME)).toBe(path.join("~", "Downloads", "nyapyu"));
  expect(compactPath("/elsewhere", HOME)).toBe("/elsewhere");
});

test("write failures are surfaced", async () => {
  const dir = await tempDir();
  const blocker = path.join(dir, "blocked");
  await writeFile(blocker, "not a directory");
  await expect(saveConfig(defaultConfig(), path.join(blocker, "config.json"))).rejects.toBeDefined();
});
