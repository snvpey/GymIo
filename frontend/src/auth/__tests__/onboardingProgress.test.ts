// GYM-161: a new user who leaves the app during the onboarding comes back to the same step.
jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      removeItem: jest.fn(async (key: string) => void store.delete(key)),
      __store: store,
    },
  };
});

import { secureStorage } from "@/utils/secureStorage";
import { clearOnboardingProgress, loadOnboardingProgress, saveOnboardingProgress } from "../onboardingProgress";

const storage = (secureStorage as unknown as { __store: Map<string, string> }).__store;

describe("onboardingProgress", () => {
  beforeEach(() => storage.clear());

  it("gives back the saved step and form for the same account only", async () => {
    await saveOnboardingProgress("u1", { step: 3, form: { displayName: "alice" } });

    expect(await loadOnboardingProgress("u1")).toEqual({ step: 3, form: { displayName: "alice" } });
    expect(await loadOnboardingProgress("u2")).toBeNull();
  });

  it("forgets the progress once cleared", async () => {
    await saveOnboardingProgress("u1", { step: 2, form: {} });
    await clearOnboardingProgress("u1");

    expect(await loadOnboardingProgress("u1")).toBeNull();
  });

  it("ignores a corrupted entry", async () => {
    storage.set("gymio.onboarding.u1", "not json");

    expect(await loadOnboardingProgress("u1")).toBeNull();
  });
});
