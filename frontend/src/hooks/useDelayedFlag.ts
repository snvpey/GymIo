import { useEffect, useState } from "react";

/**
 * True once `active` has stayed true for `delayMs`, false again as soon as it turns false.
 * GYM-197: the sign-in shows "Réveil du serveur…" only when the backend is slow to answer (the
 * free Render instance waking up), not on every tap.
 */
export function useDelayedFlag(active: boolean, delayMs: number): boolean {
  const [flag, setFlag] = useState(false);

  useEffect(() => {
    if (!active) {
      setFlag(false);
      return;
    }
    const timeout = setTimeout(() => setFlag(true), delayMs);
    return () => clearTimeout(timeout);
  }, [active, delayMs]);

  return flag;
}
