// GYM-193: editing a field ends with the same "Annuler" / "Enregistrer" buttons as the rest of the
// app, and the save state (loading, saved, retry) shows in the save button itself.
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
  const handlers = { onStartEdit: jest.fn(), onConfirm: jest.fn(), onCancel: jest.fn() };
  const utils = render(
    <ThemeProvider>
      <EditableField label="Nom d'utilisateur" displayValue="snvpey" isEditing={isEditing} status={status} {...handlers}>
        <Text>éditeur</Text>
      </EditableField>
    </ThemeProvider>,
  );
  return { ...handlers, ...utils };
}

describe("EditableField", () => {
  it("shows the value and opens the editor on tap", () => {
    const { getByText, queryByText, onStartEdit } = renderField(false);
    expect(getByText("snvpey")).toBeTruthy();
    expect(queryByText("Enregistrer")).toBeNull();
    fireEvent.press(getByText("snvpey"));
    expect(onStartEdit).toHaveBeenCalledTimes(1);
  });

  it("edits with Annuler and Enregistrer buttons instead of a cross and a check", () => {
    const { getByText, queryByText, onConfirm, onCancel } = renderField(true);
    expect(getByText("éditeur")).toBeTruthy();
    expect(queryByText("✕")).toBeNull();
    fireEvent.press(getByText("Enregistrer"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.press(getByText("Annuler"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows the save in progress in the save button and locks cancel meanwhile", () => {
    const { getByText, onCancel } = renderField(true, "loading");
    expect(getByText("Enregistrement…")).toBeTruthy();
    fireEvent.press(getByText("Annuler"));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("confirms the save in the button, and offers to retry after an error", () => {
    expect(renderField(true, "success").getByText("Enregistré")).toBeTruthy();
    expect(renderField(true, "error").getByText("Réessayer")).toBeTruthy();
  });
});
