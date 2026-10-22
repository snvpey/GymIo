import type { TFunction } from "i18next";

/**
 * Turns a Workout Builder warning code from the backend Rules Engine ("<kind>:<value>") into a
 * translated sentence. Unknown kinds fall back to the raw code so nothing is silently hidden.
 */
export function formatBuilderWarning(warning: string, t: TFunction): string {
  const separator = warning.indexOf(":");
  const kind = separator === -1 ? warning : warning.slice(0, separator);
  const value = separator === -1 ? "" : warning.slice(separator + 1);

  switch (kind) {
    case "no-candidates-for-muscle":
      return t("builder.warningNoCandidates", { muscle: value });
    case "high-frequency-muscle":
      return t("builder.warningHighFrequency", { muscle: value });
    case "physical-constraint-filtered":
      return t("builder.warningPhysicalConstraint", { area: t(`physicalConstraints.area.${value}`) });
    default:
      return warning;
  }
}
