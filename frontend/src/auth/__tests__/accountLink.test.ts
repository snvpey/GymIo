import { parseAccountLink, parseAccountUrl } from "../accountLink";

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

describe("parseAccountUrl (iOS deep links)", () => {
  it("reads the gymio:// links built by the backend", () => {
    expect(parseAccountUrl("gymio://app/verify-email?token=abc_DEF-123")).toEqual({
      kind: "verify-email",
      token: "abc_DEF-123",
    });
    expect(parseAccountUrl("gymio://app/reset-password?token=a%2Bb%3D")).toEqual({
      kind: "reset-password",
      token: "a+b=",
    });
  });

  it("accepts the short form without host and https links with the same path", () => {
    expect(parseAccountUrl("gymio://verify-email?token=t1")).toEqual({ kind: "verify-email", token: "t1" });
    expect(parseAccountUrl("https://gymio-app.vercel.app/reset-password?token=t2")).toEqual({
      kind: "reset-password",
      token: "t2",
    });
  });

  it("ignores unrelated URLs (dev client, Google sign-in redirect, empty)", () => {
    expect(parseAccountUrl("exp+gymio://expo-development-client/?url=http%3A%2F%2F192.168.1.2%3A8081")).toBeNull();
    expect(parseAccountUrl("com.googleusercontent.apps.123-abc:/oauth2redirect?code=x")).toBeNull();
    expect(parseAccountUrl("gymio://app")).toBeNull();
    expect(parseAccountUrl(null)).toBeNull();
  });
});
