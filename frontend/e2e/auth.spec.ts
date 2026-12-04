import { newUserCredentials } from "./support/api";
import { expect, fr, tab, test, text } from "./support/fixtures";

test.describe("Inscription / connexion", () => {
  test("inscription complète par l'UI, acceptation des CGU puis déconnexion", async ({ page, api }) => {
    const user = newUserCredentials();
    await page.goto("/");

    await text(page, fr.auth.register).click();

    // Étape 1 : pseudo + e-mail
    await page.getByPlaceholder(fr.auth.displayNamePlaceholder, { exact: true }).fill(user.displayName);
    await page.getByPlaceholder(fr.auth.emailPlaceholder, { exact: true }).fill(user.email);
    await expect(text(page, fr.auth.emailAvailable)).toBeVisible();
    await text(page, fr.auth.continue).click();

    // Étape 2 : mot de passe + confirmation
    await page.getByPlaceholder(fr.auth.passwordPlaceholder, { exact: true }).fill(user.password);
    await page.getByPlaceholder(fr.auth.confirmPasswordPlaceholder, { exact: true }).fill(user.password);
    await text(page, fr.auth.continue).click();

    // Étape 3 : prénom / nom (sexe facultatif)
    await page.getByPlaceholder(fr.auth.firstNamePlaceholder, { exact: true }).fill(user.firstName);
    await page.getByPlaceholder(fr.auth.lastNamePlaceholder, { exact: true }).fill(user.lastName);
    await text(page, fr.auth.continue).click();

    // Étapes 4 à 6 : date de naissance, mensurations, téléphone, toutes facultatives
    await expect(text(page, fr.auth.registerStep3Title)).toBeVisible();
    await text(page, fr.auth.continue).click();
    await expect(text(page, fr.auth.registerStep4Title)).toBeVisible();
    await text(page, fr.auth.continue).click();
    await expect(text(page, fr.auth.registerStepPhoneTitle)).toBeVisible();
    await text(page, fr.auth.continue).click();

    // Étape 7 : niveau puis validation
    await text(page, fr.auth.levelBeginner).click();
    const registered = page.waitForResponse(
      (r) => r.url().endsWith("/auth/register") && r.request().method() === "POST",
    );
    await text(page, fr.auth.finish).click();
    expect((await registered).status()).toBe(201);

    // CGU obligatoires avant d'accéder aux onglets
    await expect(text(page, fr.terms.title)).toBeVisible();
    await text(page, fr.terms.acceptCheckbox).click();
    await text(page, fr.terms.continueButton).click();
    await expect(tab(page, "Home")).toBeVisible();

    // Le compte existe bien côté backend
    expect(await api.loginStatus(user.email, user.password)).toBe(200);

    // Déconnexion : Profil > Compte > Se déconnecter
    await tab(page, "Profile").click();
    // Réglages (StackPanel) > Compte.
    await page.getByLabel(fr.profile.menuSettings, { exact: true }).click();
    await page.getByLabel(fr.profile.menuAccount, { exact: true }).click();
    await page.getByTestId("profile-account-screen").getByText(fr.auth.logout, { exact: true }).click();
    await expect(text(page, fr.auth.register)).toBeVisible();
  });

  test("e-mail déjà utilisé : signalé dès l'étape 1", async ({ page, user }) => {
    await page.goto("/");
    await text(page, fr.auth.register).click();
    await page.getByPlaceholder(fr.auth.emailPlaceholder, { exact: true }).fill(user.email);
    await expect(text(page, fr.auth.errorEmailAlreadyUsed)).toBeVisible();
  });

  test("connexion avec le compte démo (profil dev)", async ({ page }) => {
    // Le formulaire e-mail / mot de passe n'existe pas encore dans l'UI (Apple / Google /
    // téléphone sont "bientôt disponibles"). Seul le bouton démo, présent en __DEV__ avec le
    // seed Liquibase du contexte dev, permet une connexion par l'UI aujourd'hui.
    test.skip(process.env.E2E_SKIP_DEMO_LOGIN === "1", "compte démo désactivé (E2E_SKIP_DEMO_LOGIN=1)");
    await page.goto("/");
    const loggedIn = page.waitForResponse((r) => r.url().endsWith("/auth/login") && r.request().method() === "POST");
    await text(page, fr.auth.devAdminLogin).click();
    expect((await loggedIn).status()).toBe(200);

    // Le compte démo peut ne pas avoir encore accepté les CGU sur une base neuve.
    const terms = text(page, fr.terms.acceptCheckbox);
    const home = tab(page, "Home");
    await expect(terms.or(home)).toBeVisible();
    if (await terms.isVisible()) {
      await terms.click();
      await text(page, fr.terms.continueButton).click();
    }
    await expect(home).toBeVisible();
  });
});
