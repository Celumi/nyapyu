import { createContext, useContext } from "react";
import type { AppConfig } from "../config";

export const ConfigContext = createContext<AppConfig | null>(null);

export function useConfig(): AppConfig | null {
  return useContext(ConfigContext);
}

export function useImagesEnabled(nativeSupport: boolean): boolean {
  const config = useConfig();
  return Boolean(nativeSupport && config?.images !== "off");
}
