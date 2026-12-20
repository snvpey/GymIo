// GYM-220: the comments screen serves a shared session (GYM-168 routes) or a post (GYM-220 routes).
jest.mock("@/utils/secureStorage", () => ({
  secureStorage: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/services/socialService", () => ({
  socialService: { getComments: jest.fn(), addComment: jest.fn(), deleteComment: jest.fn(), reportComment: jest.fn() },
}));
jest.mock("@/services/postService", () => ({
  postService: { getComments: jest.fn(), addComment: jest.fn(), deleteComment: jest.fn(), reportComment: jest.fn() },
}));

import { postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { commentsApi } from "../SessionCommentsScreen";

describe("commentsApi", () => {
  it("uses the post routes for a post", () => {
    const api = commentsApi({ postId: "p1" });
    api.list();
    api.add("Bravo");
    api.remove("c1");
    api.report("c2");
    expect(postService.getComments).toHaveBeenCalledWith("p1");
    expect(postService.addComment).toHaveBeenCalledWith("p1", "Bravo");
    expect(postService.deleteComment).toHaveBeenCalledWith("p1", "c1");
    expect(postService.reportComment).toHaveBeenCalledWith("p1", "c2");
    expect(socialService.getComments).not.toHaveBeenCalled();
    expect(api.queryKey).toEqual(["posts", "comments", "p1"]);
    expect(api.unavailableKey).toBe("posts.unavailable");
  });

  it("keeps the session routes for a session", () => {
    const api = commentsApi({ sessionId: "s1" });
    api.list();
    api.report("c1");
    expect(socialService.getComments).toHaveBeenCalledWith("s1");
    expect(socialService.reportComment).toHaveBeenCalledWith("s1", "c1");
    expect(api.queryKey).toEqual(["social", "comments", "s1"]);
  });
});
