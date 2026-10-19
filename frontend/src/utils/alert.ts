import { Alert, AlertButton } from "react-native";

export type { AlertButton };

/**
 * Cross-platform alert/confirm. Native: plain Alert.alert. Web: see alert.web.ts
 * (react-native-web's Alert.alert is a no-op, so confirmations such as
 * "Retirer cet exercice ?" would silently do nothing in the browser build).
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  Alert.alert(title, message, buttons);
}
