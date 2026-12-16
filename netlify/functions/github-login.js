"use strict";

const {
  STATE_TTL_SECONDS,
  cookieNames,
  createState,
  readConfig,
  redirectResponse,
  serializeCookie
} = require("../lib/auth");

exports.handler = async event => {
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, headers: { Allow: "GET", "Cache-Control": "no-store" }, body: "Method not allowed." };
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return {
      statusCode: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff"
      },
      body: "ورود با GitHub هنوز برای این سایت پیکربندی نشده است."
    };
  }

  const state = createState();
  const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
  authorizationUrl.searchParams.set("client_id", config.clientId);
  authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizationUrl.searchParams.set("scope", "read:user");
  authorizationUrl.searchParams.set("allow_signup", "true");
  authorizationUrl.searchParams.set("state", state);

  const stateCookie = serializeCookie(
    cookieNames(config.secureCookies).state,
    state,
    STATE_TTL_SECONDS,
    config.secureCookies
  );
  return redirectResponse(authorizationUrl.toString(), [stateCookie]);
};
