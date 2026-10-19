import { secureStorage } from "../secureStorage.web";

// jest-expo's default (native) environment has no localStorage: a minimal in-memory one.
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

describe("secureStorage (web)", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", { value: memoryStorage(), configurable: true });
  });

  it("stores, reads and removes a value through localStorage", async () => {
    expect(await secureStorage.getItem("gymio.auth.token")).toBeNull();
    await secureStorage.setItem("gymio.auth.token", "abc");
    expect(window.localStorage.getItem("gymio.auth.token")).toBe("abc");
    expect(await secureStorage.getItem("gymio.auth.token")).toBe("abc");
    await secureStorage.removeItem("gymio.auth.token");
    expect(await secureStorage.getItem("gymio.auth.token")).toBeNull();
  });
});
