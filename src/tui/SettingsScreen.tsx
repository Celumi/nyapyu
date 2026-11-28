import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { compactPath, defaultConfig, validateAccent } from "../config";
import type { AppConfig, StartScreen } from "../config";
import { truncate } from "../feed/format";
import { buildTheme, PALETTES, readableOn, contrastRatio, theme } from "./theme";
import { ActionButton, Footer, type Hint } from "./ui";

export interface SettingsScreenProps {
  config: AppConfig;
  configPath: string;
  warnings: string[];
  onSave: (config: AppConfig) => Promise<void>;
  onCancel: () => void;
}

type Field = "palette" | "accent" | "motion" | "images" | "start" | "downloads";
type Editing = "accent" | "downloads" | null;

const FIELDS: Array<{ key: Field; label: string }> = [
  { key: "palette", label: "Palette" },
  { key: "accent", label: "Accent" },
  { key: "motion", label: "Motion" },
  { key: "images", label: "Images" },
  { key: "start", label: "Start screen" },
  { key: "downloads", label: "Downloads" },
];

const START_LABELS: Record<StartScreen, string> = {
  launch: "Launch",
  browse: "Browse",
  series: "Series Updates",
  episodes: "Episode Updates",
};

function nextValue<T extends string>(values: readonly T[], value: T, delta: number): T {
  const index = Math.max(0, values.indexOf(value));
  return values[(index + delta + values.length) % values.length];
}

function FieldRow({
  label,
  focused,
  children,
  onFocus,
  hint,
  onActivate,
}: {
  label: string;
  focused: boolean;
  children: ReactNode;
  onFocus: () => void;
  hint?: string;
  onActivate?: () => void;
}) {
  return (
    <box
      flexDirection="row"
      backgroundColor={focused ? theme.selectedBg : undefined}
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        if (focused) onActivate?.();
        else onFocus();
      }}
    >
      <text fg={focused ? theme.accent : theme.muted} width={15}>
        {`${focused ? "›" : " "} ${label}`}
      </text>
      <box flexGrow={1} flexDirection="row">{children}</box>
      {hint ? <text fg={theme.dim}>{hint}</text> : null}
    </box>
  );
}

export function SettingsScreen({ config, configPath, warnings, onSave, onCancel }: SettingsScreenProps) {
  const { width } = useTerminalDimensions();
  const [draft, setDraft] = useState<AppConfig>(config);
  const [focus, setFocus] = useState(0);
  const [editing, setEditing] = useState<Editing>(null);
  const [editText, setEditText] = useState("");
  const editRef = useRef("");
  const accentOrigin = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = buildTheme(draft.palette, draft.accent);
  const contrast = contrastRatio(preview.selectedBg, preview.selectedText);
  const accentText = draft.accent ?? `${draft.palette} palette`;
  const field = FIELDS[Math.min(focus, FIELDS.length - 1)]?.key;
  const actions = ["Save", "Reset", "Cancel"];
  const action = focus >= FIELDS.length ? actions[focus - FIELDS.length] : null;
  const compact = width < 92;
  const leftWidth = compact ? width - 2 : Math.max(48, Math.floor(width * 0.56));

  function startEdit(kind: Editing, value: string) {
    setEditing(kind);
    if (kind === "accent") accentOrigin.current = draft.accent;
    editRef.current = value;
    setEditText(value);
    setError(null);
  }

  function change(delta: number) {
    if (!field) return;
    if (field === "palette") {
      setDraft((value) => ({ ...value, palette: nextValue(PALETTES.map((entry) => entry.id), value.palette, delta) }));
    } else if (field === "motion") {
      setDraft((value) => ({ ...value, motion: nextValue(["auto", "reduced"] as const, value.motion, delta) }));
    } else if (field === "images") {
      setDraft((value) => ({ ...value, images: nextValue(["auto", "off"] as const, value.images, delta) }));
    } else if (field === "start") {
      setDraft((value) => ({
        ...value,
        startScreen: nextValue(["launch", "browse", "series", "episodes"] as const, value.startScreen, delta),
      }));
    } else if (field === "accent" && delta !== 0) {
      startEdit("accent", draft.accent ?? "");
    } else if (field === "downloads" && delta !== 0) {
      startEdit("downloads", draft.downloadDir);
    }
  }

  function commitEdit() {
    if (editing === "accent") {
      const normalized = validateAccent(editRef.current);
      if (!normalized) {
        setError("Accent must be a six-digit color such as #c9a7ff.");
        return;
      }
      setDraft((value) => ({ ...value, accent: normalized }));
    } else if (editing === "downloads") {
      const value = editRef.current.trim();
      if (!value) {
        setError("Choose a download folder.");
        return;
      }
      setDraft((current) => ({ ...current, downloadDir: value }));
    }
    setEditing(null);
    setError(null);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  function activate() {
    if (action === "Save") void save();
    else if (action === "Reset") {
      setDraft(defaultConfig());
      setError("Defaults staged. Save to apply them.");
    } else if (action === "Cancel") {
      onCancel();
    } else if (field === "accent") {
      startEdit("accent", draft.accent ?? "");
    } else if (field === "downloads") {
      startEdit("downloads", draft.downloadDir);
    } else {
      change(1);
    }
  }

  useKeyboard((event) => {
    const name = event.name;
    if (editing) {
      if (name === "escape") {
        if (editing === "accent") setDraft((value) => ({ ...value, accent: accentOrigin.current }));
        setEditing(null);
        setError(null);
      } else if (name === "return" || name === "enter") {
        commitEdit();
      } else if (name === "backspace") {
        editRef.current = editRef.current.slice(0, -1);
        setEditText(editRef.current);
        if (editing === "accent") {
          const normalized = validateAccent(editRef.current);
          if (normalized) setDraft((value) => ({ ...value, accent: normalized }));
        }
      } else if (name === "space") {
        editRef.current += " ";
        setEditText(editRef.current);
      } else if (!event.ctrl && !event.meta && event.sequence.length === 1 && event.sequence >= " ") {
        editRef.current += event.sequence;
        setEditText(editRef.current);
        if (editing === "accent") {
          const normalized = validateAccent(editRef.current);
          if (normalized) setDraft((value) => ({ ...value, accent: normalized }));
        }
      }
      return;
    }
    if (name === "escape") {
      onCancel();
    } else if (name === "up" || name === "k" || (name === "tab" && event.shift)) {
      setFocus((value) => (value - 1 + FIELDS.length + actions.length) % (FIELDS.length + actions.length));
    } else if (name === "down" || name === "j" || name === "tab") {
      setFocus((value) => (value + 1) % (FIELDS.length + actions.length));
    } else if (name === "left" || name === "h" || name === "-") {
      change(-1);
    } else if (name === "right" || name === "l" || name === "+" || name === "=") {
      change(1);
    } else if (name === "return" || name === "enter") {
      activate();
    } else if (name === "x" && field === "accent") {
      setDraft((value) => ({ ...value, accent: null }));
    } else if (name === "r") {
      setDraft(defaultConfig());
      setError("Defaults staged. Save to apply them.");
    } else if (name === "s") {
      void save();
    }
  });

  const hints: Hint[] = [
    { key: "\u2191\u2193", label: "field" },
    ...(editing
      ? [{ key: "enter", label: "apply" }, { key: "esc", label: "cancel edit" }]
      : [{ key: "\u2190\u2192", label: "change" }, { key: "enter", label: "select" }, { key: "s", label: "save" }]),
    { key: "esc", label: "cancel" },
  ];

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1} backgroundColor="#120f18">
      <box flexDirection="row" justifyContent="space-between">
        <text fg={theme.accentWarm}>{"Settings"}</text>
        <text fg={theme.dim}>{truncate(compactPath(configPath), Math.max(12, width - 18))}</text>
      </box>
      <text fg={theme.muted}>{"Changes apply after Save. Esc discards unsaved changes."}</text>
      {warnings.length > 0 ? <text fg={theme.warning}>{truncate(`! ${warnings[0]}`, width - 2)}</text> : null}
      <box flexDirection="row" flexGrow={1} paddingTop={1} overflow="hidden">
        <box flexDirection="column" width={leftWidth} overflow="hidden">
          <box
            flexDirection="row"
            backgroundColor={focus === 0 ? theme.selectedBg : undefined}
            onMouseDown={(event) => {
              if (event.button === 0) setFocus(0);
            }}
          >
            <text fg={focus === 0 ? theme.accent : theme.muted} width={15}>{`${focus === 0 ? "›" : " "} Palette`}</text>
            <box flexDirection="row" flexGrow={1}>
              {PALETTES.map((entry) => {
                const active = draft.palette === entry.id;
                return (
                  <box
                    key={entry.id}
                    onMouseDown={(event) => {
                      if (event.button === 0) {
                        setFocus(0);
                        setDraft((value) => ({ ...value, palette: entry.id }));
                      }
                    }}
                  >
                    <text fg={active ? theme.accent : theme.muted} bg={active ? theme.selectedBg : undefined}>{` ${active ? "●" : "○"} ${entry.label} `}</text>
                  </box>
                );
              })}
            </box>
          </box>
          <FieldRow label="Accent" focused={focus === 1} onFocus={() => setFocus(1)} onActivate={() => startEdit("accent", draft.accent ?? "")} hint={editing === "accent" ? "editing" : "\u21b5 edit"}>
            {editing === "accent" ? (
              <text fg={validateAccent(editText) ? theme.accent : theme.error}>{`${truncate(editText, Math.max(8, leftWidth - 28))}\u258f`}</text>
            ) : (
              <text>
                <span fg={theme.accent}>{`● ${accentText}`}</span>
                <span fg={theme.dim}>{draft.accent ? "  x clear" : compact ? "" : "  from palette"}</span>
              </text>
            )}
          </FieldRow>
          <FieldRow label="Motion" focused={focus === 2} onFocus={() => setFocus(2)} onActivate={() => change(1)}>
            <text fg={theme.text} wrapMode="none">{draft.motion === "auto" ? "Auto" : "Reduced"}</text>
            {!compact ? <text fg={theme.dim}>{draft.motion === "auto" ? "  animations on" : "  static"}</text> : null}
          </FieldRow>
          <FieldRow label="Images" focused={focus === 3} onFocus={() => setFocus(3)} onActivate={() => change(1)}>
            <text fg={theme.text} wrapMode="none">{draft.images === "auto" ? "Auto" : "Off"}</text>
            {!compact ? <text fg={theme.dim}>{draft.images === "auto" ? "  use terminal graphics" : "  text fallback"}</text> : null}
          </FieldRow>
          <FieldRow label="Start screen" focused={focus === 4} onFocus={() => setFocus(4)} onActivate={() => change(1)}>
            <text fg={theme.text} wrapMode="none">{START_LABELS[draft.startScreen]}</text>
          </FieldRow>
          <FieldRow label="Downloads" focused={focus === 5} onFocus={() => setFocus(5)} onActivate={() => startEdit("downloads", draft.downloadDir)} hint={editing === "downloads" ? "editing" : "\u21b5 edit"}>
            {editing === "downloads" ? (
              <text fg={theme.text}>{`${truncate(editText, Math.max(10, leftWidth - 30))}\u258f`}</text>
            ) : (
              <text fg={theme.muted} wrapMode="none">{truncate(compactPath(draft.downloadDir), Math.max(10, leftWidth - 30))}</text>
            )}
          </FieldRow>
          <box flexDirection="row" gap={1} paddingTop={1}>
            <ActionButton label="Save" onPress={() => void save()} active={focus === FIELDS.length} disabled={saving || editing !== null} />
            <ActionButton
              label="Reset"
              onPress={() => {
                setDraft(defaultConfig());
                setError("Defaults staged. Save to apply them.");
              }}
              active={focus === FIELDS.length + 1}
            />
            <ActionButton label="Cancel" onPress={onCancel} active={focus === FIELDS.length + 2} />
          </box>
          {error ? <text fg={error.startsWith("Defaults") ? theme.accentSoft : theme.error}>{truncate(error, width - 2)}</text> : null}
        </box>
        {!compact ? (
          <box flexDirection="column" flexGrow={1} border={["left"]} borderColor={theme.border} paddingLeft={2} overflow="hidden">
            <text fg={theme.accentWarm}>{"Preview"}</text>
            <text fg={theme.muted}>{"Selected row with the current accent:"}</text>
            <box flexDirection="column" paddingTop={1}>
              <text bg={preview.accent} fg={readableOn(preview.accent)}>{"  Browse    Series    Episodes  "}</text>
              <text bg={preview.selectedBg} fg={preview.selectedText}>{"  › [Onalrie] Romelia Senki - S01E09  228 MiB  "}</text>
              <text fg={preview.accentSoft}>{"  / Search releases, titles, episode numbers  "}</text>
              <text fg={preview.muted}>{"  ↑42  ↓3  ·  1 file  ·  Complete  "}</text>
            </box>
            <text fg={preview.dim}>{`Selection contrast ${contrast.toFixed(1)}:1`}</text>
            <text fg={preview.dim}>{`Palette: ${PALETTES.find((entry) => entry.id === draft.palette)?.description ?? ""}`}</text>
          </box>
        ) : null}
      </box>
      <Footer hints={hints} status={saving ? "saving" : editing ? "editing" : "unsaved until saved"} width={width} />
    </box>
  );
}
