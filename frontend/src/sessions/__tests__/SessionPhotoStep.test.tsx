// GYM-208: optional photo at the end of a session, camera full screen, retake, keep or skip.
import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/services/mediaPicker", () => ({ takeSessionPhoto: jest.fn() }));
jest.mock("@/services/mediaService", () => ({
  mediaService: { upload: jest.fn() },
  mediaUploadErrorKey: jest.requireActual("@/services/mediaService").mediaUploadErrorKey,
}));
jest.mock("@/services/sessionService", () => ({ sessionService: { setPhoto: jest.fn() } }));

import { takeSessionPhoto } from "@/services/mediaPicker";
import { mediaService } from "@/services/mediaService";
import { ApiError } from "@/services/apiClient";
import { sessionService } from "@/services/sessionService";
import { SessionPhotoStep } from "../SessionPhotoStep";

const photo = { uri: "file:///photo.jpg", fileName: "photo.jpg", mimeType: "image/jpeg" };

function renderStep() {
  const onDone = jest.fn();
  const screen = render(
    <ThemeProvider>
      <SessionPhotoStep sessionId="s1" onDone={onDone} />
    </ThemeProvider>,
  );
  return { ...screen, onDone };
}

beforeEach(() => jest.clearAllMocks());

describe("SessionPhotoStep", () => {
  it("can always be skipped, without a photo", () => {
    const { getByText, onDone } = renderStep();
    expect(getByText(fr.session.photo.take)).toBeTruthy();
    fireEvent.press(getByText(fr.session.photo.skip));
    expect(onDone).toHaveBeenCalledWith(null);
    expect(takeSessionPhoto).not.toHaveBeenCalled();
  });

  it("takes a photo, can retake it, then uploads and attaches the one kept", async () => {
    (takeSessionPhoto as jest.Mock)
      .mockResolvedValueOnce({ kind: "picked", media: photo })
      .mockResolvedValueOnce({ kind: "picked", media: { ...photo, uri: "file:///second.jpg" } });
    (mediaService.upload as jest.Mock).mockResolvedValue("https://api/media/files/x.jpg");
    (sessionService.setPhoto as jest.Mock).mockResolvedValue({ sessionId: "s1", photoUrl: "https://api/media/files/x.jpg?sig=1" });
    const { getByText, findByTestId, onDone } = renderStep();

    await act(async () => fireEvent.press(getByText(fr.session.photo.take)));
    expect(await findByTestId("session-photo-preview")).toBeTruthy();
    await act(async () => fireEvent.press(getByText(fr.session.photo.retake)));
    expect(takeSessionPhoto).toHaveBeenCalledTimes(2);

    await act(async () => fireEvent.press(getByText(fr.session.photo.keep)));
    expect(mediaService.upload).toHaveBeenCalledWith(expect.objectContaining({ uri: "file:///second.jpg" }));
    expect(sessionService.setPhoto).toHaveBeenCalledWith("s1", "https://api/media/files/x.jpg");
    expect(onDone).toHaveBeenCalledWith("https://api/media/files/x.jpg?sig=1");
  });

  it("stays on the step when the camera is closed without a photo", async () => {
    (takeSessionPhoto as jest.Mock).mockResolvedValue({ kind: "cancelled" });
    const { getByText, getByTestId, onDone } = renderStep();
    await act(async () => fireEvent.press(getByText(fr.session.photo.take)));
    expect(getByTestId("session-photo-step")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("explains a refused camera and links to the settings, skipping still works", async () => {
    (takeSessionPhoto as jest.Mock).mockResolvedValue({ kind: "denied" });
    const { getByText, getByTestId, onDone } = renderStep();
    await act(async () => fireEvent.press(getByText(fr.session.photo.take)));
    expect(getByText(fr.session.photo.cameraDenied)).toBeTruthy();
    expect(getByTestId("session-photo-settings")).toBeTruthy();
    fireEvent.press(getByText(fr.session.photo.skip));
    expect(onDone).toHaveBeenCalledWith(null);
  });

  it("keeps the photo on screen when the upload fails", async () => {
    (takeSessionPhoto as jest.Mock).mockResolvedValue({ kind: "picked", media: photo });
    (mediaService.upload as jest.Mock).mockRejectedValue(new ApiError({ status: 422, errorCode: "session.not-found" }));
    const { getByText, findByText, getByTestId, onDone } = renderStep();
    await act(async () => fireEvent.press(getByText(fr.session.photo.take)));
    await act(async () => fireEvent.press(getByText(fr.session.photo.keep)));
    expect(await findByText(fr.session.photo.uploadError)).toBeTruthy();
    expect(getByTestId("session-photo-preview")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    await waitFor(() => expect(sessionService.setPhoto).not.toHaveBeenCalled());
  });

  it("says the server can't be reached when the upload never gets there (GYM-225)", async () => {
    (takeSessionPhoto as jest.Mock).mockResolvedValue({ kind: "picked", media: photo });
    (mediaService.upload as jest.Mock).mockRejectedValue(new TypeError("Network request failed"));
    const { getByText, findByText } = renderStep();
    await act(async () => fireEvent.press(getByText(fr.session.photo.take)));
    await act(async () => fireEvent.press(getByText(fr.session.photo.keep)));
    expect(await findByText(fr.media.uploadNetwork)).toBeTruthy();
  });
});
