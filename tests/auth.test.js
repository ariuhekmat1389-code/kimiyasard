"use strict";

const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const auth = require("../lib/auth");
const login = require("../api/github-login");
const callback = require("../api/github-callback");
const session = require("../api/github-session");
const logout = require("../api/github-logout");

const ENVIRONMENT = {
  GITHUB_CLIENT_ID: "test-client-id",
  GITHUB_CLIENT_SECRET: "test-client-secret",
  GITHUB_REDIRECT_URI: "https://kimiasar.ir/api/github-callback",
  SITE_URL: "https://kimiasar.ir",
  SESSION_SECRET: "test-session-secret-with-at-least-32-bytes"
};
const originalEnvironment = Object.fromEntries(
  Object.keys(ENVIRONMENT).map(key => [key, process.env[key]])
);

function configureEnvironment(overrides = {}) {
  Object.assign(process.env, ENVIRONMENT, overrides);
}

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(body) {
      this.body = body;
    }
  };
}

async function invoke(handler, request) {
  const response = createResponse();
  await handler(request, response);
  return response;
}

function cookieValue(cookie) {
  return cookie.split(";")[0].split("=")[1];
}

test("OAuth configuration enforces HTTPS, callback origin, and a strong session secret", () => {
  configureEnvironment();
  assert.equal(auth.readConfig().secureCookies, true);

  configureEnvironment({
    SITE_URL: "http://localhost:8888",
    GITHUB_REDIRECT_URI: "http://localhost:8888/api/github-callback"
  });
  assert.equal(auth.readConfig().secureCookies, false);

  configureEnvironment();
  process.env.GITHUB_REDIRECT_URI = "https://kimiasar.ir.attacker.invalid/api/github-callback";
  assert.throws(() => auth.readConfig());
  configureEnvironment();
  process.env.SESSION_SECRET = "too-short";
  assert.throws(() => auth.readConfig());
});

test("signed sessions reject tampering and expired payloads", () => {
  configureEnvironment();
  const user = { id: 123, login: "chem-student", name: "Student", avatarUrl: "" };
  const issuedAt = 1_800_000_000_000;
  const token = auth.createSessionToken(user, ENVIRONMENT.SESSION_SECRET, issuedAt);

  assert.deepEqual(auth.readSessionToken(token, ENVIRONMENT.SESSION_SECRET, issuedAt), user);
  assert.equal(auth.readSessionToken(`${token.slice(0, -1)}x`, ENVIRONMENT.SESSION_SECRET, issuedAt), null);
  assert.equal(auth.readSessionToken(token, ENVIRONMENT.SESSION_SECRET, issuedAt + 8 * 24 * 60 * 60 * 1000), null);
});

test("GitHub login redirects with a CSRF state cookie", async () => {
  configureEnvironment();
  const response = await invoke(login, { method: "GET", headers: {} });
  const authorizationUrl = new URL(response.headers.location);
  const [stateCookie] = response.headers["set-cookie"];

  assert.equal(response.statusCode, 302);
  assert.equal(authorizationUrl.origin, "https://github.com");
  assert.equal(authorizationUrl.searchParams.get("client_id"), ENVIRONMENT.GITHUB_CLIENT_ID);
  assert.equal(authorizationUrl.searchParams.get("scope"), "read:user");
  assert.equal(authorizationUrl.searchParams.get("state"), cookieValue(stateCookie));
  assert.match(stateCookie, /HttpOnly/);
  assert.match(stateCookie, /Secure/);
  assert.match(stateCookie, /SameSite=Lax/);
});

test("Vercel routes use Node responses and reject unsupported methods", async () => {
  configureEnvironment();
  const loginResponse = await invoke(login, { method: "POST", headers: {} });
  assert.equal(loginResponse.statusCode, 405);
  assert.equal(loginResponse.headers.allow, "GET");
  assert.equal(loginResponse.headers["cache-control"], "no-store");

  const sessionResponse = await invoke(session, { method: "POST", headers: {} });
  assert.equal(sessionResponse.statusCode, 405);
  assert.equal(sessionResponse.headers.allow, "GET");
  assert.deepEqual(JSON.parse(sessionResponse.body), { error: "Method not allowed." });
});

test("OAuth callback verifies state, exchanges the code, and creates a readable session", async () => {
  configureEnvironment();
  const loginResponse = await invoke(login, { method: "GET", headers: {} });
  const stateCookie = loginResponse.headers["set-cookie"][0];
  const state = cookieValue(stateCookie);
  const originalFetch = global.fetch;
  let fetchCount = 0;
  global.fetch = async url => {
    fetchCount++;
    if (String(url) === "https://github.com/login/oauth/access_token") {
      return { ok: true, json: async () => ({ access_token: "private-token" }) };
    }
    assert.equal(String(url), "https://api.github.com/user");
    return {
      ok: true,
      json: async () => ({
        id: 123,
        login: "chem-student",
        name: "Student",
        avatar_url: "https://avatars.githubusercontent.com/u/123"
      })
    };
  };

  try {
    const callbackResponse = await invoke(callback, {
      method: "GET",
      headers: { cookie: stateCookie.split(";")[0] },
      query: { code: "one-time-code", state }
    });

    assert.equal(callbackResponse.statusCode, 302);
    assert.equal(new URL(callbackResponse.headers.location).searchParams.get("github_auth"), "success");
    assert.equal(fetchCount, 2);

    const cookies = callbackResponse.headers["set-cookie"];
    const sessionCookie = cookies.find(cookie => cookie.startsWith("__Host-kimiasar_session="));
    assert.ok(sessionCookie);
    assert.match(sessionCookie, /HttpOnly/);
    assert.match(sessionCookie, /Secure/);
    assert.match(sessionCookie, /SameSite=Lax/);

    const sessionResponse = await invoke(session, {
      method: "GET",
      headers: { cookie: sessionCookie.split(";")[0] }
    });
    assert.equal(sessionResponse.statusCode, 200);
    assert.deepEqual(JSON.parse(sessionResponse.body).user, {
      id: 123,
      login: "chem-student",
      name: "Student",
      avatarUrl: "https://avatars.githubusercontent.com/u/123"
    });
  } finally {
    global.fetch = originalFetch;
  }
});

test("OAuth callback rejects a missing or mismatched state without contacting GitHub", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error("Fetch must not be called for an invalid state.");
  };
  try {
    const response = await invoke(callback, {
      method: "GET",
      headers: { cookie: "__Host-kimiasar_oauth_state=expected" },
      query: { code: "one-time-code", state: "attacker-value" }
    });
    assert.equal(new URL(response.headers.location).searchParams.get("github_auth"), "invalid");
  } finally {
    global.fetch = originalFetch;
  }
});

test("logout requires the configured origin and expires the session cookie", async () => {
  configureEnvironment();
  const blocked = await invoke(logout, {
    method: "POST",
    headers: { origin: "https://attacker.invalid" }
  });
  assert.equal(blocked.statusCode, 403);

  const response = await invoke(logout, {
    method: "POST",
    headers: { origin: ENVIRONMENT.SITE_URL }
  });
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["set-cookie"][0], /Max-Age=0/);
});

after(() => {
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
