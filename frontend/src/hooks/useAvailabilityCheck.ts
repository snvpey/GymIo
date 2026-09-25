import { useEffect, useRef, useState } from "react";

export type AvailabilityStatus = "idle" | "checking" | "available" | "taken" | "error";

/**
 * Debounces `value` and calls `checkFn` once the user pauses typing (item 1: check email/pseudo
 * availability as the user types, not only when they submit the whole registration form).
 * Guards against an older, slower request resolving after a newer one with a request-sequence
 * ref - clearTimeout alone only cancels a not-yet-fired timer, not an in-flight fetch.
 */
export function useAvailabilityCheck(
  value: string,
  checkFn: (value: string) => Promise<{ available: boolean }>,
  options?: { minLength?: number; debounceMs?: number },
): AvailabilityStatus {
  const minLength = options?.minLength ?? 3;
  const debounceMs = options?.debounceMs ?? 500;
  const [status, setStatus] = useState<AvailabilityStatus>("idle");
  const sequenceRef = useRef(0);

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed.length < minLength) {
      setStatus("idle");
      return;
    }
    setStatus("checking");
    const mySequence = ++sequenceRef.current;
    const timeout = setTimeout(() => {
      checkFn(trimmed)
        .then((result) => {
          if (sequenceRef.current !== mySequence) return;
          setStatus(result.available ? "available" : "taken");
        })
        .catch(() => {
          if (sequenceRef.current !== mySequence) return;
          setStatus("error");
        });
    }, debounceMs);
    return () => clearTimeout(timeout);
  }, [value, minLength, debounceMs, checkFn]);

  return status;
}
