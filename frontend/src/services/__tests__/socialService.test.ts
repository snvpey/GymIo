// GYM-165: account search and public profile requests.
jest.mock("../apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), uploadFile: jest.fn() },
}));

import { apiClient } from "../apiClient";
import { resolveOptionalMediaUrl } from "../mediaService";
import { DEFAULT_PUBLIC_PROFILE_SETTINGS, socialService } from "../socialService";

const SIGNED = "/api/media/files/3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d.jpg?exp=1793059200&sig=abc_-1";
const mockedGet = apiClient.get as jest.Mock;
const mockedPut = apiClient.put as jest.Mock;

describe("socialService", () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedPut.mockReset();
  });

  it("is private by default", () => {
    expect(DEFAULT_PUBLIC_PROFILE_SETTINGS).toEqual({
      publicProfile: false,
      showSessions: false,
      showRecords: false,
      showMuscles: false,
    });
  });

  it("does not send a search shorter than 2 characters", async () => {
    await expect(socialService.search(" a ")).resolves.toEqual([]);
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("encodes the search and resolves the avatars", async () => {
    mockedGet.mockResolvedValue([{ username: "Léa B", avatarUrl: SIGNED }]);
    const results = await socialService.search("  Léa B ");
    expect(mockedGet).toHaveBeenCalledWith(`/profiles/search?q=${encodeURIComponent("Léa B")}`);
    expect(results).toEqual([{ username: "Léa B", avatarUrl: resolveOptionalMediaUrl(SIGNED) }]);
  });

  it("puts the user name in the query string, even with a slash", async () => {
    mockedGet.mockResolvedValue({ username: "a/b", avatarUrl: null, publicProfile: false });
    await socialService.getProfile("a/b");
    expect(mockedGet).toHaveBeenCalledWith("/profiles/by-username?username=a%2Fb");
  });

  it("sends every choice when saving the settings", async () => {
    const settings = { publicProfile: true, showSessions: true, showRecords: false, showMuscles: false };
    mockedPut.mockResolvedValue(settings);
    await socialService.updateSettings(settings);
    expect(mockedPut).toHaveBeenCalledWith("/users/me/public-profile", settings);
  });
});
