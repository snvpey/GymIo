import React from "react";
import { Pressable, Text } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockConfigure = jest.fn();
const mockSignIn = jest.fn();
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: (...args: unknown[]) => mockConfigure(...args),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: () => mockSignIn(),
  },
  isSuccessResponse: (response: { type: string }) => response.type === "success",
  isErrorWithCode: (error: unknown) => typeof error === "object" && error !== null && "code" in error,
  statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED", IN_PROGRESS: "IN_PROGRESS" },
}));

const mockGoogleConfig = jest.fn();
jest.mock("@/services/authService", () => ({
  authService: { googleConfig: () => mockGoogleConfig() },
}));

// Read at import time by the component, so set before requiring it.
process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = "1234-ios.apps.googleusercontent.com";
const { GoogleSignInButton } = require("../google/GoogleSignInButton");

const renderButton = (onPress: () => void) => (
  <Pressable onPress={onPress}>
    <Text>google</Text>
  </Pressable>
);

describe("GoogleSignInButton (native)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows the fallback when no native button is given", () => {
    const { getByText } = render(<GoogleSignInButton onCredential={jest.fn()} fallback={<Text>bientôt</Text>} />);
    expect(getByText("bientôt")).toBeTruthy();
    expect(mockGoogleConfig).not.toHaveBeenCalled();
  });

  it("keeps the fallback when Google is off on the backend", async () => {
    mockGoogleConfig.mockResolvedValue({ clientId: null });
    const { getByText } = render(
      <GoogleSignInButton onCredential={jest.fn()} fallback={<Text>bientôt</Text>} renderButton={renderButton} />,
    );
    await waitFor(() => expect(mockGoogleConfig).toHaveBeenCalled());
    expect(getByText("bientôt")).toBeTruthy();
    expect(mockConfigure).not.toHaveBeenCalled();
  });

  it("configures the SDK with the backend web client id and returns the ID token", async () => {
    mockGoogleConfig.mockResolvedValue({ clientId: "web-client.apps.googleusercontent.com" });
    mockSignIn.mockResolvedValue({ type: "success", data: { idToken: "id-token" } });
    const onCredential = jest.fn();
    const { findByText } = render(
      <GoogleSignInButton onCredential={onCredential} fallback={<Text>bientôt</Text>} renderButton={renderButton} />,
    );

    fireEvent.press(await findByText("google"));

    await waitFor(() => expect(onCredential).toHaveBeenCalledWith("id-token"));
    expect(mockConfigure).toHaveBeenCalledWith({
      webClientId: "web-client.apps.googleusercontent.com",
      iosClientId: "1234-ios.apps.googleusercontent.com",
    });
  });

  it("stays silent when the user closes the Google sheet", async () => {
    mockGoogleConfig.mockResolvedValue({ clientId: "web-client" });
    mockSignIn.mockRejectedValue({ code: "SIGN_IN_CANCELLED" });
    const onError = jest.fn();
    const { findByText } = render(
      <GoogleSignInButton
        onCredential={jest.fn()}
        onError={onError}
        fallback={<Text>bientôt</Text>}
        renderButton={renderButton}
      />,
    );

    fireEvent.press(await findByText("google"));

    await waitFor(() => expect(mockSignIn).toHaveBeenCalled());
    expect(onError).not.toHaveBeenCalled();
  });
});
