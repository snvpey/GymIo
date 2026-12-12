import fs from "fs";
import path from "path";
import ts from "typescript";

/**
 * GYM-182: every text the user can see goes through i18n, so a new language only needs a
 * translation file. This scans the components for text written in the code instead of a t() key,
 * and for dates or numbers formatted in a hard-coded language.
 */
const SRC = path.resolve(__dirname, "../..");

/** Names that are the same in every language. */
const ALLOWED_TEXTS = new Set(["GYMIO", "GymIo"]);

/** Props whose string value is shown or read out to the user. */
const HUMAN_PROPS = new Set([
  "accessibilityLabel",
  "accessibilityHint",
  "placeholder",
  "title",
  "label",
  "subtitle",
  "message",
  "description",
  "suffix",
  "prefix",
  "unit",
  "text",
]);

const UNIT_IN_TEMPLATE = /(^|\s)(kg|cm|min|h|s)(\s|$)/;
const hasWords = (text: string) => /\p{L}{2,}/u.test(text) && !ALLOWED_TEXTS.has(text.trim());

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isDirectory()) {
      if (entry !== "__tests__" && entry !== "i18n") sourceFiles(full, out);
    } else if (/\.tsx?$/.test(entry) && !/\.d\.ts$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function findHardcodedText(): string[] {
  const findings: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const isTsx = file.endsWith(".tsx");
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const report = (node: ts.Node, text: string) => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      findings.push(`${path.relative(SRC, file)}:${line + 1} ${text.trim().slice(0, 80)}`);
    };
    const visit = (node: ts.Node) => {
      if (ts.isStringLiteralLike(node) && node.text === "fr-FR") report(node, '"fr-FR" (use appLocale() or the format helpers)');
      if (isTsx) {
        if (ts.isJsxText(node) && hasWords(node.text)) report(node, node.text);
        if (
          ts.isJsxAttribute(node) &&
          node.initializer &&
          ts.isStringLiteral(node.initializer) &&
          HUMAN_PROPS.has(node.name.getText()) &&
          hasWords(node.initializer.text)
        ) {
          report(node, `${node.name.getText()}="${node.initializer.text}"`);
        }
        if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteralLike(node.expression) && hasWords(node.expression.text)) {
          report(node, node.expression.text);
        }
      }
      if (ts.isTemplateExpression(node)) {
        const statics = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
        if (statics.some((part) => UNIT_IN_TEMPLATE.test(part))) report(node, node.getText());
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return findings;
}

describe("no hard-coded text (GYM-182)", () => {
  it("keeps visible texts, units and date languages out of the components", () => {
    expect(findHardcodedText()).toEqual([]);
  });
});
