import fr from "../../src/i18n/fr-FR";

/**
 * The tests look up UI labels through the app's own fr-FR resource instead of
 * hard-coding French strings, so a copy change in fr-FR.ts doesn't break them.
 */
export { fr };

export function tr(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ""));
}
