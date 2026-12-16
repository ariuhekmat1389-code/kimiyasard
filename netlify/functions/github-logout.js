"use strict";

const { clearCookie, cookieNames, getHeader, jsonResponse, readConfig } = require("../lib/auth");

exports.handler = async event => {
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." }, { Allow: "POST" });
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return jsonResponse(503, { error: "GitHub sign-in is not configured." });
  }

  if (getHeader(event, "origin") !== config.siteOrigin) {
    return jsonResponse(403, { error: "Request origin is not allowed." });
  }

  const sessionCookie = clearCookie(cookieNames(config.secureCookies).session, config.secureCookies);
  return jsonResponse(200, { ok: true }, {}, [sessionCookie]);
};
