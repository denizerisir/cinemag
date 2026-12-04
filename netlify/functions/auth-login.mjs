import crypto from "node:crypto";
import { getEnvValue } from "./_lib/env.mjs";
import { buildSessionCookie, jsonResponse, safeEqual, signSession } from "./_lib/session.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function verifyPassword(inputPassword) {
  const configuredHash = getEnvValue("ADMIN_PASSWORD_HASH");
  if (configuredHash) {
    const digest = crypto.createHash("sha256").update(String(inputPassword)).digest("hex");
    return safeEqual(digest, configuredHash.trim());
  }
  const configuredPlain = getEnvValue("ADMIN_PASSWORD");
  if (!configuredPlain) return false;
  return safeEqual(inputPassword, configuredPlain);
}

export default async function handler(req) {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST isteği desteklenir." }, 405);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Geçersiz JSON istek gövdesi." }, 400);
  }

  const mode = body?.mode === "demo" ? "demo" : "credentials";

  if (mode === "demo") {
    const allowDemo = getEnvValue("ALLOW_DEMO_LOGIN", "true").toLowerCase() !== "false";
    if (!allowDemo) {
      return jsonResponse({ error: "Misafir önizleme girişi yönetici tarafından kapatılmıştır." }, 403);
    }
    const guestUser = {
      email: "misafir@cinemag.app",
      name: "Misafir (Salt Önizleme)",
      role: "viewer"
    };
    const token = signSession(guestUser);
    return jsonResponse(
      { authenticated: true, user: guestUser },
      200,
      { "Set-Cookie": buildSessionCookie(token, req) }
    );
  }

  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");

  if (!email || !EMAIL_RE.test(email)) {
    return jsonResponse({ error: "Lütfen geçerli bir e posta adresi girin." }, 400);
  }
  if (!password || password.length < 6) {
    return jsonResponse({ error: "Şifre en az 6 karakter olmalıdır." }, 400);
  }

  const expectedEmail = getEnvValue("ADMIN_EMAIL").toLowerCase();
  if (!expectedEmail || (!getEnvValue("ADMIN_PASSWORD") && !getEnvValue("ADMIN_PASSWORD_HASH"))) {
    return jsonResponse(
      { error: "Sunucu giriş ortam değişkenleri (ADMIN_EMAIL / ADMIN_PASSWORD) tanımlı değil." },
      503
    );
  }
  const emailMatches = safeEqual(email, expectedEmail);
  const passwordMatches = verifyPassword(password);

  if (!emailMatches || !passwordMatches) {
    return jsonResponse({ error: "E posta adresi veya şifre hatalı." }, 401);
  }

  const user = {
    email: expectedEmail,
    name: getEnvValue("ADMIN_NAME", "Editör"),
    role: "editor"
  };

  const token = signSession(user);
  return jsonResponse(
    { authenticated: true, user },
    200,
    { "Set-Cookie": buildSessionCookie(token, req) }
  );
}
