import { ApiError } from "@/services/apiClient";
import { accountErrorMessage } from "../accountErrors";

const t = ((key: string) => key) as unknown as Parameters<typeof accountErrorMessage>[1];

describe("accountErrorMessage", () => {
  it("maps backend error codes to their message", () => {
    const error = new ApiError({ status: 422, errorCode: "auth.phone-code-invalid" });
    expect(accountErrorMessage(error, t)).toBe("account.errors.phoneCodeInvalid");
    expect(accountErrorMessage(new ApiError({ errorCode: "auth.google-invalid" }), t)).toBe("account.errors.googleInvalid");
  });

  it("falls back to the generic message", () => {
    expect(accountErrorMessage(new ApiError({ errorCode: "server.error" }), t)).toBe("auth.errorGeneric");
    expect(accountErrorMessage(new Error("network"), t)).toBe("auth.errorGeneric");
    // GYM-163: the e-mail confirmation and reset-link codes no longer exist.
    expect(accountErrorMessage(new ApiError({ errorCode: "auth.token-invalid" }), t)).toBe("auth.errorGeneric");
  });
});
