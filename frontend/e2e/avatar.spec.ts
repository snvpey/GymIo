import type { Page } from "@playwright/test";
import { expect, fr, openAppAs, openTab, test, text } from "./support/fixtures";

// 1x1 transparent PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function pickFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.getByTestId("profile-avatar").click();
  await expect(page.getByTestId("avatar-action-sheet")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await text(page, fr.profile.avatarLibraryShort).click();
  await (await chooser).setFiles(file);
}

test.describe("Photo de profil", () => {
  // GYM-125: initials by default, then add, show everywhere, and remove the photo.
  test("ajouter puis supprimer la photo, initiales par défaut", async ({ page, user, userApi }) => {
    await openAppAs(page, user);
    await openTab(page, "Profile");
    const avatar = page.getByTestId("profile-avatar");
    await expect(avatar.getByTestId("avatar-initials")).toHaveText("TE");

    const saved = page.waitForResponse((r) => r.url().endsWith("/users/me/avatar") && r.request().method() === "PUT");
    await pickFile(page, { name: "moi.png", mimeType: "image/png", buffer: PNG });
    expect((await saved).ok()).toBeTruthy();
    await expect(avatar.getByTestId("avatar-image")).toBeVisible();

    // Shown wherever the user appears: the header shortcut on the other tabs too.
    await openTab(page, "Home");
    await expect(page.getByTestId("profile-header-button").first().getByTestId("avatar-image")).toBeVisible();

    await openTab(page, "Profile");
    await avatar.click();
    const removed = page.waitForResponse((r) => r.url().endsWith("/users/me/avatar") && r.request().method() === "PUT");
    await text(page, fr.profile.avatarRemoveShort).click();
    expect((await removed).ok()).toBeTruthy();
    await expect(avatar.getByTestId("avatar-initials")).toBeVisible();
    expect((await userApi.profile()).avatarUrl).toBeNull();
  });

  test("un format refusé affiche une erreur compréhensible", async ({ page, user }) => {
    await openAppAs(page, user);
    await openTab(page, "Profile");
    await pickFile(page, { name: "anim.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a....") });
    await expect(page.getByTestId("profile-avatar-error")).toHaveText(fr.profile.avatarUnsupportedType);
    await expect(page.getByTestId("profile-avatar").getByTestId("avatar-initials")).toBeVisible();
  });

  test("une photo trop lourde affiche une erreur compréhensible", async ({ page, user }) => {
    await openAppAs(page, user);
    await openTab(page, "Profile");
    const big = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]);
    await pickFile(page, { name: "grosse.png", mimeType: "image/png", buffer: big });
    await expect(page.getByTestId("profile-avatar-error")).toHaveText(fr.profile.avatarTooLarge);
  });
});
