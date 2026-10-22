import type { TFunction } from "i18next";
import { formatBuilderWarning } from "../builderWarnings";

// Minimal t(): returns "key" or "key|param=value" so the test checks which key and params are used.
const t = ((key: string, params?: Record<string, string>) =>
  params ? `${key}|${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(",")}` : key) as unknown as TFunction;

describe("formatBuilderWarning", () => {
  it("translates the physical constraint warning with the area label", () => {
    expect(formatBuilderWarning("physical-constraint-filtered:ANKLE", t)).toBe(
      "builder.warningPhysicalConstraint|area=physicalConstraints.area.ANKLE",
    );
  });

  it("translates muscle warnings with the muscle code", () => {
    expect(formatBuilderWarning("no-candidates-for-muscle:CALVES", t)).toBe("builder.warningNoCandidates|muscle=CALVES");
    expect(formatBuilderWarning("high-frequency-muscle:CHEST", t)).toBe("builder.warningHighFrequency|muscle=CHEST");
  });

  it("keeps unknown warnings as is", () => {
    expect(formatBuilderWarning("something-new:X", t)).toBe("something-new:X");
  });
});
