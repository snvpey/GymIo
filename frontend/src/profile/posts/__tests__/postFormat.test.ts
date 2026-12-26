import { defaultVisibility, draftProblems, draftToInput, emptyDraft, postActions, postHeadline } from "../postFormat";

describe("postFormat (GYM-202)", () => {
  it("a note needs a text of 500 characters at most", () => {
    expect(draftProblems(emptyDraft("NOTE"))).toEqual(["bodyRequired"]);
    expect(draftProblems({ ...emptyDraft("NOTE"), body: "   " })).toEqual(["bodyRequired"]);
    expect(draftProblems({ ...emptyDraft("NOTE"), body: "x".repeat(501) })).toEqual(["bodyTooLong"]);
    expect(draftProblems({ ...emptyDraft("NOTE"), body: "Séance jambes" })).toEqual([]);
  });

  it("an article needs a title and a text", () => {
    expect(draftProblems({ ...emptyDraft("ARTICLE"), body: "Corps" })).toEqual(["titleRequired"]);
    expect(draftProblems({ ...emptyDraft("ARTICLE"), title: "Titre", body: "Corps" })).toEqual([]);
  });

  it("never sends a title on a note, and falls back to followers on a private profile", () => {
    const note = { ...emptyDraft("NOTE"), title: "ignoré", body: "  Salut  ", visibility: "PUBLIC" as const };
    expect(draftToInput(note, false)).toEqual({
      type: "NOTE",
      title: null,
      subtitle: null,
      body: "Salut",
      imageUrl: null,
      visibility: "FOLLOWERS",
    });
    expect(draftToInput(note, true).visibility).toBe("PUBLIC");
  });

  it("drops an empty subtitle on an article", () => {
    const article = { ...emptyDraft("ARTICLE"), title: " Titre ", subtitle: "  ", body: "Corps" };
    expect(draftToInput(article, true)).toMatchObject({ title: "Titre", subtitle: null });
  });

  it("lists an article by its title and a note by its start", () => {
    expect(postHeadline({ type: "ARTICLE", title: "Mon programme", body: "..." })).toBe("Mon programme");
    expect(postHeadline({ type: "NOTE", title: null, body: "Une\nnote   courte" })).toBe("Une note courte");
    expect(postHeadline({ type: "NOTE", title: null, body: "x".repeat(100) }, 10)).toHaveLength(10);
  });

  it("edits and deletes one's own post, reports and blocks anyone else's", () => {
    expect(postActions({ mine: true })).toEqual(["edit", "delete"]);
    expect(postActions({ mine: false })).toEqual(["report", "blockAuthor"]);
  });
});

describe("default visibility of a new post (GYM-231)", () => {
  it("is PUBLIC only for a public profile whose default is PUBLIC", () => {
    expect(defaultVisibility({ publicProfile: true, defaultPostVisibility: "PUBLIC" })).toBe("PUBLIC");
    expect(defaultVisibility({ publicProfile: true, defaultPostVisibility: "FOLLOWERS" })).toBe("FOLLOWERS");
    expect(defaultVisibility({ publicProfile: false, defaultPostVisibility: "PUBLIC" })).toBe("FOLLOWERS");
    expect(defaultVisibility({ publicProfile: true })).toBe("FOLLOWERS");
    expect(defaultVisibility(undefined)).toBe("FOLLOWERS");
    expect(emptyDraft("NOTE", "PUBLIC").visibility).toBe("PUBLIC");
    expect(emptyDraft("NOTE").visibility).toBe("FOLLOWERS");
  });
});
