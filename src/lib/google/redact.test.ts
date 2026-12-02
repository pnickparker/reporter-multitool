import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { REDACTED, redactGoogleError } from "./redact.ts";

const FAKE_REFRESH = "1//fake-refresh-token-for-tests";
const FAKE_ACCESS = "ya29.fake-access-token";

/** The shape of the error that leaked: a failed token refresh, with the form body in both config.data and config.body. */
function refreshError() {
  const form = () =>
    new URLSearchParams({ refresh_token: FAKE_REFRESH, client_id: "public-client-id", client_secret: "s", grant_type: "refresh_token" });
  const config = {
    method: "POST",
    url: new URL("https://oauth2.googleapis.com/token"),
    headers: new Headers({ Authorization: `Bearer ${FAKE_ACCESS}` }),
    data: form(),
    body: form(),
  };
  return { config, response: { config: { ...config, data: form(), body: form() }, data: { error: "invalid_client" }, bodyUsed: true } };
}

test("a failed token refresh no longer shows the refresh token anywhere in the logged error", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const err = redactGoogleError(refreshError() as any);
  const printed = inspect(err, { depth: 10 });
  assert.ok(!printed.includes(FAKE_REFRESH), "refresh token still printed");
  assert.ok(!printed.includes(FAKE_ACCESS), "access token still printed");
  assert.ok(!printed.includes("Bearer"), "sign-in header still printed");
  // Still useful for diagnosis: the public client id and Google's reason stay.
  assert.ok(printed.includes("public-client-id"));
  assert.ok(printed.includes("invalid_client"));
});

test("tokens in a JSON body, a plain object, a response body or the address are hidden too", () => {
  const err = {
    config: {
      url: new URL(`https://example.test/x?access_token=${FAKE_ACCESS}&fields=id`),
      data: JSON.stringify({ refresh_token: FAKE_REFRESH, name: "clip.mp4" }),
      body: { code: "4/auth-code", nested: { access_token: FAKE_ACCESS } },
      headers: new Headers(),
    },
    response: { data: { access_token: FAKE_ACCESS, expires_in: 3599 }, bodyUsed: true },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out = redactGoogleError(err as any) as any;
  const printed = inspect(out, { depth: 10 });
  assert.ok(!printed.includes(FAKE_REFRESH));
  assert.ok(!printed.includes(FAKE_ACCESS));
  assert.ok(!printed.includes("4/auth-code"));
  assert.equal(out.body?.code ?? out.config.body.code, REDACTED);
  assert.equal(out.config.url.searchParams.get("fields"), "id");
  assert.ok(printed.includes("clip.mp4"));
});
