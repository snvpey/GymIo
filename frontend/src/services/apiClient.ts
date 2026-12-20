/**
 * Thin HTTP client shared by every domain service (auth, workouts, ...).
 * Contains no business rules — the backend is the source of truth; this
 * layer only handles transport (base URL, auth header, error unwrapping).
 */

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api";

export interface ApiProblem {
  title?: string;
  detail?: string;
  status?: number;
  errorCode?: string;
  // Present only for errorCode "validation.failed" - one "field: reason" string per invalid field.
  fieldErrors?: string[];
}

export class ApiError extends Error {
  constructor(public problem: ApiProblem) {
    super(problem.detail ?? problem.title ?? "Request failed");
  }
}

// Set by the auth store once a session exists. Pure indirection — apiClient
// still has no notion of what a "session" is, it just attaches a header.
let authTokenProvider: (() => string | null) | null = null;

export function setAuthTokenProvider(provider: (() => string | null) | null): void {
  authTokenProvider = provider;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = authTokenProvider?.() ?? null;
  // A FormData body (file uploads - see uploadFile below) must NOT get an explicit
  // "Content-Type": fetch sets "multipart/form-data; boundary=..." itself, and a boundary-less
  // "application/json" override would make the server unable to parse the multipart body at all.
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const problem: ApiProblem = await response.json().catch(() => ({}));
    // Not every error body is a ProblemDetail (proxy pages, empty 502s...) - keep the real HTTP
    // status anyway so callers like the offline queue can tell retryable from final failures.
    throw new ApiError({ ...problem, status: problem.status ?? response.status });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/**
 * Fire-and-forget request on a cheap public endpoint, only to wake the backend up early. GYM-197:
 * /auth/warmup also runs one small query on the users table, so the database side of the sign-in
 * is ready too. The answer and any error are ignored.
 */
export function warmUpBackend(): void {
  if (typeof fetch !== "function") return;
  fetch(`${API_BASE_URL}/auth/warmup`).catch(() => {});
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "DELETE", ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }),
  // Used for file uploads (exercise photo/video, profile avatar) - callers build the FormData
  // themselves (see mediaService.ts) since the "file" field name/shape is the only thing that varies.
  uploadFile: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
};
