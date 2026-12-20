import { FeedItem, PublicProfile, SessionComment } from "@/services/socialService";
import i18n from "@/i18n";
import { DEFAULT_LANGUAGE } from "@/i18n/languages";
import {
  evolutionTotals,
  evolutionWeeks,
  followCounts,
  highestBadges,
  profileMenuActions,
  profileTabs,
  commentActions,
  feedRecordNames,
  feedStats,
  followActionFor,
  formatOneRepMax,
  formatSessionDuration,
  publicProfileSections,
} from "../social/publicProfileFormat";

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

const feedItem: FeedItem = {
  sessionId: "s1",
  username: "Max",
  avatarUrl: null,
  workoutName: "Push",
  startedAt: "2026-12-11T10:00:00Z",
  endedAt: "2026-12-11T11:05:00Z",
  durationSeconds: 3900,
  setsCount: 12,
  externalVolumeKg: 4250.5,
  recordsBroken: [],
  muscleCodes: [],
  kudosCount: 0,
  viewerGaveKudos: false,
  commentsCount: 0,
  mine: false,
};

describe("feedStats (GYM-167)", () => {
  const plain = (text: string) => text.replace(/\s/g, " ");

  it("shows duration, sets and external volume", () => {
    expect(feedStats(feedItem).map((stat) => [stat.key, plain(stat.value)])).toEqual([
      ["duration", "1 h 05"],
      ["sets", "12"],
      ["volume", "4 251 kg"],
    ]);
  });

  it("leaves out an unknown duration or volume instead of showing 0", () => {
    expect(feedStats({ ...feedItem, durationSeconds: null, externalVolumeKg: null }).map((stat) => stat.key)).toEqual([
      "sets",
    ]);
  });
});

describe("formatSessionDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatSessionDuration(30)).toBe("< 1 min");
    expect(formatSessionDuration(45 * 60)).toBe("45 min");
    expect(formatSessionDuration(2 * 3600 + 60)).toBe("2 h 01");
  });
});

describe("commentActions (GYM-168)", () => {
  const comment: SessionComment = {
    id: "c1",
    authorUsername: "Max",
    authorAvatarUrl: null,
    body: "Bravo",
    createdAt: "2026-12-11T10:00:00Z",
    canDelete: false,
    mine: false,
  };

  it("lets the viewer report or block the author of someone else's comment", () => {
    expect(commentActions(comment)).toEqual(["report", "blockAuthor"]);
  });

  it("lets the session owner delete any comment, and report it if it is not theirs", () => {
    expect(commentActions({ ...comment, canDelete: true })).toEqual(["delete", "report", "blockAuthor"]);
  });

  it("only offers delete on one's own comment", () => {
    expect(commentActions({ ...comment, canDelete: true, mine: true })).toEqual(["delete"]);
  });
});

describe("feedRecordNames (GYM-190)", () => {
  const item: FeedItem = {
    ...feedItem,
    recordsBroken: ["Développé couché à la barre", "Mon curl"],
    recordsBrokenCodes: ["OG_0025_BARBELL_BENCH_PRESS", null],
  };

  afterEach(async () => {
    await i18n.changeLanguage(DEFAULT_LANGUAGE);
  });

  it("keeps the backend names in French", () => {
    expect(feedRecordNames(item)).toEqual(["Développé couché à la barre", "Mon curl"]);
  });

  it("translates the records by code, and keeps the name of an exercise without code", async () => {
    await i18n.changeLanguage("de-DE");
    expect(feedRecordNames(item)).toEqual(["Bankdrücken mit der Langhantel", "Mon curl"]);
  });

  it("keeps the names sent by an older backend without codes", async () => {
    await i18n.changeLanguage("de-DE");
    const { recordsBrokenCodes: _ignored, ...older } = item;
    expect(feedRecordNames(older)).toEqual(["Développé couché à la barre", "Mon curl"]);
  });
});

describe("profile of a friend (GYM-210)", () => {
  it("has no tab and no counts while locked, whatever the API sends", () => {
    const lockedProfile = { ...base, contentVisible: false, followers: 3, following: 2, evolution: [], badges: [] };
    expect(profileTabs(lockedProfile)).toEqual([]);
    expect(followCounts(lockedProfile)).toBeNull();
  });

  it("shows Posts first and Activités always, Évolution and Badges only when their data is sent", () => {
    expect(profileTabs(base)).toEqual(["posts", "activities"]);
    expect(profileTabs({ ...base, evolution: [], badges: [] })).toEqual(["posts", "activities", "evolution", "badges"]);
    expect(profileTabs({ ...base, records: [] })).toEqual(["posts", "activities", "evolution"]);
  });

  it("keeps a real 0 follower but hides counts an older backend does not send", () => {
    expect(followCounts({ ...base, followers: 0, following: 4 })).toEqual({ followers: 0, following: 4 });
    expect(followCounts(base)).toBeNull();
  });

  it("sums only the weeks with data, and gives no total without any", () => {
    expect(
      evolutionTotals([
        { weekStart: "2026-11-30", sessions: null, durationSeconds: null },
        { weekStart: "2026-12-07", sessions: 0, durationSeconds: 0 },
        { weekStart: "2026-12-14", sessions: 2, durationSeconds: 4000 },
      ]),
    ).toEqual({ sessions: 2, durationSeconds: 4000 });
    expect(evolutionTotals([{ weekStart: "2026-12-14", sessions: null, durationSeconds: null }])).toEqual({
      sessions: null,
      durationSeconds: null,
    });
  });

  it("never carries a volume into the chart", () => {
    expect(evolutionWeeks([{ weekStart: "2026-12-14", sessions: 1, durationSeconds: 60 }])).toEqual([
      { weekStart: "2026-12-14", sessions: 1, durationSeconds: 60, volumeKg: null },
    ]);
  });

  it("keeps the highest badge per category and drops body tracking", () => {
    expect(
      highestBadges([
        { code: "W1", category: "WORKOUT_COUNT", tier: 1, threshold: 1 },
        { code: "W2", category: "WORKOUT_COUNT", tier: 1, threshold: 5 },
        { code: "B1", category: "BODY_TRACKING", tier: 1, threshold: 1 },
        { code: "S1", category: "STREAK_WEEKS", tier: 1, threshold: 1 },
      ]).map((badge) => badge.code),
    ).toEqual(["W2", "S1"]);
  });

  it("has a « ... » menu everywhere but on one's own profile", () => {
    expect(profileMenuActions("SELF")).toEqual([]);
    expect(profileMenuActions("NONE")).toEqual(["report", "block"]);
    expect(profileMenuActions("FOLLOWING")).toEqual(["report", "block"]);
  });
});
