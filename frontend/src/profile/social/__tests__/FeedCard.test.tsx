// GYM-208: a shared session shows the photo taken at its end, nothing when there is none.
import React from "react";
import { render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { FeedItem } from "@/services/socialService";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/components/BodyMap", () => ({ WorkoutMuscleVisualization: () => null }));

import { FeedCard } from "../FeedCard";

const item: FeedItem = {
  sessionId: "s1",
  username: "Bea",
  avatarUrl: null,
  workoutName: "Push day",
  startedAt: "2026-12-20T10:00:00Z",
  endedAt: "2026-12-20T11:00:00Z",
  durationSeconds: 3600,
  setsCount: 12,
  externalVolumeKg: null,
  recordsBroken: [],
  muscleCodes: [],
  kudosCount: 0,
  viewerGaveKudos: false,
  commentsCount: 0,
  mine: false,
};

function renderCard(feedItem: FeedItem) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <FeedCard
          item={feedItem}
          expanded={false}
          onToggleMuscles={jest.fn()}
          onOpenProfile={jest.fn()}
          onOpenComments={jest.fn()}
          muscles={undefined}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("FeedCard photo (GYM-208)", () => {
  it("shows the session photo when there is one", () => {
    const { getByTestId } = renderCard({ ...item, photoUrl: "https://api/media/files/x.jpg?sig=1" });
    expect(getByTestId("feed-item-photo-s1").props.source).toEqual({ uri: "https://api/media/files/x.jpg?sig=1" });
  });

  it("shows no photo slot without one, or from an older backend", () => {
    expect(renderCard({ ...item, photoUrl: null }).queryByTestId("feed-item-photo-s1")).toBeNull();
    expect(renderCard(item).queryByTestId("feed-item-photo-s1")).toBeNull();
  });
});
