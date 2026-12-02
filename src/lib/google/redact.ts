/**
 * Keeps Google sign-in keys out of error logs. When a Google call fails, the error carries the request that was
 * sent; Google's own redactor hides the client secret but leaves the refresh token (the long-lived key to the
 * connected Drive), access tokens and sign-in codes in plain text, and the server prints the whole error. This
 * replaces Google's redactor and hides all of them, plus sign-in headers. Set once on the sign-in client, so it covers token refreshes
 * and every Drive call made through it.
 */

export const REDACTED = "[redacted]";

/** Field names whose values are keys or codes, wherever they appear in a request or response. */
const SECRET_KEYS = new Set([
  "refresh_token",
  "access_token",
  "id_token",
  "code",
  "client_secret",
  "assertion",
  "token",
]);

/** The part of a failed request's error that gaxios hands its `errorRedactor`. */
interface ErrorData {
  config?: unknown;
  response?: unknown;
}

function scrubHeaders(headers: unknown) {
  if (!(headers instanceof Headers)) return;
  for (const key of [...headers.keys()]) {
    if (/^(authorization|authentication|cookie|set-cookie)$/i.test(key) || /secret|token/i.test(key)) headers.set(key, REDACTED);
  }
}

function isFormLike(obj: object): obj is URLSearchParams | FormData {
  return obj instanceof URLSearchParams || (typeof FormData !== "undefined" && obj instanceof FormData);
}

function scrubString(text: string): string {
  // Form-encoded or JSON text: blank out the value after any secret field name.
  return text
    .replace(/((?:^|[?&])(?:refresh_token|access_token|id_token|code|client_secret|assertion|token)=)[^&\s]*/gi, `$1${REDACTED}`)
    .replace(/("(?:refresh_token|access_token|id_token|code|client_secret|assertion|token)"\s*:\s*)"[^"]*"/gi, `$1"${REDACTED}"`);
}

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === "string") return scrubString(value);
  if (typeof value !== "object") return value;
  if (isFormLike(value)) {
    for (const key of [...new Set([...value.keys()])]) {
      if (SECRET_KEYS.has(key.toLowerCase())) value.set(key, REDACTED);
    }
    return value;
  }
  if (value instanceof URL) {
    for (const key of [...value.searchParams.keys()]) {
      if (SECRET_KEYS.has(key.toLowerCase())) value.searchParams.set(key, REDACTED);
    }
    return value;
  }
  if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (SECRET_KEYS.has(key.toLowerCase()) && record[key] !== undefined) record[key] = REDACTED;
      else record[key] = scrub(record[key], depth + 1);
    }
  }
  return value;
}

function scrubConfig(config: unknown) {
  if (!config || typeof config !== "object") return;
  const c = config as Record<string, unknown>;
  for (const field of ["data", "body", "url"]) {
    if (field in c) c[field] = scrub(c[field]);
  }
  scrubHeaders(c.headers);
}

/** Shaped to be gaxios's `errorRedactor` option (it's handed the error and changes it in place). */
export function redactGoogleError<T extends ErrorData>(data: T): T {
  scrubConfig(data.config);
  if (data.response && typeof data.response === "object") {
    const response = data.response as Record<string, unknown>;
    scrubConfig(response.config);
    scrubHeaders(response.headers);
    if ("data" in response) response.data = scrub(response.data);
  }
  return data;
}
