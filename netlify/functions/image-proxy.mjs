import { getAuthenticatedUser, jsonResponse } from "./_lib/session.mjs";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 8000;

function isPrivateHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  return false;
}

export default async function handler(req) {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Yalnızca GET isteği desteklenir." }, 405);
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return jsonResponse({ error: "Görsel indirmek için oturum açmanız gerekir." }, 401);
  }

  let targetUrl;
  try {
    const reqUrl = new URL(req.url);
    const raw = (reqUrl.searchParams.get("url") || "").trim();
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return jsonResponse({ error: "Yalnızca http/https görsel adresleri desteklenir." }, 400);
    }
    if (isPrivateHost(parsed.hostname)) {
      return jsonResponse({ error: "Yerel ağ adreslerine erişim izni yok." }, 403);
    }
    targetUrl = parsed.href;
  } catch {
    return jsonResponse({ error: "Geçersiz görsel URL parametresi." }, 400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const resp = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; CINEMAG-ImageProxy/1.0)",
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8"
      },
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return jsonResponse({ error: `Görsel kaynağı HTTP ${resp.status} döndürdü.` }, 502);
    }

    const contentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      return jsonResponse({ error: "Hedef URL geçerli bir görsel döndürmedi." }, 415);
    }

    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "Görsel boyutu 10 MB sınırını aşıyor." }, 413);
    }

    return new Response(arrayBuf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600"
      }
    });
  } catch {
    clearTimeout(timer);
    return jsonResponse({ error: "Görsel yüklenemedi veya zaman aşımına uğradı." }, 504);
  }
}
