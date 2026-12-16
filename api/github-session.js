"use strict";

const { jsonResponse, readConfig, sessionCookie } = require("../lib/auth");

module.exports = async (request, response) => {
  if (request.method !== "GET") {
    return jsonResponse(response, 405, { error: "Method not allowed." }, { Allow: "GET" });
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return jsonResponse(response, 503, { error: "GitHub sign-in is not configured." });
  }

  const user = sessionCookie(request, config);
  return jsonResponse(response, 200, { user });
};
