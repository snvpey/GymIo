import { useEffect, useState } from "react";

/** Returns `value`, updated only after it stops changing for `delayMs` - used to avoid flashing
 * a validation error on every keystroke while the user is still mid-typing. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
}
