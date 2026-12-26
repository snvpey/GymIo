// GYM-202: publish a note or an article, read it, edit or delete one's own, report or block
// anyone else's.
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { Post } from "@/services/postService";

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
let mockParams: Record<string, unknown> | undefined;
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useRoute: () => ({ key: "k", name: "Post", params: mockParams }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/components/avatar/UserAvatar", () => ({ UserAvatar: () => null }));
jest.mock("@/utils/alert", () => ({ showAlert: jest.fn() }));
jest.mock("@/services/mediaPicker", () => ({ pickImageFromLibrary: jest.fn() }));
jest.mock("@/services/mediaService", () => ({
  mediaService: { upload: jest.fn() },
  mediaUploadErrorKey: () => null,
  resolveOptionalMediaUrl: (u: string | null) => u,
}));
jest.mock("@/profile/social/PublicProfileCard", () => ({ PUBLIC_PROFILE_SETTINGS_KEY: ["public-profile-settings"] }));
jest.mock("@/services/socialService", () => ({
  socialService: { getSettings: jest.fn(), block: jest.fn(async () => undefined) },
}));
jest.mock("@/services/postService", () => ({
  ...jest.requireActual("@/services/postService"),
  postService: {
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(async () => undefined),
    get: jest.fn(),
    report: jest.fn(async () => undefined),
    giveKudos: jest.fn(),
    removeKudos: jest.fn(),
    repost: jest.fn(),
    removeRepost: jest.fn(),
  },
}));

import { postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { PostComposerScreen } from "../PostComposerScreen";
import { PostDetailScreen } from "../PostDetailScreen";

const alertMock = showAlert as jest.Mock;
const getSettings = socialService.getSettings as jest.Mock;

const post: Post = {
  id: "p1",
  type: "ARTICLE",
  authorUsername: "Alex",
  authorAvatarUrl: null,
  title: "Mon programme",
  subtitle: null,
  body: "Trois séances par semaine.",
  imageUrl: null,
  visibility: "FOLLOWERS",
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: null,
  readingMinutes: 1,
  mine: true,
};

function renderWith(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{element}</ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  getSettings.mockResolvedValue({ publicProfile: false });
});

describe("PostComposerScreen", () => {
  it("asks Note or Article first, then publishes a note to the followers", async () => {
    (postService.create as jest.Mock).mockResolvedValue({ ...post, id: "p2", type: "NOTE", title: null });
    const screen = renderWith(<PostComposerScreen />);

    fireEvent.press(screen.getByTestId("post-choice-note"));
    expect(screen.queryByTestId("post-title")).toBeNull();
    expect(screen.getByTestId("post-publish").props.accessibilityState?.disabled).toBe(true);

    fireEvent.changeText(screen.getByTestId("post-body"), "  Séance jambes  ");
    expect(screen.getByTestId("post-counter").props.children).toBe("13 / 500");
    await screen.findByTestId("post-visibility-private");
    fireEvent.press(screen.getByTestId("post-publish"));

    await waitFor(() =>
      expect(postService.create).toHaveBeenCalledWith({
        type: "NOTE",
        title: null,
        subtitle: null,
        body: "Séance jambes",
        imageUrl: null,
        visibility: "FOLLOWERS",
      }),
    );
    // GYM-238: a short confirmation shows first, then the composer closes.
    expect(mockGoBack).not.toHaveBeenCalled();
    await waitFor(() => expect(mockGoBack).toHaveBeenCalled(), { timeout: 3000 });
  });

  it("offers the public visibility only with a public profile", async () => {
    getSettings.mockResolvedValue({ publicProfile: true });
    mockParams = { type: "ARTICLE" };
    const screen = renderWith(<PostComposerScreen />);

    expect(screen.getByTestId("post-title")).toBeTruthy();
    await screen.findByText(fr.posts.visibilityPublic);
    expect(screen.queryByTestId("post-visibility-private")).toBeNull();
  });

  it("edits an existing post with its content", async () => {
    (postService.get as jest.Mock).mockResolvedValue(post);
    (postService.update as jest.Mock).mockResolvedValue({ ...post, title: "Mon programme v2" });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostComposerScreen />);

    const title = await screen.findByTestId("post-title");
    expect(title.props.value).toBe("Mon programme");
    fireEvent.changeText(title, "Mon programme v2");
    fireEvent.press(screen.getByTestId("post-publish"));

    await waitFor(() =>
      expect(postService.update).toHaveBeenCalledWith("p1", expect.objectContaining({ type: "ARTICLE", title: "Mon programme v2" })),
    );
  });
});

describe("PostDetailScreen", () => {
  it("shows the article and deletes one's own post after confirmation", async () => {
    (postService.get as jest.Mock).mockResolvedValue(post);
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);

    expect((await screen.findByTestId("post-title")).props.children).toBe("Mon programme");
    fireEvent.press(screen.getByTestId("post-menu"));
    const menu = alertMock.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(menu.map((b) => b.text)).toEqual([fr.posts.edit, fr.posts.delete, fr.common.cancel]);
    menu[1].onPress!();
    const confirm = alertMock.mock.calls[1][2] as { text: string; onPress?: () => void }[];
    confirm.find((b) => b.text === fr.posts.delete)!.onPress!();

    await waitFor(() => expect(postService.remove).toHaveBeenCalledWith("p1"));
    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  });

  it("reports someone else's post", async () => {
    (postService.get as jest.Mock).mockResolvedValue({ ...post, mine: false, authorUsername: "Bea" });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);

    fireEvent.press(await screen.findByTestId("post-menu"));
    const menu = alertMock.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(menu.map((b) => b.text)).toEqual([fr.posts.report, fr.social.blockAuthor, fr.common.cancel]);
    menu[0].onPress!();
    const confirm = alertMock.mock.calls[1][2] as { text: string; onPress?: () => void }[];
    confirm.find((b) => b.text === fr.posts.report)!.onPress!();

    await waitFor(() => expect(postService.report).toHaveBeenCalledWith("p1"));
  });

  it("gives a « Bravo » at once and opens the post's comments (GYM-220)", async () => {
    (postService.get as jest.Mock).mockResolvedValue({ ...post, mine: false, kudosCount: 2, viewerGaveKudos: false, commentsCount: 3 });
    (postService.giveKudos as jest.Mock).mockResolvedValue({ kudosCount: 3, viewerGaveKudos: true });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);

    const kudos = await screen.findByTestId("post-kudos");
    expect(screen.getByText(`${fr.social.kudos} · 2`)).toBeTruthy();
    expect(screen.getByText(`${fr.social.commentsTitle} · 3`)).toBeTruthy();
    fireEvent.press(kudos);
    expect(screen.getByText(`${fr.social.kudos} · 3`)).toBeTruthy();
    await waitFor(() => expect(postService.giveKudos).toHaveBeenCalledWith("p1"));

    fireEvent.press(screen.getByTestId("post-comments"));
    expect(mockNavigate).toHaveBeenCalledWith("SessionComments", { postId: "p1" });
  });

  it("shows its author the count only, and no number when the backend sends none (GYM-220)", async () => {
    (postService.get as jest.Mock).mockResolvedValue(post);
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);
    await screen.findByTestId("post-reactions");
    expect(screen.queryByTestId("post-kudos")).toBeNull();
    expect(screen.queryByTestId("post-kudos-count")).toBeNull();
    expect(screen.getByText(fr.social.commentsAction)).toBeTruthy();
  });

  it("reposts someone else's public post at once, and takes the repost back (GYM-222)", async () => {
    (postService.get as jest.Mock).mockResolvedValue({
      ...post,
      mine: false,
      visibility: "PUBLIC",
      repostsCount: 1,
      viewerReposted: false,
      canRepost: true,
    });
    (postService.repost as jest.Mock).mockResolvedValue({ repostsCount: 2, viewerReposted: true });
    (postService.removeRepost as jest.Mock).mockResolvedValue({ repostsCount: 1, viewerReposted: false });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);

    const button = await screen.findByTestId("post-repost");
    expect(screen.getByText(`${fr.posts.repost} · 1`)).toBeTruthy();
    fireEvent.press(button);
    expect(screen.getByText(`${fr.posts.repost} · 2`)).toBeTruthy();
    await waitFor(() => expect(postService.repost).toHaveBeenCalledWith("p1"));
    await waitFor(() => expect(screen.getByTestId("post-repost").props.accessibilityState).toMatchObject({ selected: true, disabled: false }));

    fireEvent.press(screen.getByTestId("post-repost"));
    await waitFor(() => expect(postService.removeRepost).toHaveBeenCalledWith("p1"));
    expect(await screen.findByText(`${fr.posts.repost} · 1`)).toBeTruthy();
  });

  it("offers no repost on a followers-only post, nor when the backend sends nothing (GYM-222)", async () => {
    (postService.get as jest.Mock).mockResolvedValue({ ...post, mine: false, canRepost: false, repostsCount: 0 });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);
    await screen.findByTestId("post-reactions");
    expect(screen.queryByTestId("post-repost")).toBeNull();

    (postService.get as jest.Mock).mockResolvedValue({ ...post, mine: false });
    const older = renderWith(<PostDetailScreen />);
    await older.findAllByTestId("post-reactions");
    expect(older.queryAllByTestId("post-repost")).toHaveLength(0);
  });

  it("shows its author how many reposts, never a 0 (GYM-222)", async () => {
    (postService.get as jest.Mock).mockResolvedValue({ ...post, visibility: "PUBLIC", repostsCount: 4, canRepost: false });
    mockParams = { postId: "p1" };
    const screen = renderWith(<PostDetailScreen />);
    expect(await screen.findByTestId("post-reposts-count")).toBeTruthy();
    expect(screen.getByText(`${fr.posts.repost} · 4`)).toBeTruthy();
    expect(screen.queryByTestId("post-repost")).toBeNull();
  });

describe("PostDetailScreen (GYM-233)", () => {
  it("shows the « Compte GymIo » badge next to a GymIo demo author only", async () => {
    (postService.get as jest.Mock).mockResolvedValue({ ...post, mine: false, authorUsername: "GymIo_Force", authorDemo: true });
    mockParams = { postId: "p1" };
    const demo = renderWith(<PostDetailScreen />);
    expect(await demo.findByTestId("post-author-demo-badge")).toBeTruthy();
    demo.unmount();

    (postService.get as jest.Mock).mockResolvedValue(post);
    const real = renderWith(<PostDetailScreen />);
    await real.findByTestId("post-title");
    expect(real.queryByTestId("post-author-demo-badge")).toBeNull();
  });
});
});
