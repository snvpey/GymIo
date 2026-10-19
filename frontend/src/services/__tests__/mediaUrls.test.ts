// KAN-107: user media URLs come back relative and signed; services must make them absolute while
// leaving external catalogue URLs (and nulls) untouched.
jest.mock("../apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), uploadFile: jest.fn() },
}));

import { apiClient } from "../apiClient";
import { exerciseService } from "../exerciseService";
import { resolveOptionalMediaUrl } from "../mediaService";
import { userService } from "../userService";

const SIGNED = "/api/media/files/3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d.jpg?exp=1793059200&sig=abc_-1";
const EXTERNAL = "https://example.com/catalogue/demo.gif";
const mockedGet = apiClient.get as jest.Mock;

describe("media URL resolution", () => {
  beforeEach(() => mockedGet.mockReset());

  it("keeps the signature and prefixes the API origin", () => {
    const resolved = resolveOptionalMediaUrl(SIGNED);
    expect(resolved).toMatch(/^https?:\/\/[^/]+\/api\/media\/files\/.+\?exp=1793059200&sig=abc_-1$/);
    expect(resolveOptionalMediaUrl(EXTERNAL)).toBe(EXTERNAL);
    expect(resolveOptionalMediaUrl(null)).toBeNull();
  });

  it("resolves exercise detail media", async () => {
    mockedGet.mockResolvedValue({ id: "1", photoUrl: SIGNED, videoUrl: EXTERNAL });
    const detail = await exerciseService.getDetail("1");
    expect(detail.photoUrl).toBe(resolveOptionalMediaUrl(SIGNED));
    expect(detail.videoUrl).toBe(EXTERNAL);
  });

  it("resolves media in search pages", async () => {
    mockedGet.mockResolvedValue({ content: [{ id: "1", photoUrl: SIGNED, videoUrl: null }], number: 0, last: true });
    const page = await exerciseService.search();
    expect(page.content[0].photoUrl).toBe(resolveOptionalMediaUrl(SIGNED));
    expect(page.content[0].videoUrl).toBeNull();
    expect(page.last).toBe(true);
  });

  it("resolves the profile avatar", async () => {
    mockedGet.mockResolvedValue({ id: "u", avatarUrl: SIGNED });
    const profile = await userService.getProfile();
    expect(profile.avatarUrl).toBe(resolveOptionalMediaUrl(SIGNED));
  });
});
