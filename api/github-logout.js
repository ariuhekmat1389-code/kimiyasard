"use strict";

const { clearCookie, cookieNames, getHeader, jsonResponse, readConfig } = require("../lib/auth");

module.exports = async (request, response) => {
  if (request.method !== "POST") {
    return jsonResponse(response, 405, { error: "Method not allowed." }, { Allow: "POST" });
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return jsonResponse(response, 503, { error: "GitHub sign-in is not configured." });
  }

  if (getHeader(request, "origin") !== config.siteOrigin) {
    return jsonResponse(response, 403, { error: "Request origin is not allowed." });
  }

  const sessionCookie = clearCookie(cookieNames(config.secureCookies).session, config.secureCookies);
  return jsonResponse(response, 200, { ok: true }, {}, [sessionCookie]);
};
