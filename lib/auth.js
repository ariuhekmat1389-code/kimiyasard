"use strict";

const { createHmac, randomBytes, timingSafeEqual } = require("node:crypto");

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const STATE_TTL_SECONDS = 10 * 60;
const CALLBACK_PATH = "/api/github-callback";
const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

function isLocalhost(url) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

function readConfig() {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  const sessionSecret = process.env.SESSION_SECRET || "";
  const siteUrlValue = process.env.SITE_URL?.trim();
  const redirectUriValue = process.env.GITHUB_REDIRECT_URI?.trim();

  if (!clientId || !clientSecret || !siteUrlValue || !redirectUriValue) {
    throw new Error("Missing GitHub OAuth environment configuration.");
  }
  if (Buffer.byteLength(sessionSecret, "utf8") < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 bytes.");
  }

  let siteUrl;
  let redirectUri;
  try {
    siteUrl = new URL(siteUrlValue);
    redirectUri = new URL(redirectUriValue);
  } catch {
    throw new Error("Invalid GitHub OAuth URL configuration.");
  }

  if (
    siteUrl.username ||
    siteUrl.password ||
    siteUrl.search ||
    siteUrl.hash ||
    (siteUrl.pathname !== "/" && siteUrl.pathname !== "")
  ) {
    throw new Error("SITE_URL must be an origin without a path.");
  }
  if (redirectUri.username || redirectUri.password || redirectUri.search || redirectUri.hash) {
    throw new Error("GITHUB_REDIRECT_URI must not contain credentials or extra parameters.");
  }
  if (redirectUri.pathname !== CALLBACK_PATH || redirectUri.origin !== siteUrl.origin) {
    throw new Error("GitHub callback URL must match the configured site origin and callback path.");
  }

  const local = isLocalhost(siteUrl) && isLocalhost(redirectUri);
  if ((!local && (siteUrl.protocol !== "https:" || redirectUri.protocol !== "https:")) ||
      (local && (siteUrl.protocol !== "http:" || redirectUri.protocol !== "http:"))) {
    throw new Error("Use HTTPS in production and HTTP only on localhost.");
  }

  return {
    clientId,
    clientSecret,
    sessionSecret,
    siteOrigin: siteUrl.origin,
    redirectUri: redirectUri.toString(),
    secureCookies: siteUrl.protocol === "https:"
  };
}

function cookieNames(secure) {
  const prefix = secure ? "__Host-" : "";
  return {
    session: `${prefix}kimiasar_session`,
    state: `${prefix}kimiasar_oauth_state`
  };
}

function getHeader(request, name) {
  const headers = request.headers || {};
  const key = Object.keys(headers).find(header => header.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : "";
}

function getCookie(request, name) {
  const cookieHeader = getHeader(request, "cookie");
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return "";
}

function serializeCookie(name, value, maxAge, secure) {
  return [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : ""
  ].filter(Boolean).join("; ");
}

function clearCookie(name, secure) {
  return [
    `${name}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    secure ? "Secure" : ""
  ].filter(Boolean).join("; ");
}

function sendResponse(response, statusCode, body, headers = {}, cookies = []) {
  response.statusCode = statusCode;
  for (const [name, value] of Object.entries({
    ...BASE_HEADERS,
    ...headers
  })) {
    response.setHeader(name, value);
  }
  if (cookies.length) response.setHeader("Set-Cookie", cookies);
  response.end(body);
}

function jsonResponse(response, statusCode, body, headers = {}, cookies = []) {
  sendResponse(response, statusCode, JSON.stringify(body), {
    "Content-Type": "application/json; charset=utf-8",
    ...headers
  }, cookies);
}

function textResponse(response, statusCode, body, headers = {}) {
  sendResponse(response, statusCode, body, {
    "Content-Type": "text/plain; charset=utf-8",
    ...headers
  });
}

function redirectResponse(response, location, cookies = []) {
  sendResponse(response, 302, "", { Location: location }, cookies);
}

function siteRedirect(config, result) {
  const destination = new URL("/", config.siteOrigin);
  if (result) destination.searchParams.set("github_auth", result);
  return destination.toString();
}

function sign(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function createSessionToken(user, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    user,
    exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS
  })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

function readSessionToken(token, secret, now = Date.now()) {
  if (typeof token !== "string" || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const expected = Buffer.from(sign(parts[0], secret));
  const supplied = Buffer.from(parts[1]);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

  try {
    const session = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (!session || !Number.isInteger(session.exp) || session.exp <= Math.floor(now / 1000)) return null;
    const user = session.user;
    if (!user || !Number.isSafeInteger(user.id) || user.id < 1 ||
        typeof user.login !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(user.login)) return null;
    return {
      id: user.id,
      login: user.login,
      name: typeof user.name === "string" ? user.name : "",
      avatarUrl: typeof user.avatarUrl === "string" ? user.avatarUrl : ""
    };
  } catch {
    return null;
  }
}

function createState() {
  return randomBytes(32).toString("base64url");
}

function statesMatch(expected, supplied) {
  if (typeof expected !== "string" || typeof supplied !== "string") return false;
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  if (expectedBytes.length !== suppliedBytes.length) return false;
  return timingSafeEqual(expectedBytes, suppliedBytes);
}

function sessionCookie(request, config) {
  const name = cookieNames(config.secureCookies).session;
  const token = getCookie(request, name);
  return readSessionToken(token, config.sessionSecret);
}

module.exports = {
  CALLBACK_PATH,
  SESSION_TTL_SECONDS,
  STATE_TTL_SECONDS,
  clearCookie,
  cookieNames,
  createSessionToken,
  createState,
  getCookie,
  getHeader,
  jsonResponse,
  readConfig,
  readSessionToken,
  redirectResponse,
  sendResponse,
  serializeCookie,
  sessionCookie,
  siteRedirect,
  statesMatch,
  textResponse
};
