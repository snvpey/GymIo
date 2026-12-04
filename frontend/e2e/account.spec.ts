import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

test.describe("Données personnelles (RGPD)", () => {
  test("export des données depuis Profil > Confidentialité", async ({ page, user }) => {
    await openAppAs(page, user);
    await tab(page, "Profile").click();
    await expect(text(page, fr.privacy.exportTitle)).toBeVisible();

    const exported = page.waitForResponse((r) => r.url().endsWith("/privacy/export") && r.request().method() === "GET");
    await text(page, fr.privacy.exportAction).click();
    const response = await exported;
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.profile.email).toBe(user.email);
    expect(Array.isArray(body.consents)).toBeTruthy();
    expect(body.exportedAt).toBeTruthy();
  });

  test("suppression du compte depuis Profil > Compte", async ({ page, api, user }) => {
    await openAppAs(page, user);
    await tab(page, "Profile").click();
    // Réglages (StackPanel) > Compte.
    await page.getByLabel(fr.profile.menuSettings, { exact: true }).click();
    await page.getByLabel(fr.profile.menuAccount, { exact: true }).click();

    // Scoped to the "Compte" screen: the Confidentialité tab underneath has the same delete flow.
    const account = page.getByTestId("profile-account-screen");
    await account.getByText(fr.profile.deleteAccount, { exact: true }).click();
    await account.getByPlaceholder(fr.profile.deleteAccountPasswordPlaceholder, { exact: true }).fill(user.password);
    const deleted = page.waitForResponse((r) => r.url().endsWith("/privacy/account") && r.request().method() === "DELETE");
    await account.getByText(fr.profile.deleteAccountConfirm, { exact: true }).click();
    expect((await deleted).ok()).toBeTruthy();

    // Retour à l'écran d'accueil déconnecté, et le compte n'existe plus côté backend.
    await expect(text(page, fr.auth.register)).toBeVisible();
    expect(await api.loginStatus(user.email, user.password)).toBe(401);
  });
});
