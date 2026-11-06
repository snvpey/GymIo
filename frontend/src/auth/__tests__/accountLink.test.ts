import { parseAccountLink } from "../accountLink";

describe("parseAccountLink", () => {
  it("reads the confirmation and reset links sent by e-mail", () => {
    expect(parseAccountLink("/verify-email", "?token=abc_DEF-123")).toEqual({ kind: "verify-email", token: "abc_DEF-123" });
    expect(parseAccountLink("/reset-password/", "?token=xyz")).toEqual({ kind: "reset-password", token: "xyz" });
  });

  it("ignores other paths and links without a token", () => {
    expect(parseAccountLink("/", "?token=abc")).toBeNull();
    expect(parseAccountLink("/verify-email", "")).toBeNull();
    expect(parseAccountLink("/reset-password", "?other=1")).toBeNull();
  });
});
