// GYM-195: on the Identité tab a change saves by itself. A choice is sent right away, a text once
// the user stops typing or leaves the field, and an empty username is never sent.
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { UserProfile } from "@/services/userService";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: {} }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/userService", () => ({
  userService: { updateProfile: jest.fn(async (input: object) => ({ ...input })) },
}));

import { userService } from "@/services/userService";
import { IdentityTab } from "../tabs/IdentityTab";

const updateProfile = userService.updateProfile as jest.Mock;

const PROFILE: UserProfile = {
  id: "u1",
  email: "alexis@gymio.test",
  displayName: "snvpey",
  firstName: "Alexis",
  lastName: "Hummel",
  birthDate: "2005-04-18",
  sex: "MALE",
  declaredLevel: "INTERMEDIATE",
  calculatedLevel: null,
  latestWeightKg: null,
  latestHeightCm: null,
  avatarUrl: null,
};

function renderTab() {
  // gcTime Infinity: no garbage-collection timer left running once the test ends.
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <IdentityTab profile={PROFILE} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("IdentityTab autosave", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    updateProfile.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it("has no Enregistrer button", () => {
    const { queryByText, getByText } = renderTab();
    expect(queryByText(fr.common.save)).toBeNull();
    expect(getByText(fr.profile.autoSaveHint)).toBeTruthy();
  });

  it("saves a choice as soon as it is tapped", async () => {
    const { getByTestId, getByText } = renderTab();
    fireEvent.press(getByTestId("profile-field-sex"));
    fireEvent.press(getByText(fr.profile.sexFemale));
    await act(async () => {});
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ sex: "FEMALE", displayName: "snvpey" });
  });

  it("saves a text after a pause in typing, once", async () => {
    const { getByTestId, getByDisplayValue } = renderTab();
    fireEvent.press(getByTestId("profile-field-displayName"));
    const input = getByDisplayValue("snvpey");
    fireEvent.changeText(input, "snv");
    fireEvent.changeText(input, "snvpey2");
    expect(updateProfile).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ displayName: "snvpey2" });
  });

  it("saves right away when the field is left, and not twice", async () => {
    const { getByTestId, getByDisplayValue } = renderTab();
    fireEvent.press(getByTestId("profile-field-firstName"));
    const input = getByDisplayValue("Alexis");
    fireEvent.changeText(input, "Alex");
    fireEvent(input, "blur");
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ firstName: "Alex" });
  });

  it("never sends an empty username and puts the saved one back", async () => {
    const { getByTestId, getByDisplayValue, getByText } = renderTab();
    fireEvent.press(getByTestId("profile-field-displayName"));
    const input = getByDisplayValue("snvpey");
    fireEvent.changeText(input, "   ");
    fireEvent(input, "blur");
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(updateProfile).not.toHaveBeenCalled();
    expect(getByText("snvpey")).toBeTruthy();
  });

  it("sends nothing when a field is opened and left unchanged", async () => {
    const { getByTestId, getByDisplayValue } = renderTab();
    fireEvent.press(getByTestId("profile-field-lastName"));
    fireEvent(getByDisplayValue("Hummel"), "blur");
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
