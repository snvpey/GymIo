import { APIRequestContext, expect } from "@playwright/test";
import { API_URL } from "./env";

/**
 * Direct REST calls used to set up test data and to check what the backend
 * (the source of truth) actually stored. UI steps stay in the specs; this file
 * only seeds and verifies.
 */

export interface TestUser {
  email: string;
  password: string;
  displayName: string;
  firstName: string;
  lastName: string;
  token: string;
}

export interface SessionSet {
  id: string;
  repetitions: number | null;
  durationSeconds: number | null;
  externalLoadKg: number | null;
}

export interface SessionExercise {
  sessionExerciseId: string;
  exerciseId: string;
  exerciseCode: string;
  exerciseName: string;
  sets: SessionSet[];
}

export interface SessionDetail {
  id: string;
  workoutName: string;
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  exercises: SessionExercise[];
}

export interface CatalogExercise {
  id: string;
  code: string;
  name: string;
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Credentials for a user that does not exist yet (unique per call). */
export function newUserCredentials() {
  const suffix = uniqueSuffix();
  return {
    email: `e2e.${suffix}@gymio.test`,
    password: "E2e-Passw0rd!",
    displayName: `e2e${suffix}`,
    firstName: "Test",
    lastName: "E2E",
  };
}

export class GymioApi {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string | null = null,
  ) {}

  withToken(token: string): GymioApi {
    return new GymioApi(this.request, token);
  }

  private headers(): Record<string, string> {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {};
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(`${API_URL}${path}`, { headers: this.headers() });
    expect(response.ok(), `GET ${path} -> ${response.status()}`).toBeTruthy();
    return (await response.json()) as T;
  }

  async send<T>(method: "POST" | "PUT" | "DELETE", path: string, data?: unknown): Promise<T> {
    const response = await this.request.fetch(`${API_URL}${path}`, { method, headers: this.headers(), data });
    expect(response.ok(), `${method} ${path} -> ${response.status()} ${await response.text()}`).toBeTruthy();
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  /** Registers a new user through the API and accepts the terms, so the app opens straight on the tabs. */
  async createUser(): Promise<TestUser> {
    const credentials = newUserCredentials();
    const auth = await this.send<{ accessToken: string }>("POST", "/auth/register", {
      ...credentials,
      sex: null,
      birthDate: null,
      weightKg: 80,
      heightCm: 180,
      declaredLevel: "BEGINNER",
      phoneNumber: null,
      // Weight/height are refused without the explicit BODY_DATA consent (KAN-106).
      bodyDataConsent: true,
    });
    const user: TestUser = { ...credentials, token: auth.accessToken };
    await this.withToken(user.token).send("PUT", "/privacy/consents/TERMS_AND_CONDITIONS", { granted: true });
    return user;
  }

  async loginStatus(identifier: string, password: string): Promise<number> {
    const response = await this.request.post(`${API_URL}/auth/login`, { data: { identifier, password } });
    return response.status();
  }

  /** Two catalog exercises measured in weight + reps, so a set row shows "kg" + "rép.". */
  async findWeightedRepsExercises(count: number): Promise<CatalogExercise[]> {
    const page = await this.get<{ content: CatalogExercise[] }>(
      `/exercises?measurementProfile=WEIGHTED_REPS&page=0&size=${Math.max(count, 10)}`,
    );
    expect(page.content.length, "catalog should contain WEIGHTED_REPS exercises").toBeGreaterThanOrEqual(count);
    return page.content.slice(0, count);
  }

  async createWorkout(name: string, exercises: CatalogExercise[]): Promise<{ id: string; name: string }> {
    return this.send("POST", "/workouts", {
      name,
      description: null,
      estimatedDurationMinutes: 30,
      exercises: exercises.map((e) => ({ exerciseId: e.id, targetSets: 1, targetReps: 10, restSeconds: 60 })),
    });
  }

  async currentSession(): Promise<SessionDetail | undefined> {
    const response = await this.request.get(`${API_URL}/workout-sessions/current`, { headers: this.headers() });
    expect(response.ok()).toBeTruthy();
    const body = await response.text();
    return body ? (JSON.parse(body) as SessionDetail) : undefined;
  }

  async session(id: string): Promise<SessionDetail> {
    return this.get<SessionDetail>(`/workout-sessions/${id}`);
  }

  async profile(): Promise<{ avatarUrl: string | null }> {
    return this.get<{ avatarUrl: string | null }>("/users/me");
  }
}
