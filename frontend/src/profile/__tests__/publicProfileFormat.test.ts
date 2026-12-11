import { PublicProfile } from "@/services/socialService";
import { followActionFor, formatOneRepMax, publicProfileSections } from "../social/publicProfileFormat";

const base: PublicProfile = {
  username: "Alex",
  avatarUrl: null,
  publicProfile: true,
  contentVisible: true,
  relation: "NONE",
  completedSessions: null,
  records: null,
  musclesLast30Days: null,
};

describe("publicProfileSections (GYM-165)", () => {
  it("shows nothing while the content is locked, whatever the API sends", () => {
    expect(
      publicProfileSections({
        ...base,
        publicProfile: false,
        contentVisible: false,
        completedSessions: 12,
        records: [],
        musclesLast30Days: [],
      }),
    ).toEqual({ sessions: false, records: false, muscles: false });
  });

  it("shows a private profile's items to an accepted follower (GYM-166)", () => {
    expect(
      publicProfileSections({ ...base, publicProfile: false, contentVisible: true, relation: "FOLLOWING", completedSessions: 3 }),
    ).toEqual({ sessions: true, records: false, muscles: false });
  });

  it("hides an item its owner did not share instead of showing 0", () => {
    expect(publicProfileSections(base)).toEqual({ sessions: false, records: false, muscles: false });
  });

  it("shows a real 0 and empty lists when the owner shared them", () => {
    expect(publicProfileSections({ ...base, completedSessions: 0, records: [], musclesLast30Days: [] })).toEqual({
      sessions: true,
      records: true,
      muscles: true,
    });
  });
});

describe("formatOneRepMax", () => {
  it("uses the French format with at most one decimal", () => {
    expect(formatOneRepMax(102.5).replace(/\s/g, " ")).toBe("102,5 kg");
    expect(formatOneRepMax(93.33).replace(/\s/g, " ")).toBe("93,3 kg");
  });
});

describe("followActionFor (GYM-166)", () => {
  it("offers no button on one's own profile", () => {
    expect(followActionFor("SELF")).toBeNull();
  });

  it("follows, cancels a request or unfollows depending on the relation", () => {
    expect(followActionFor("NONE")).toEqual({ action: "follow", labelKey: "social.follow" });
    expect(followActionFor("REQUESTED")).toEqual({ action: "cancelRequest", labelKey: "social.requestSent" });
    expect(followActionFor("FOLLOWING")).toEqual({ action: "unfollow", labelKey: "social.following" });
  });
});
