// GYM-165: account search and public profile requests.
jest.mock("../apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn(), uploadFile: jest.fn() },
}));

import { apiClient } from "../apiClient";
import { resolveOptionalMediaUrl } from "../mediaService";
import { DEFAULT_PUBLIC_PROFILE_SETTINGS, socialService } from "../socialService";

const SIGNED = "/api/media/files/3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d.jpg?exp=1793059200&sig=abc_-1";
const mockedGet = apiClient.get as jest.Mock;
const mockedPut = apiClient.put as jest.Mock;
const mockedPost = apiClient.post as jest.Mock;
const mockedDelete = apiClient.delete as jest.Mock;

describe("socialService", () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedPut.mockReset();
    mockedPost.mockReset();
    mockedDelete.mockReset();
  });

  it("is private by default", () => {
    expect(DEFAULT_PUBLIC_PROFILE_SETTINGS).toEqual({
      publicProfile: false,
      showSessions: false,
      showRecords: false,
      showMuscles: false,
      shareSessionsByDefault: false,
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
    const settings = {
      publicProfile: true,
      showSessions: true,
      showRecords: false,
      showMuscles: false,
      shareSessionsByDefault: true,
    };
    mockedPut.mockResolvedValue(settings);
    await socialService.updateSettings(settings);
    expect(mockedPut).toHaveBeenCalledWith("/users/me/public-profile", settings);
  });

  // GYM-166
  it("follows, unfollows, answers requests and blocks by user name", async () => {
    mockedPost.mockResolvedValue({ relation: "REQUESTED" });
    mockedDelete.mockResolvedValue(undefined);

    await expect(socialService.follow("Léa B")).resolves.toEqual({ relation: "REQUESTED" });
    expect(mockedPost).toHaveBeenLastCalledWith(`/social/follows?username=${encodeURIComponent("Léa B")}`, {});
    await socialService.acceptRequest("a/b");
    expect(mockedPost).toHaveBeenLastCalledWith("/social/follow-requests/accept?username=a%2Fb", {});
    await socialService.declineRequest("Max");
    expect(mockedPost).toHaveBeenLastCalledWith("/social/follow-requests/decline?username=Max", {});
    await socialService.block("Max");
    expect(mockedPost).toHaveBeenLastCalledWith("/social/blocks?username=Max", {});

    await socialService.unfollow("Max");
    expect(mockedDelete).toHaveBeenLastCalledWith("/social/follows?username=Max");
    await socialService.removeFollower("Max");
    expect(mockedDelete).toHaveBeenLastCalledWith("/social/followers?username=Max");
    await socialService.unblock("Max");
    expect(mockedDelete).toHaveBeenLastCalledWith("/social/blocks?username=Max");
  });

  it("resolves the avatars of the follower lists", async () => {
    mockedGet.mockResolvedValue([{ username: "Max", avatarUrl: SIGNED }]);
    await expect(socialService.followers()).resolves.toEqual([
      { username: "Max", avatarUrl: resolveOptionalMediaUrl(SIGNED) },
    ]);
    expect(mockedGet).toHaveBeenLastCalledWith("/social/followers");
  });

  // GYM-167
  it("loads a feed page and resolves the avatars", async () => {
    mockedGet.mockResolvedValue({
      content: [{ sessionId: "s1", username: "Max", avatarUrl: SIGNED, durationSeconds: null, externalVolumeKg: null }],
      number: 0,
      last: true,
      totalElements: 1,
    });
    const feed = await socialService.getFeed(2, 10);
    expect(mockedGet).toHaveBeenCalledWith("/social/feed?page=2&size=10");
    expect(feed.content[0].avatarUrl).toBe(resolveOptionalMediaUrl(SIGNED));
    expect(feed.content[0].durationSeconds).toBeNull();
  });

  it("shares or unshares one finished session", async () => {
    mockedPut.mockResolvedValue({ sessionId: "s1", shared: true });
    await socialService.setSessionSharing("s1", true);
    expect(mockedPut).toHaveBeenCalledWith("/social/sessions/s1/sharing", { shared: true });
  });

  // GYM-168
  it("gives and removes kudos, and manages comments", async () => {
    mockedPost.mockResolvedValue({ kudosCount: 1, viewerGaveKudos: true });
    await expect(socialService.giveKudos("s1")).resolves.toEqual({ kudosCount: 1, viewerGaveKudos: true });
    expect(mockedPost).toHaveBeenLastCalledWith("/social/sessions/s1/kudos", {});
    mockedDelete.mockResolvedValue({ kudosCount: 0, viewerGaveKudos: false });
    await socialService.removeKudos("s1");
    expect(mockedDelete).toHaveBeenLastCalledWith("/social/sessions/s1/kudos");

    mockedPost.mockResolvedValue({ id: "c1", authorAvatarUrl: SIGNED, body: "Bravo" });
    const created = await socialService.addComment("s1", "  Bravo  ");
    expect(mockedPost).toHaveBeenLastCalledWith("/social/sessions/s1/comments", { body: "Bravo" });
    expect(created.authorAvatarUrl).toBe(resolveOptionalMediaUrl(SIGNED));

    mockedPost.mockResolvedValue(undefined);
    await socialService.reportComment("s1", "c1");
    expect(mockedPost).toHaveBeenLastCalledWith("/social/sessions/s1/comments/c1/report", { reason: null });
    await socialService.deleteComment("s1", "c1");
    expect(mockedDelete).toHaveBeenLastCalledWith("/social/sessions/s1/comments/c1");
  });
});
