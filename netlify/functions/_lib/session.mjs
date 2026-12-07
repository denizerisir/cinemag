import crypto from "node:crypto";
import { getEnvValue } from "./env.mjs";

export const COOKIE_NAME = "cinemag_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 saat

function getAuthSecret() {
  const secret = getEnvValue("AUTH_SECRET");
  if (secret && secret.length >= 16) {
    return secret;
  }
  return "cinemag_local_dev_fallback_secret_change_in_netlify_env";
}

function toBase64Url(input) {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromBase64Url(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64").toString("utf8");
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSession(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    email: user.email,
    name: user.name,
    role: user.role || "editor",
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifySession(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return null;
  }
  const [encoded, providedSig] = token.split(".");
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  if (!safeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded));
    const now = Math.floor(Date.now() / 1000);
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < now) {
      return null;
    }
    return {
      email: parsed.email,
      name: parsed.name,
      role: parsed.role || "editor",
      exp: parsed.exp
    };
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = req.headers.get("cookie") || "";
  const map = {};
  header.split(";").forEach(pair => {
    const idx = pair.indexOf("=");
    if (idx > 0) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      map[key] = decodeURIComponent(val);
    }
  });
  return map;
}

export function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySession(token);
}

export function buildSessionCookie(token, req, maxAge = SESSION_TTL_SECONDS) {
  const isHttps =
    (req.url || "").startsWith("https://") ||
    req.headers.get("x-forwarded-proto") === "https";
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`
  ];
  if (isHttps) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  return new Response(JSON.stringify(body), { status, headers });
}
