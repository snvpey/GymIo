import type { AlertButton } from "react-native";

export type { AlertButton };

/**
 * Web variant of alert.ts (same API), backed by window.alert / window.confirm.
 * - no button or a single button: window.alert, then the button's onPress.
 * - one cancel button + actions: each action is offered in turn with
 *   window.confirm ("<title>\n\n<message>\n\n<action> ?"); the first accepted one
 *   runs, refusing all of them is the same as pressing cancel.
 * Only used by the web build (dev / Playwright E2E target).
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (typeof window === "undefined") return;
  const text = message ? `${title}\n\n${message}` : title;
  const actions = (buttons ?? []).filter((b) => b.style !== "cancel");
  const cancel = (buttons ?? []).find((b) => b.style === "cancel");

  if (actions.length <= 1 && !cancel) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }

  for (const action of actions) {
    const prompt = actions.length === 1 ? text : `${text}\n\n${action.text ?? ""} ?`;
    if (window.confirm(prompt)) {
      action.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}
