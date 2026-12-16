"use strict";

const auth = require("../lib/auth");

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = async (request, response) => {
  if (request.method !== "GET") {
    return auth.textResponse(response, 405, "Method not allowed.", { Allow: "GET" });
  }

  let config;
  try {
    config = auth.readConfig();
  } catch {
    return auth.textResponse(response, 503, "ورود با GitHub هنوز برای این سایت پیکربندی نشده است.");
  }

  const names = auth.cookieNames(config.secureCookies);
  const stateCookie = auth.getCookie(request, names.state);
  const query = request.query || {};
  const stateCookieRemoval = auth.clearCookie(names.state, config.secureCookies);

  if (!auth.statesMatch(stateCookie, query.state)) {
    return auth.redirectResponse(response, auth.siteRedirect(config, "invalid"), [stateCookieRemoval]);
  }
  if (query.error) {
    const result = query.error === "access_denied" ? "cancelled" : "failed";
    return auth.redirectResponse(response, auth.siteRedirect(config, result), [stateCookieRemoval]);
  }
  if (typeof query.code !== "string" || !query.code || query.code.length > 2048) {
    return auth.redirectResponse(response, auth.siteRedirect(config, "failed"), [stateCookieRemoval]);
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
    const session = auth.createSessionToken(user, config.sessionSecret);
    const sessionCookie = auth.serializeCookie(
      names.session,
      session,
      auth.SESSION_TTL_SECONDS,
      config.secureCookies
    );
    return auth.redirectResponse(response, auth.siteRedirect(config, "success"), [sessionCookie, stateCookieRemoval]);
  } catch {
    return auth.redirectResponse(response, auth.siteRedirect(config, "failed"), [stateCookieRemoval]);
  }
};
