// GYM-189: no new hardcoded color in the components. A color written in a .tsx file does not follow
// the theme (light, dark, Débutant, custom), so it must come from useTheme().tokens. A color that
// must stay fixed (a meaning, a brand, a drawing, a video) is written as a named constant with a
// comment: in theme/fixedColors.ts when it is shared, or as `const UPPER_CASE = ...` at the top of
// its file.
import * as fs from "fs";
import * as path from "path";

const SRC = path.resolve(__dirname, "../..");
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;
/** A top-level named constant: `const NAME = ...` or `export const NAME: Type = ...`. */
const NAMED_CONSTANT = /^(export\s+)?const\s+[A-Z][A-Z0-9_]*\b/;

/**
 * Files allowed to hold color literals anywhere, with the reason. Keep it short: prefer a named
 * constant next to the color.
 */
const EXCEPTIONS: Record<string, string> = {};

function componentFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "node_modules" ? [] : componentFiles(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

/** Lines of a file that hold a color literal outside a named constant (comments ignored). */
function strayColors(source: string): string[] {
  const stray: string[] = [];
  let inConstant = false;
  for (const line of source.split("\n")) {
    const trimmed = line.trim();
    if (NAMED_CONSTANT.test(line)) inConstant = true;
    const code = trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*") ? "" : line.replace(/\/\/.*$/, "");
    if (!inConstant && COLOR.test(code)) stray.push(trimmed);
    // A constant ends with its statement (a multi-line array or object ends on its own `;` line).
    if (inConstant && /;\s*(\/\/.*)?$/.test(line)) inConstant = false;
  }
  return stray;
}

describe("hardcoded colors (GYM-189)", () => {
  it("detects a color outside a named constant and accepts the named ones", () => {
    expect(strayColors('const styles = { box: { backgroundColor: "#1d1d1f" } };')).toHaveLength(1);
    expect(strayColors('  <Ionicons color="#FFFFFF" />')).toHaveLength(1);
    expect(strayColors('  overlay: { backgroundColor: "rgba(0,0,0,0.4)" },')).toHaveLength(1);
    expect(strayColors('const BADGE = "#F5B84B"; // gold')).toEqual([]);
    expect(strayColors('export const SWATCHES = [\n  "#FFFFFF",\n  "#000000",\n];\nconst x = 1;')).toEqual([]);
    expect(strayColors("// the Figma ring is green (#5dd39e)")).toEqual([]);
    expect(strayColors('const x = tokens.surface; // was "#2C2C2E"')).toEqual([]);
  });

  it("finds no color literal outside named constants in the components", () => {
    const offenders: string[] = [];
    for (const file of componentFiles(SRC)) {
      const relative = path.relative(SRC, file);
      if (EXCEPTIONS[relative]) continue;
      for (const line of strayColors(fs.readFileSync(file, "utf8"))) offenders.push(`${relative}: ${line}`);
    }
    expect(offenders).toEqual([]);
  });
});
