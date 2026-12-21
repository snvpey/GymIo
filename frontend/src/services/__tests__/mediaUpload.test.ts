// GYM-225: the upload sends the picked file as a multipart part, and a failure maps to a message
// that says why (unreachable server, refused format, empty file, too large, storage error).
jest.mock("../apiClient", () => {
  const actual = jest.requireActual("../apiClient");
  return { ...actual, apiClient: { uploadFile: jest.fn() } };
});

import { ApiError, apiClient } from "../apiClient";
import { mediaService, mediaUploadErrorKey } from "../mediaService";

const uploadFile = apiClient.uploadFile as jest.Mock;

describe("mediaService.upload", () => {
  beforeEach(() => uploadFile.mockReset());

  it("posts a FormData with a single file part { uri, name, type } and resolves the signed URL", async () => {
    // The FormData of the tests is Node's: record what the service appends instead of reading it back.
    const append = jest.spyOn(FormData.prototype, "append").mockImplementation(() => {});
    uploadFile.mockResolvedValue({ url: "/api/media/files/abc.jpg?exp=1&sig=s" });
    const url = await mediaService.upload({ uri: "file:///IMG_0001.jpg", fileName: "IMG_0001.jpg", mimeType: "image/jpeg" });

    expect(uploadFile).toHaveBeenCalledTimes(1);
    const [path, form] = uploadFile.mock.calls[0];
    expect(path).toBe("/media/uploads");
    expect(form).toBeInstanceOf(FormData);
    expect(append).toHaveBeenCalledTimes(1);
    expect(append).toHaveBeenCalledWith("file", { uri: "file:///IMG_0001.jpg", name: "IMG_0001.jpg", type: "image/jpeg" });
    expect(url).toMatch(/^https?:\/\/[^/]+\/api\/media\/files\/abc\.jpg\?exp=1&sig=s$/);
    append.mockRestore();
  });
});

describe("mediaUploadErrorKey", () => {
  beforeEach(() => jest.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("maps each backend answer to its own message", () => {
    expect(mediaUploadErrorKey(new TypeError("Network request failed"))).toBe("media.uploadNetwork");
    expect(mediaUploadErrorKey(new ApiError({ status: 422, errorCode: "media.unsupported-type" }))).toBe("media.uploadUnsupported");
    expect(mediaUploadErrorKey(new ApiError({ status: 422, errorCode: "media.missing-extension" }))).toBe("media.uploadUnsupported");
    expect(mediaUploadErrorKey(new ApiError({ status: 422, errorCode: "media.empty-file" }))).toBe("media.uploadEmpty");
    expect(mediaUploadErrorKey(new ApiError({ status: 413 }))).toBe("media.uploadTooLarge");
    expect(mediaUploadErrorKey(new ApiError({ status: 500, errorCode: "server.error" }))).toBe("media.uploadServer");
    expect(mediaUploadErrorKey(new ApiError({ status: 502 }))).toBe("media.uploadServer");
  });

  it("keeps the screen's own message for other refusals, and logs the code", () => {
    expect(mediaUploadErrorKey(new ApiError({ status: 401 }))).toBeNull();
    expect(console.warn).toHaveBeenCalledWith("[media] upload refused", { status: 401, errorCode: undefined });
  });
});
