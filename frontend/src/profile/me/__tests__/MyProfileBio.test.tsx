// GYM-218: the bio editor (160 characters, 4 lines, blank removes it). The shared sessions of the
// Profil tab moved to the Séances tab grid (GYM-234, MyProfileScreen.test.tsx).
import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/userService", () => ({
  ...jest.requireActual("@/services/userService"),
  userService: { updateBio: jest.fn() },
}));

import { userService } from "@/services/userService";
import { BioEditorSheet, limitBioLines } from "../BioEditorSheet";

function wrap(node: React.ReactElement) {
  // gcTime Infinity for mutations too: their default 5 min timer would keep Jest from exiting.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <ThemeProvider>{node}</ThemeProvider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => jest.clearAllMocks());

describe("limitBioLines", () => {
  it("keeps at most four lines", () => {
    expect(limitBioLines("a\nb\nc\nd")).toBe("a\nb\nc\nd");
    expect(limitBioLines("a\nb\nc\nd\ne")).toBe("a\nb\nc\nd");
  });
});

describe("BioEditorSheet", () => {
  it("saves the text, stores the new profile and closes", async () => {
    const profile = { id: "u1", displayName: "snvpey", bio: "Jambes le lundi." };
    (userService.updateBio as jest.Mock).mockResolvedValue(profile);
    const onClose = jest.fn();
    const { getByTestId, client } = wrap(<BioEditorSheet visible bio={null} onClose={onClose} />);

    expect(getByTestId("bio-editor-input").props.maxLength).toBe(160);
    fireEvent.changeText(getByTestId("bio-editor-input"), "Jambes le lundi.");
    await act(async () => fireEvent.press(getByTestId("bio-editor-save")));

    expect(userService.updateBio).toHaveBeenCalledWith("Jambes le lundi.");
    expect(client.getQueryData(["profile"])).toEqual(profile);
    expect(onClose).toHaveBeenCalled();
  });

  it("stays open with a message when the save fails", async () => {
    (userService.updateBio as jest.Mock).mockRejectedValue(new Error("offline"));
    const onClose = jest.fn();
    const { getByTestId, findByText } = wrap(<BioEditorSheet visible bio="Avant" onClose={onClose} />);
    expect(getByTestId("bio-editor-input").props.value).toBe("Avant");
    await act(async () => fireEvent.press(getByTestId("bio-editor-save")));
    expect(await findByText(fr.myProfile.bioError)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
