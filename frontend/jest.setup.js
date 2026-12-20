// GYM-198: exercises/localCatalog.ts keeps the catalog with AsyncStorage, and exerciseService (used
// by many screens under test) imports it. Without a native module in Jest, use the library's mock.
// A test file can still jest.mock it with its own version.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
