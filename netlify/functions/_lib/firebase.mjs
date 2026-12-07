import crypto from "node:crypto";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const FIREBASE_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/firebase.database"
].join(" ");

let cachedToken = {
  cacheKey: "",
  accessToken: "",
  expiresAt: 0
};

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function normalizePrivateKey(rawKey) {
  return String(rawKey || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n");
}

export function createServiceAccountJwt({ clientEmail, privateKey, nowSec = Math.floor(Date.now() / 1000) }) {
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: FIREBASE_SCOPES,
      aud: TOKEN_ENDPOINT,
      iat: nowSec,
      exp: nowSec + 3600
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(normalizePrivateKey(privateKey)));
  return `${unsigned}.${signature}`;
}

async function getFirebaseAccessToken({ clientEmail, privateKey }) {
  const now = Date.now();
  const cacheKey = `${clientEmail}::${String(privateKey || "").slice(0, 32)}`;
  if (cachedToken.accessToken && cachedToken.cacheKey === cacheKey && cachedToken.expiresAt > now + 60000) {
    return cachedToken.accessToken;
  }

  const assertion = createServiceAccountJwt({ clientEmail, privateKey });
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });

  const resp = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  const json = await resp.json().catch(() => null);
  if (!resp.ok || !json?.access_token) {
    throw new Error(json?.error_description || json?.error || `Firebase OAuth2 hatası (HTTP ${resp.status})`);
  }

  const expiresInSec = Number(json.expires_in) || 3600;
  cachedToken = {
    cacheKey,
    accessToken: json.access_token,
    expiresAt: now + expiresInSec * 1000
  };
  return json.access_token;
}

function buildFirebaseEndpoint(databaseUrl, dbSecret = "") {
  const cleanBase = String(databaseUrl || "").trim().replace(/\/+$/g, "");
  // Firebase RTDB keys cannot contain '.', so '.data/cinemag.json' is mirrored at '/data/cinemag.json'
  const endpoint = `${cleanBase}/data/cinemag.json`;
  if (dbSecret) {
    return `${endpoint}?auth=${encodeURIComponent(dbSecret)}`;
  }
  return endpoint;
}

async function buildAuthRequest(config) {
  if (config.clientEmail && config.privateKey) {
    const token = await getFirebaseAccessToken({
      clientEmail: config.clientEmail,
      privateKey: config.privateKey
    });
    return {
      url: buildFirebaseEndpoint(config.databaseUrl),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      }
    };
  }

  return {
    url: buildFirebaseEndpoint(config.databaseUrl, config.databaseSecret || ""),
    headers: { "Content-Type": "application/json" }
  };
}

export async function readFirebaseDB(config) {
  const { url, headers } = await buildAuthRequest(config);
  const resp = await fetch(url, { method: "GET", headers });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Firebase okuma hatası (HTTP ${resp.status}): ${errText.slice(0, 160)}`);
  }
  const data = await resp.json().catch(() => null);
  if (!data || typeof data !== "object") return null;

  return {
    articles: Array.isArray(data.articles) ? data.articles : [],
    archive_records: Array.isArray(data.archive_records) ? data.archive_records : [],
    ig_drafts: Array.isArray(data.ig_drafts) ? data.ig_drafts : [],
    sync_logs: Array.isArray(data.sync_logs) ? data.sync_logs : [],
    restore_logs: Array.isArray(data.restore_logs) ? data.restore_logs : [],
    settings: data.settings || {
      backendUrl: "/api/refresh",
      lastSyncAt: null,
      autoUpdateDisabled: true
    },
    updatedAt: data.updatedAt || null,
    updatedBy: data.updatedBy || null
  };
}

export async function writeFirebaseDB(config, dbPayload, updatedAt, updatedBy) {
  const { url, headers } = await buildAuthRequest(config);
  const payload = {
    articles: Array.isArray(dbPayload?.articles) ? dbPayload.articles : [],
    archive_records: Array.isArray(dbPayload?.archive_records) ? dbPayload.archive_records : [],
    ig_drafts: Array.isArray(dbPayload?.ig_drafts) ? dbPayload.ig_drafts : [],
    sync_logs: Array.isArray(dbPayload?.sync_logs) ? dbPayload.sync_logs : [],
    restore_logs: Array.isArray(dbPayload?.restore_logs) ? dbPayload.restore_logs : [],
    settings: dbPayload?.settings || {
      backendUrl: "/api/refresh",
      lastSyncAt: null,
      autoUpdateDisabled: true
    },
    updatedAt,
    updatedBy
  };

  const resp = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(payload)
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Firebase yazma hatası (HTTP ${resp.status}): ${errText.slice(0, 160)}`);
  }
}
