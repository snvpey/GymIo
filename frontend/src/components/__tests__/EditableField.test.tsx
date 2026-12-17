// GYM-195: a field opens on tap and saves by itself. No Annuler / Enregistrer: the save state
// shows next to the label (saving, saved, or an error to tap to retry).
import React from "react";
import { Text } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { EditableField } from "../EditableField";
import { ProcessStatus } from "../motion/StatusButton";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: {} }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));

function renderField(isEditing: boolean, status: ProcessStatus = "idle") {
  const handlers = { onStartEdit: jest.fn(), onRetry: jest.fn() };
  const utils = render(
    <ThemeProvider>
      <EditableField label="Pseudonyme" displayValue="snvpey" isEditing={isEditing} status={status} {...handlers}>
        <Text>éditeur</Text>
      </EditableField>
    </ThemeProvider>,
  );
  return { ...handlers, ...utils };
}

describe("EditableField", () => {
  it("shows the value and opens the editor on tap", () => {
    const { getByText, onStartEdit } = renderField(false);
    expect(getByText("snvpey")).toBeTruthy();
    fireEvent.press(getByText("snvpey"));
    expect(onStartEdit).toHaveBeenCalledTimes(1);
  });

  it("edits without any Annuler or Enregistrer button", () => {
    const { getByText, queryByText } = renderField(true);
    expect(getByText("éditeur")).toBeTruthy();
    expect(queryByText("Enregistrer")).toBeNull();
    expect(queryByText("Annuler")).toBeNull();
  });

  it("shows the save state next to the label, and nothing while idle", () => {
    expect(renderField(false).queryByText("Enregistré")).toBeNull();
    expect(renderField(true, "loading").getByText("Enregistrement…")).toBeTruthy();
    expect(renderField(false, "success").getByText("Enregistré")).toBeTruthy();
  });

  it("offers to retry a failed save", () => {
    const { getByText, onRetry } = renderField(false, "error");
    fireEvent.press(getByText("Réessayer"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
