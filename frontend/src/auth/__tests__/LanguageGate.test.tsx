// GYM-182: the language is picked once, on first launch, then the app goes on.
import React from "react";
import { Text } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/splash/BrandLoader", () => ({ BrandLoader: () => null }));
jest.mock("@/i18n/languagePreference", () => ({
  loadLanguagePreference: jest.fn(),
  setAppLanguage: jest.fn(async () => undefined),
}));

import { loadLanguagePreference, setAppLanguage } from "@/i18n/languagePreference";
import { LanguageGate } from "../LanguageGate";

const load = jest.mocked(loadLanguagePreference);

function renderGate() {
  return render(
    <ThemeProvider>
      <LanguageGate>
        <Text>App</Text>
      </LanguageGate>
    </ThemeProvider>,
  );
}

describe("LanguageGate", () => {
  beforeEach(() => jest.clearAllMocks());

  it("asks for the language on first launch, then opens the app with the choice saved", async () => {
    load.mockResolvedValue({ chosen: false, code: "fr-FR" });
    const screen = renderGate();
    await waitFor(() => expect(screen.getByTestId("language-picker")).toBeTruthy());
    expect(screen.getByText("Choisis ta langue")).toBeTruthy();
    expect(screen.queryByText("App")).toBeNull();

    fireEvent.press(screen.getByTestId("language-fr-FR"));
    fireEvent.press(screen.getByTestId("language-continue"));

    await waitFor(() => expect(screen.getByText("App")).toBeTruthy());
    expect(setAppLanguage).toHaveBeenLastCalledWith("fr-FR");
  });

  it("goes straight to the app once a language was chosen", async () => {
    load.mockResolvedValue({ chosen: true, code: "fr-FR" });
    const screen = renderGate();
    await waitFor(() => expect(screen.getByText("App")).toBeTruthy());
    expect(screen.queryByTestId("language-picker")).toBeNull();
  });
});
