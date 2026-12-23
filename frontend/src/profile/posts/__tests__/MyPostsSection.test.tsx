// GYM-238: without any post, the Posts tab invites to write the first note.
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({}));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/postService", () => ({
  ...jest.requireActual("@/services/postService"),
  postService: { byAuthor: jest.fn(async () => ({ content: [], last: true })) },
}));

import { MyPostsSection } from "../MyPostsSection";

describe("MyPostsSection (GYM-238)", () => {
  it("invites to write the first note, which opens the composer", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const screen = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <MyPostsSection username="alex" />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(fr.posts.myPostsEmpty)).toBeTruthy();
    fireEvent.press(screen.getByText(fr.posts.writeFirstNote));
    expect(mockNavigate).toHaveBeenCalledWith("PostComposer");
  });
});
