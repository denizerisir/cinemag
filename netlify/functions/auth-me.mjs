import { getAuthenticatedUser, jsonResponse } from "./_lib/session.mjs";
import { getEnvValue } from "./_lib/env.mjs";

export default async function handler(req) {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Yalnızca GET isteği desteklenir." }, 405);
  }

  const user = getAuthenticatedUser(req);
  const geminiConfigured = Boolean(getEnvValue("GEMINI_API_KEY"));
  const allowDemo = getEnvValue("ALLOW_DEMO_LOGIN", "true").toLowerCase() !== "false";

  if (!user) {
    return jsonResponse({ authenticated: false, geminiConfigured, allowDemo }, 401);
  }

  return jsonResponse({ authenticated: true, user, geminiConfigured, allowDemo }, 200);
}
