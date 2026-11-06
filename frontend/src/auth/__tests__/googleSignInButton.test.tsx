import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { GoogleSignInButton } from "../google/GoogleSignInButton";

describe("GoogleSignInButton (native)", () => {
  it("shows the fallback until a native Google SDK is wired", () => {
    const { getByText } = render(<GoogleSignInButton onCredential={jest.fn()} fallback={<Text>bientôt</Text>} />);
    expect(getByText("bientôt")).toBeTruthy();
  });
});
