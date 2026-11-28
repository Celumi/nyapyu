import { useState } from "react";
import type { Screenshot } from "../feed/types";
import { formatTimecode, screenshotSource, screenshotTime } from "../feed/format";
import { CachedImage } from "./CachedImage";
import { theme } from "./theme";

export function ScreenshotStrip({
  shots,
  width,
  supportsImages,
  onOpen,
  max = 4,
}: {
  shots: Screenshot[];
  width: number;
  supportsImages: boolean;
  onOpen: (index: number) => void;
  max?: number;
}) {
  const [hovered, setHovered] = useState(-1);
  const [failed, setFailed] = useState<Record<string, true>>({});
  if (shots.length === 0) return null;
  const cells = Math.max(1, Math.min(max, shots.length, Math.floor(width / 12)));
  const cellWidth = Math.max(12, Math.floor(width / cells));
  const shown = shots.slice(0, cells);
  if (!supportsImages) {
    return (
      <box flexDirection="row" gap={1}>
        {shown.map((shot, index) => (
          <box
            key={shot.id}
            backgroundColor={hovered === index ? theme.hoverBg : undefined}
            onMouseDown={(event) => {
              if (event.button === 0) onOpen(index);
            }}
            onMouseOver={() => setHovered(index)}
            onMouseOut={() => setHovered((value) => (value === index ? -1 : value))}
          >
            <text fg={hovered === index ? theme.hoverText : theme.link}>
              {`[${formatTimecode(screenshotTime(shot))}]`}
            </text>
          </box>
        ))}
        {shots.length > cells ? <text fg={theme.dim}>{`+${shots.length - cells}`}</text> : null}
      </box>
    );
  }
  return (
    <box flexDirection="row" gap={1}>
      {shown.map((shot, index) => {
        const source = screenshotSource(shot);
        return (
          <box
            key={shot.id}
            flexDirection="column"
            width={cellWidth}
            backgroundColor={hovered === index ? theme.hoverBg : undefined}
            onMouseDown={(event) => {
              if (event.button === 0) onOpen(index);
            }}
            onMouseOver={() => setHovered(index)}
            onMouseOut={() => setHovered((value) => (value === index ? -1 : value))}
          >
            {failed[source.preview] ? (
              <text fg={theme.link}>{`[${formatTimecode(screenshotTime(shot))}]`}</text>
            ) : (
              <CachedImage
                url={source.preview}
                fit="cover"
                width={Math.max(10, cellWidth - 1)}
                height={5}
                onError={() => setFailed((value) => ({ ...value, [source.preview]: true }))}
              />
            )}
            <text fg={hovered === index ? theme.hoverText : theme.dim}>{` ${formatTimecode(screenshotTime(shot))}`}</text>
          </box>
        );
      })}
      {shots.length > cells ? <text fg={theme.dim}>{`+${shots.length - cells}`}</text> : null}
    </box>
  );
}
