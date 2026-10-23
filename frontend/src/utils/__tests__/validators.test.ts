// KAN-102: local form checks used by the registration form.
import { isValidEmailFormat, isValidPastDate } from "../validators";

describe("isValidEmailFormat", () => {
  it.each(["a@b.co", "alice.w+gym@example.com"])("accepts %s", (email) => {
    expect(isValidEmailFormat(email)).toBe(true);
  });

  it.each(["", "alice", "alice@", "alice@example", "a b@example.com"])("rejects %p", (email) => {
    expect(isValidEmailFormat(email)).toBe(false);
  });
});

describe("isValidPastDate", () => {
  it("accepts a real past date", () => {
    expect(isValidPastDate("2000-02-29")).toBe(true);
  });

  it("rejects impossible calendar dates", () => {
    expect(isValidPastDate("2001-02-29")).toBe(false);
    expect(isValidPastDate("2024-13-01")).toBe(false);
  });

  it("rejects today, the future and malformed input", () => {
    const today = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const tomorrow = new Date(today.getTime() + 24 * 3600 * 1000);

    expect(isValidPastDate(iso(today))).toBe(false);
    expect(isValidPastDate(iso(tomorrow))).toBe(false);
    expect(isValidPastDate("01/02/2000")).toBe(false);
  });
});
