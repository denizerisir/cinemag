import { buildSessionCookie, jsonResponse } from "./_lib/session.mjs";

export default async function handler(req) {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST isteği desteklenir." }, 405);
  }
  return jsonResponse(
    { authenticated: false, message: "Oturum güvenli biçimde sonlandırıldı." },
    200,
    { "Set-Cookie": buildSessionCookie("", req, 0) }
  );
}
