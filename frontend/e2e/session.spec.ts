import type { Page } from "@playwright/test";
import type { GymioApi, SessionDetail } from "./support/api";
import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";
import { tr } from "./support/i18n";

/** Workouts > the seeded workout's sheet > "Commencer", returns the session the backend opened. */
async function startSession(page: Page, userApi: GymioApi, workoutName: string): Promise<SessionDetail> {
  await tab(page, "Workouts").click();
  await expect(text(page, workoutName)).toBeVisible();
  // GYM-150: the list rows open the workout sheet, "Commencer" lives there.
  await text(page, workoutName).click();
  const started = page.waitForResponse((r) => r.url().endsWith("/workout-sessions") && r.request().method() === "POST");
  await text(page, fr.workouts.startSession).click();
  expect((await started).ok()).toBeTruthy();
  await expect(page.getByTestId("session-minimize")).toBeVisible();

  const session = await userApi.currentSession();
  expect(session, "a session should be IN_PROGRESS after start").toBeDefined();
  return session!;
}

function setRow(page: Page, exerciseCode: string, row: number) {
  return page.getByTestId(`session-exercise-${exerciseCode}`).getByTestId(`set-row-${row}`);
}

function waitForSetCall(page: Page, method: "POST" | "PUT" | "DELETE") {
  return page.waitForResponse((r) => /\/sets(\/[^/]+)?$/.test(new URL(r.url()).pathname) && r.request().method() === method);
}

test.describe("Séance", () => {
  test("démarrer une séance, ajouter / modifier / supprimer une série", async ({ page, user, userApi, workout }) => {
    await openAppAs(page, user);
    const session = await startSession(page, userApi, workout.name);
    const [first] = workout.exercises;
    const row = setRow(page, first.code, 1);

    // Ajouter : 40 kg x 10
    await row.getByTestId("set-weight-input").fill("40");
    await row.getByTestId("set-value-input").fill("10");
    let call = waitForSetCall(page, "POST");
    await row.getByTestId("set-check-button").click();
    expect((await call).ok()).toBeTruthy();
    let stored = (await userApi.session(session.id)).exercises.find((e) => e.exerciseId === first.id)!;
    expect(stored.sets).toHaveLength(1);
    expect(stored.sets[0]).toMatchObject({ externalLoadKg: 40, repetitions: 10 });

    // Modifier : 12 répétitions, revalidées avec la coche (même série, pas de doublon)
    await row.getByTestId("set-value-input").fill("12");
    call = waitForSetCall(page, "PUT");
    await row.getByTestId("set-check-button").click();
    expect((await call).ok()).toBeTruthy();
    stored = (await userApi.session(session.id)).exercises.find((e) => e.exerciseId === first.id)!;
    expect(stored.sets).toHaveLength(1);
    expect(stored.sets[0]).toMatchObject({ externalLoadKg: 40, repetitions: 12 });

    // Supprimer : coche sur une série validée et inchangée
    call = waitForSetCall(page, "DELETE");
    await row.getByTestId("set-check-button").click();
    expect((await call).ok()).toBeTruthy();
    stored = (await userApi.session(session.id)).exercises.find((e) => e.exerciseId === first.id)!;
    expect(stored.sets).toHaveLength(0);
  });

  test("exercice non réalisé : aucune série, pas une série à 0, puis consultation Performance", async ({
    page,
    user,
    userApi,
    workout,
  }) => {
    await openAppAs(page, user);
    const session = await startSession(page, userApi, workout.name);
    const [done, skipped] = workout.exercises;

    const row = setRow(page, done.code, 1);
    await row.getByTestId("set-weight-input").fill("50");
    await row.getByTestId("set-value-input").fill("8");
    const created = waitForSetCall(page, "POST");
    await row.getByTestId("set-check-button").click();
    expect((await created).ok()).toBeTruthy();

    // Terminer sans rien saisir sur le 2e exercice
    const completed = page.waitForResponse((r) => r.url().endsWith(`/workout-sessions/${session.id}/complete`));
    await text(page, fr.session.complete).click();
    expect((await completed).ok()).toBeTruthy();

    // GYM-150: the end-of-session screen, then back to the list.
    await expect(page.getByTestId("session-finished")).toBeVisible();
    await page.getByTestId("session-finished-done").click();

    const stored = await userApi.session(session.id);
    expect(stored.status).toBe("COMPLETED");
    const doneStored = stored.exercises.find((e) => e.exerciseId === done.id)!;
    const skippedStored = stored.exercises.find((e) => e.exerciseId === skipped.id);
    expect(doneStored.sets).toHaveLength(1);
    // Besoin : un exercice non réalisé n'a aucune série (il n'est pas enregistré comme 0 rép / 0 kg).
    expect(skippedStored?.sets ?? []).toHaveLength(0);

    // Performance > Activité : la séance terminée est comptée
    await tab(page, "Performance").click();
    const performance = page.getByTestId("performance-screen");
    await performance.getByText(fr.performance.tabActivity, { exact: true }).click();
    await expect(performance.getByText(tr(fr.performance.frequencyCount_one, { count: 1 })).first()).toBeVisible();
  });
});
