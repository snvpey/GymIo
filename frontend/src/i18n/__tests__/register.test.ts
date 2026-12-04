import fr from "../fr-FR";

/**
 * GYM-145: GymIo speaks to the user with "tu" everywhere. Only the legal text (terms) keeps the
 * formal "vous", since it is reviewed separately.
 */
function collect(node: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof node === "string") {
    out.push({ path, text: node });
    return;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) collect(value, path ? `${path}.${key}` : key, out);
  }
}

describe("fr-FR register", () => {
  it("never uses vous / votre / vos outside the legal texts", () => {
    const strings: { path: string; text: string }[] = [];
    collect(fr, "", strings);
    const formal = strings.filter(
      ({ path, text }) => !path.startsWith("terms.") && /(^|[^\p{L}])(vous|votre|vos)([^\p{L}]|$)/iu.test(text),
    );
    expect(formal).toEqual([]);
  });
});
