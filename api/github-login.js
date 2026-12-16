"use strict";

const auth = require("../lib/auth");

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

  const state = auth.createState();
  const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
  authorizationUrl.searchParams.set("client_id", config.clientId);
  authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizationUrl.searchParams.set("scope", "read:user");
  authorizationUrl.searchParams.set("allow_signup", "true");
  authorizationUrl.searchParams.set("state", state);

  const stateCookie = auth.serializeCookie(
    auth.cookieNames(config.secureCookies).state,
    state,
    auth.STATE_TTL_SECONDS,
    config.secureCookies
  );
  return auth.redirectResponse(response, authorizationUrl.toString(), [stateCookie]);
};
