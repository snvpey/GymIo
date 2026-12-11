// KAN-109: media listed in the data export come back relative and signed; the shared JSON must
// carry absolute links that really download the file.
jest.mock("../apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

import { apiClient } from "../apiClient";
import { resolveMediaUrl } from "../mediaService";
import { DataExport, privacyService } from "../privacyService";

const SIGNED = "/api/media/files/3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d.png?exp=1793059200&sig=abc_-1";
const mockedGet = apiClient.get as jest.Mock;

function exportWithMedia(urls: string[]): DataExport {
  return {
    formatVersion: 2,
    profile: {},
    bodyMeasurements: [],
    physicalConstraints: [],
    workouts: [],
    sessions: [],
    sessionDetails: [],
    customExercises: [],
    media: urls.map((url, index) => ({
      filename: `file-${index}.png`,
      usage: "AVATAR",
      exerciseId: null,
      contentType: "image/png",
      sizeBytes: 12,
      storedAt: null,
      url,
    })),
    consents: [],
    exportedAt: "2026-10-23T12:00:00Z",
  };
}

describe("privacyService.exportData", () => {
  beforeEach(() => mockedGet.mockReset());

  it("makes media URLs absolute and keeps their signature", async () => {
    mockedGet.mockResolvedValue(exportWithMedia([SIGNED]));

    const data = await privacyService.exportData();

    expect(mockedGet).toHaveBeenCalledWith("/privacy/export");
    expect(data.media[0].url).toBe(resolveMediaUrl(SIGNED));
    expect(data.media[0].url).toMatch(/^https?:\/\/.+\?exp=1793059200&sig=abc_-1$/);
  });

  it("passes the social part of format version 3 through unchanged (GYM-178)", async () => {
    const social = { settings: { publicProfile: false }, followers: [{ username: "Max", since: "2026-12-11T10:00:00Z" }] };
    mockedGet.mockResolvedValue({ ...exportWithMedia([]), formatVersion: 3, social });

    const data = await privacyService.exportData();

    expect(data.formatVersion).toBe(3);
    expect(data.social).toEqual(social);
  });

  it("tolerates an export without media (format version 1)", async () => {
    const legacy = { ...exportWithMedia([]), media: undefined } as unknown as DataExport;
    mockedGet.mockResolvedValue(legacy);

    const data = await privacyService.exportData();

    expect(data.media).toEqual([]);
  });
});
