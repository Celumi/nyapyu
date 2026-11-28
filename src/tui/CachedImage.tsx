import { useEffect, useRef, useState } from "react";
import { imageCache } from "../image-cache";

export interface CachedImageProps {
  url: string;
  width: number;
  height: number;
  fit?: "fit" | "cover" | "fill";
  retryKey?: number;
  placeholder?: string;
  onError?: (error: unknown) => void;
}

/** Renders a cached image source without re-fetching the same URL on every frame. */
export function CachedImage({ url, width, height, fit = "fit", retryKey = 0, placeholder, onError }: CachedImageProps) {
  const cached = imageCache.get(url);
  const cachedPlaceholder = placeholder ? imageCache.get(placeholder) : null;
  const [loaded, setLoaded] = useState<{ url: string; bytes: Uint8Array } | null>(cached ? { url, bytes: cached } : null);
  const [preview, setPreview] = useState<{ url: string; bytes: Uint8Array } | null>(
    cachedPlaceholder && placeholder ? { url: placeholder, bytes: cachedPlaceholder } : null,
  );
  const errorRef = useRef(onError);
  errorRef.current = onError;

  useEffect(() => {
    let active = true;
    const initial = imageCache.get(url);
    setLoaded(initial ? { url, bytes: initial } : null);
    const placeholderInitial = placeholder ? imageCache.get(placeholder) : null;
    setPreview(placeholderInitial && placeholder ? { url: placeholder, bytes: placeholderInitial } : null);
    if (placeholder && !placeholderInitial) {
      imageCache.load(placeholder).then(
        (bytes) => {
          if (active) setPreview({ url: placeholder, bytes });
        },
        () => undefined,
      );
    }
    imageCache.load(url).then(
      (bytes) => {
        if (active) setLoaded({ url, bytes });
      },
      (error: unknown) => {
        if (!active) return;
        imageCache.remove(url);
        setLoaded(null);
        errorRef.current?.(error);
      },
    );
    return () => {
      active = false;
    };
  }, [url, placeholder, retryKey]);

  const placeholderBytes = placeholder && preview?.url === placeholder ? preview.bytes : cachedPlaceholder;
  const bytes = loaded?.url === url ? loaded.bytes : cached ?? placeholderBytes;
  if (!bytes) return null;
  return (
    <image
      source={bytes}
      fit={fit}
      width={width}
      height={height}
      onError={(error: unknown) => {
        imageCache.remove(url);
        errorRef.current?.(error);
      }}
    />
  );
}
