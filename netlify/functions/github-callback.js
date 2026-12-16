"use strict";

const {
  clearCookie,
  cookieNames,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getCookie,
  readConfig,
  redirectResponse,
  serializeCookie,
  siteRedirect,
  statesMatch,
  textResponse
} = require("../lib/auth");

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

exports.handler = async event => {
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, headers: { Allow: "GET", "Cache-Control": "no-store" }, body: "Method not allowed." };
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return textResponse(503, "ورود با GitHub هنوز برای این سایت پیکربندی نشده است.");
  }

  const names = cookieNames(config.secureCookies);
  const stateCookie = getCookie(event, names.state);
  const query = event.queryStringParameters || {};
  const stateCookieRemoval = clearCookie(names.state, config.secureCookies);

  if (!statesMatch(stateCookie, query.state)) {
    return redirectResponse(siteRedirect(config, "invalid"), [stateCookieRemoval]);
  }
  if (query.error) {
    const result = query.error === "access_denied" ? "cancelled" : "failed";
    return redirectResponse(siteRedirect(config, result), [stateCookieRemoval]);
  }
  if (typeof query.code !== "string" || !query.code || query.code.length > 2048) {
    return redirectResponse(siteRedirect(config, "failed"), [stateCookieRemoval]);
  }

  try {
    const tokenResponse = await fetchWithTimeout("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Kimiyasard"
      },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: query.code,
        redirect_uri: config.redirectUri
      })
    });
    if (!tokenResponse.ok) throw new Error("GitHub token exchange failed.");
    const tokenResult = await tokenResponse.json();
    if (typeof tokenResult.access_token !== "string" || tokenResult.error) {
      throw new Error("GitHub did not return an access token.");
    }

    const profileResponse = await fetchWithTimeout("https://api.github.com/user", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${tokenResult.access_token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Kimiyasard"
      }
    });
    if (!profileResponse.ok) throw new Error("GitHub profile lookup failed.");
    const profile = await profileResponse.json();
    if (!Number.isSafeInteger(profile.id) || profile.id < 1 ||
        typeof profile.login !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(profile.login)) {
      throw new Error("GitHub returned an invalid profile.");
    }

    let avatarUrl = "";
    if (typeof profile.avatar_url === "string") {
      try {
        const avatar = new URL(profile.avatar_url);
        if (avatar.protocol === "https:" && avatar.hostname === "avatars.githubusercontent.com") {
          avatarUrl = avatar.toString();
        }
      } catch {
        avatarUrl = "";
      }
    }

    const user = {
      id: profile.id,
      login: profile.login,
      name: typeof profile.name === "string" ? profile.name.slice(0, 100) : "",
      avatarUrl
    };
    const session = createSessionToken(user, config.sessionSecret);
    const sessionCookie = serializeCookie(
      names.session,
      session,
      SESSION_TTL_SECONDS,
      config.secureCookies
    );
    return redirectResponse(siteRedirect(config, "success"), [sessionCookie, stateCookieRemoval]);
  } catch {
    return redirectResponse(siteRedirect(config, "failed"), [stateCookieRemoval]);
  }
};
