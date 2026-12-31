import { useEffect, useState } from "react";

let started = false;
/** True once the first page is running. Pages opened after that have no pre-rendered HTML to match. */
export const appStarted = () => started;

/** false while React takes over the pre-rendered page, true afterwards. Use it before showing anything
 *  that depends on the address's ?query (pre-rendered pages never have one) or on this browser.
 *  On later pages it is true from the start, so Back finds a list as long as it was and can return to the same spot. */
export function useHydrated() {
  const [h, setH] = useState(started);
  useEffect(() => { started = true; setH(true); }, []);
  return h;
}
