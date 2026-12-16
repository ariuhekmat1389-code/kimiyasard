"use strict";

const { jsonResponse, readConfig, sessionCookie } = require("../lib/auth");

exports.handler = async event => {
  if (event.httpMethod !== "GET") {
    return jsonResponse(405, { error: "Method not allowed." }, { Allow: "GET" });
  }

  let config;
  try {
    config = readConfig();
  } catch {
    return jsonResponse(503, { error: "GitHub sign-in is not configured." });
  }

  const user = sessionCookie(event, config);
  return jsonResponse(200, { user });
};
