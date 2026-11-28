import { createContext, useContext } from "react";
import type { RefObject } from "react";

/** Immediate keyboard gate shared with the router, so a burst of typing cannot trigger a screen action. */
export const InputLockContext = createContext<RefObject<boolean>>({ current: false });

export function useInputLock(): RefObject<boolean> {
  return useContext(InputLockContext);
}
