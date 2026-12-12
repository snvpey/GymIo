import { buildLabel, readBuildInfo } from "../buildInfo";

const appConfig = require("../../../app.config.js") as (args: { config: Record<string, unknown> }) => {
  extra: { buildInfo: { release: boolean; branch: string | null } };
};

describe("buildInfo (GYM-192)", () => {
  it("affiche la branche hors production", () => {
    const info = readBuildInfo({ name: "GymIo", slug: "gymio", version: "0.1.0", extra: { buildInfo: { release: false, branch: "feature/GYM-192" } } });
    expect(buildLabel(info)).toBe("feature/GYM-192");
  });

  it("affiche la version en production, même si une branche est connue", () => {
    const info = readBuildInfo({ name: "GymIo", slug: "gymio", version: "0.1.0", extra: { buildInfo: { release: true, branch: "main" } } });
    expect(buildLabel(info)).toBe("v0.1.0");
  });

  it("retombe sur la version quand la branche est inconnue", () => {
    const info = readBuildInfo({ name: "GymIo", slug: "gymio", version: "0.2.0", extra: {} });
    expect(buildLabel(info)).toBe("v0.2.0");
  });
});

describe("app.config.js extra.buildInfo", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("prend GYMIO_GIT_BRANCH quand elle est définie", () => {
    delete process.env.EAS_BUILD_PROFILE;
    delete process.env.GYMIO_RELEASE;
    process.env.GYMIO_GIT_BRANCH = "feature/GYM-999";
    expect(appConfig({ config: { extra: { eas: { projectId: "x" } } } }).extra).toEqual({
      eas: { projectId: "x" },
      buildInfo: { release: false, branch: "feature/GYM-999" },
    });
  });

  it("ne lit pas la branche pour un build production", () => {
    process.env.EAS_BUILD_PROFILE = "production";
    process.env.GYMIO_GIT_BRANCH = "feature/GYM-999";
    expect(appConfig({ config: {} }).extra.buildInfo).toEqual({ release: true, branch: null });
  });

  it("lit la branche git courante sans variable", () => {
    delete process.env.EAS_BUILD_PROFILE;
    delete process.env.GYMIO_RELEASE;
    delete process.env.GYMIO_GIT_BRANCH;
    expect(appConfig({ config: {} }).extra.buildInfo.branch).toBeTruthy();
  });
});
